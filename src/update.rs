#![cfg_attr(not(any(windows, test)), allow(dead_code))]
//! In-app updates for Windows. The client chooses the repository and file name.
//! The embedded public key verifies the release manifest. Its size and SHA-256
//! checks bind the downloaded executable to that signed manifest.
use ed25519_dalek::{Signature, VerifyingKey};
use semver::Version;
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use std::{
    io::Read,
    process::{Command, Stdio},
    sync::Mutex,
};

const CURRENT: &str = env!("CARGO_PKG_VERSION");
const PROJECT: &str = "bluntvicky/DrunkDeer-Studio";
const PUBLIC_KEY: &str = include_str!("update-public-key.hex");
const BINARY: &str = "DrunkDeer-Studio.exe";
const LIMIT: usize = 32 * 1024 * 1024;
type Reply<T> = Result<T, &'static str>;
static UPDATING: Mutex<()> = Mutex::new(());

fn hex<const N: usize>(t: &str) -> Reply<[u8; N]> {
    if t.len() != N * 2 || !t.is_ascii() {
        return Err("invalid-format");
    }
    let mut b = [0; N];
    for (i, v) in b.iter_mut().enumerate() {
        *v = u8::from_str_radix(&t[2 * i..2 * i + 2], 16).map_err(|_| "invalid-format")?;
    }
    Ok(b)
}
fn verify(manifest: &[u8], signature: &[u8], key: &str, version: &str) -> Reply<(usize, [u8; 32])> {
    let public = VerifyingKey::from_bytes(&hex(key.trim())?).map_err(|_| "invalid-key")?;
    let sig = Signature::from_slice(signature).map_err(|_| "signature")?;
    public
        .verify_strict(manifest, &sig)
        .map_err(|_| "signature")?;
    let m: Value = serde_json::from_slice(manifest).map_err(|_| "manifest")?;
    let size = m["bytes"].as_u64().ok_or("size")?;
    if m["project"] != PROJECT
        || m["version"] != version
        || m["asset"] != BINARY
        || m["target"] != "windows-x64"
        || size == 0
        || size > LIMIT as u64
    {
        return Err("manifest");
    }
    Ok((size as usize, hex(m["sha256"].as_str().ok_or("digest")?)?))
}
fn valid_payload(data: &[u8], size: usize, digest: [u8; 32]) -> bool {
    data.starts_with(b"MZ")
        && data.len() == size
        && <[u8; 32]>::from(Sha256::digest(data)) == digest
}
fn parse_tag(s: &str) -> Option<Version> {
    let v = Version::parse(s.strip_prefix('v')?).ok()?;
    if !v.build.is_empty() || s.len() > 48 {
        return None;
    }
    Some(v)
}
fn latest(data: &Value, beta: bool) -> Reply<Value> {
    let current = Version::parse(CURRENT).map_err(|_| "version")?;
    let list = data.as_array().ok_or("response")?;
    let best = list
        .iter()
        .filter_map(|r| {
            let v = parse_tag(r["tag_name"].as_str()?)?;
            if r["draft"] != false
                || !beta && (r["prerelease"] != false || !v.pre.is_empty())
                || v <= current
            {
                return None;
            }
            let files = r["assets"].as_array()?;
            let size = files.iter().find(|f| f["name"] == BINARY)?["size"].as_u64()?;
            if size == 0
                || size > LIMIT as u64
                || !["update.json", "update.sig"]
                    .iter()
                    .all(|n| files.iter().any(|f| f["name"] == *n))
            {
                return None;
            }
            Some((
                v,
                size,
                r["body"]
                    .as_str()
                    .unwrap_or("")
                    .chars()
                    .take(2500)
                    .collect::<String>(),
            ))
        })
        .max_by(|a, b| a.0.cmp(&b.0));
    Ok(match best {
        Some((v, size, notes)) => json!({"version":v.to_string(),"size":size,"notes":notes}),
        None => json!({"version":CURRENT,"current":true}),
    })
}
// Windows 10 1803+ ships curl. Do not load user .curlrc files or browser credentials.
fn download(url: &str, limit: usize) -> Reply<Vec<u8>> {
    #[cfg(windows)]
    let mut c = {
        use std::os::windows::process::CommandExt;
        let mut c = Command::new(crate::desktop::system_tool("curl.exe")?);
        c.creation_flags(0x08000000);
        c
    };
    #[cfg(not(windows))]
    let mut c = Command::new("curl");
    let mut child = c
        .args([
            "-q",
            "--silent",
            "--fail",
            "--proto",
            "=https",
            "--proto-redir",
            "=https",
            "--location",
            "--max-redirs",
            "4",
            "--connect-timeout",
            "10",
            "--max-time",
            "80",
            "--user-agent",
            "DrunkDeer-Studio",
            "--",
            url,
        ])
        .stdout(Stdio::piped())
        .stderr(Stdio::null())
        .stdin(Stdio::null())
        .spawn()
        .map_err(|_| "curl")?;
    let mut data = Vec::new();
    let result = child
        .stdout
        .take()
        .ok_or("network")?
        .take(limit as u64 + 1)
        .read_to_end(&mut data);
    if result.is_err() || data.len() > limit {
        let _ = child.kill();
        let _ = child.wait();
        return Err("size");
    }
    if !child.wait().map_err(|_| "network")?.success() {
        return Err("network");
    }
    Ok(data)
}
fn check(beta: bool) -> Reply<Value> {
    let data = download(
        &format!("https://api.github.com/repos/{PROJECT}/releases?per_page=50"),
        3_000_000,
    )?;
    latest(
        &serde_json::from_slice(&data).map_err(|_| "response")?,
        beta,
    )
}
#[cfg(windows)]
mod windows {
    use super::*;
    use std::{env, thread, time::Duration};
    fn old(path: &Path) -> std::path::PathBuf {
        path.with_extension("previous.exe")
    }
    pub fn backup_exists() -> bool {
        env::current_exe()
            .is_ok_and(|f| old(&f).is_file() && f.with_extension("previous.sha256").is_file())
    }
    pub fn install(request: &Value, beta: bool) -> Reply<Value> {
        let rollback = request["action"] == "rollback";
        let path = env::current_exe().map_err(|_| "path")?;
        let version = request["version"].as_str().unwrap_or("");
        let (bytes, expected) = if rollback {
            let prev = old(&path);
            if fs::metadata(&prev).map_err(|_| "backup")?.len() > LIMIT as u64 {
                return Err("size");
            }
            let data = fs::read(prev).map_err(|_| "backup")?;
            let hash =
                fs::read_to_string(path.with_extension("previous.sha256")).map_err(|_| "backup")?;
            let expected = hex(&hash)?;
            if !valid_payload(&data, data.len(), expected) {
                return Err("digest");
            }
            (data, expected)
        } else {
            let available = check(beta)?;
            if available["current"] == true
                || available["version"] != version
                || parse_tag(&format!("v{version}")).is_none()
            {
                return Err("changed");
            }
            let base = format!("https://github.com/{PROJECT}/releases/download/v{version}");
            let m = download(&format!("{base}/update.json"), 8192)?;
            let sig = download(&format!("{base}/update.sig"), 64)?;
            let (size, digest) = verify(&m, &sig, PUBLIC_KEY, version)?;
            let data = download(&format!("{base}/{BINARY}"), size)?;
            if !valid_payload(&data, size, digest) {
                return Err("digest");
            }
            (data, digest)
        };
        let prompt = if crate::desktop::chinese() {
            if rollback {
                "是否恢复到上一个版本的 Studio？".to_owned()
            } else {
                format!("是否安装 Studio {version} 并重新启动应用？")
            }
        } else if rollback {
            "Вернуться к предыдущей сборке Studio? / Restore the previous Studio build?".to_owned()
        } else {
            format!("Установить Studio {version} и перезапустить приложение? / Install Studio {version} and restart?")
        };
        if !crate::desktop::confirm(&prompt) {
            return Err("cancelled");
        }
        let stage = path.with_extension(format!("{}.pending", std::process::id()));
        let mut out = fs::OpenOptions::new()
            .write(true)
            .create_new(true)
            .open(&stage)
            .map_err(|_| "write")?;
        if out.write_all(&bytes).and_then(|_| out.sync_all()).is_err() {
            drop(out);
            let _ = fs::remove_file(&stage);
            return Err("write");
        }
        drop(out);
        let swap = replace(&path, &stage, expected, |exe| {
            Command::new(exe)
                .args(["--resume", "--no-browser"])
                .spawn()
                .map(|_| ())
                .map_err(|_| "restart")
        });
        if swap.is_err() {
            let _ = fs::remove_file(stage);
        }
        swap?;
        thread::spawn(|| {
            thread::sleep(Duration::from_millis(650));
            std::process::exit(0)
        });
        Ok(json!({"restart":true}))
    }
}
#[cfg(any(windows, test))]
use std::{fs, io::Write, path::Path};
#[cfg(any(windows, test))]
fn replace(
    path: &Path,
    stage: &Path,
    digest: [u8; 32],
    launch: impl FnOnce(&Path) -> Reply<()>,
) -> Reply<()> {
    let original = fs::read(path).map_err(|_| "read")?;
    let previous = path.with_extension("previous.exe");
    let hashfile = path.with_extension("previous.sha256");
    let sum = format!("{:x}", Sha256::digest(&original));
    if previous.exists() {
        if fs::metadata(&previous).map_err(|_| "backup")?.len() > LIMIT as u64 {
            return Err("backup");
        }
        let prior = fs::read(&previous).map_err(|_| "backup")?;
        let saved = fs::read_to_string(&hashfile).map_err(|_| "backup")?;
        if !valid_payload(&prior, prior.len(), hex(&saved)?) {
            return Err("backup");
        }
    }
    fs::rename(path, &previous).map_err(|_| "write")?;
    let result = (|| {
        fs::rename(stage, path).map_err(|_| "write")?;
        let check = fs::read(path).map_err(|_| "read")?;
        if !valid_payload(&check, check.len(), digest) {
            return Err("digest");
        }
        let pending = hashfile.with_extension("new");
        let mut fp = fs::OpenOptions::new()
            .write(true)
            .create_new(true)
            .open(&pending)
            .map_err(|_| "write")?;
        fp.write_all(sum.as_bytes()).map_err(|_| "write")?;
        drop(fp);
        fs::rename(pending, &hashfile).map_err(|_| "write")?;
        launch(path)?;
        Ok(())
    })();
    if result.is_err() {
        fs::rename(&previous, path).map_err(|_| "recover")?
    }
    result
}
fn handle(req: &Value) -> Reply<Value> {
    let beta = req["channel"] == "beta";
    let action = req["action"].as_str().ok_or("request")?;
    if action == "status" {
        #[cfg(windows)]
        let rollback = windows::backup_exists();
        #[cfg(not(windows))]
        let rollback = false;
        return Ok(json!({"version":CURRENT,"install":cfg!(windows),"rollback":rollback}));
    }
    let _guard = UPDATING.try_lock().map_err(|_| "busy")?;
    match action {
        "check" => check(beta),
        #[cfg(windows)]
        "install" | "rollback" => windows::install(req, beta),
        _ => Err("request"),
    }
}
pub fn api(data: &[u8]) -> String {
    let request = serde_json::from_slice(data).unwrap_or(Value::Null);
    handle(&request)
        .unwrap_or_else(|e| json!({"error":e}))
        .to_string()
}

#[cfg(test)]
mod tests {
    use super::*;
    use ed25519_dalek::{Signer, SigningKey};
    #[test]
    fn install_restore_and_recover() {
        let folder = std::env::temp_dir().join(format!(
            "studio-test-{}-{}",
            std::process::id(),
            std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .unwrap()
                .as_nanos()
        ));
        fs::create_dir(&folder).unwrap();
        let exe = folder.join("Studio.exe");
        let stage = folder.join("install.tmp");
        let previous = exe.with_extension("previous.exe");
        let hashfile = exe.with_extension("previous.sha256");
        let old = b"MZ-old";
        let new = b"MZ-new";
        fs::write(&exe, old).unwrap();
        fs::write(&stage, new).unwrap();
        replace(&exe, &stage, Sha256::digest(new).into(), |_| Ok(())).unwrap();
        assert_eq!(fs::read(&exe).unwrap(), new);
        assert_eq!(fs::read(&previous).unwrap(), old);
        fs::copy(&previous, &stage).unwrap();
        replace(&exe, &stage, Sha256::digest(old).into(), |_| Ok(())).unwrap();
        assert_eq!(fs::read(&exe).unwrap(), old);
        fs::write(&stage, new).unwrap();
        assert_eq!(
            replace(&exe, &stage, Sha256::digest(new).into(), |_| Err("restart")),
            Err("restart")
        );
        assert_eq!(fs::read(&exe).unwrap(), old);
        fs::remove_file(exe).unwrap();
        fs::remove_file(hashfile).unwrap();
        fs::remove_dir(folder).unwrap();
    }
    #[test]
    fn signatures_and_modified_files() {
        assert_eq!(hex::<32>(PUBLIC_KEY.trim()).unwrap().len(), 32);
        let key = SigningKey::from_bytes(&[5; 32]); // deterministic fixture, never a release key
        let pubkey: String = key
            .verifying_key()
            .as_bytes()
            .iter()
            .map(|b| format!("{b:02x}"))
            .collect();
        let data = b"MZ:test";
        let m=json!({"asset":BINARY,"project":PROJECT,"version":"9.1.1","target":"windows-x64","bytes":data.len(),"sha256":format!("{:x}",Sha256::digest(data))}).to_string();
        let sig = key.sign(m.as_bytes()).to_bytes();
        let (n, d) = verify(m.as_bytes(), &sig, &pubkey, "9.1.1").unwrap();
        assert!(valid_payload(data, n, d));
        assert!(!valid_payload(b"MZ:fake", n, d));
        assert!(verify(m.as_bytes(), &sig, PUBLIC_KEY, "9.1.1").is_err());
        assert!(verify(m.as_bytes(), &sig, &pubkey, "9.1.2").is_err());
        assert!(verify(b"{}", &sig, &pubkey, "9.1.1").is_err());
    }
    #[test]
    fn channel_and_downgrade() {
        let mut list = json!([]);
        for tag in [
            "v0.9.9",
            "v6.2.0-beta.1",
            "v5.1.1",
            "v5.1.2",
            "v11.2.1/invalid",
        ] {
            list.as_array_mut().unwrap().push(json!({"tag_name":tag,"draft":false,"prerelease":tag.contains("beta"),"assets":[{"name":BINARY,"size":128},{"name":"update.json"},{"name":"update.sig"}]}))
        }
        assert_eq!(latest(&list, true).unwrap()["version"], "6.2.0-beta.1");
        assert_eq!(latest(&list, false).unwrap()["version"], "5.1.2");
        assert_eq!(latest(&json!([list[0]]), true).unwrap()["current"], true);
    }
}
