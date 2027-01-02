use std::{env, fs, path::PathBuf, process::Command};
fn main() {
    build_boards(&PathBuf::from(env::var("OUT_DIR").unwrap()));
    println!("cargo:rerun-if-changed=site");
    let mut bundled = String::from("fn asset(key: &str)->Option<&'static [u8]>{match key{");
    let mut files = vec![];
    for folder in ["site", "site/js", "site/css", "site/images", "site/fonts"] {
        for item in fs::read_dir(folder).unwrap() {
            let file = item.unwrap().path();
            if file.is_file()
                && matches!(
                    file.extension().and_then(|s| s.to_str()),
                    Some("js" | "css" | "html" | "ttf" | "svg" | "txt")
                )
            {
                files.push(
                    file.strip_prefix("site")
                        .unwrap()
                        .to_string_lossy()
                        .replace('\\', "/"),
                );
            }
        }
    }
    files.sort();
    for file in files {
        bundled.push_str(&format!("{file:?}=>Some(include_bytes!(concat!(env!(\"CARGO_MANIFEST_DIR\"), \"/site/\", {file:?}))),"));
    }
    bundled.push_str("_=>None}}");
    fs::write(
        PathBuf::from(env::var("OUT_DIR").unwrap()).join("site.rs"),
        bundled,
    )
    .unwrap();
    if env::var("CARGO_CFG_TARGET_OS").unwrap() == "windows" {
        build_icon();
    }
}

fn build_icon() {
    println!("cargo:rerun-if-changed=assets/studio.ico");
    let out = PathBuf::from(env::var_os("OUT_DIR").unwrap());
    // Both resource compilers can resolve this ASCII name even when the
    // checkout path contains spaces or characters outside the RC code page.
    let icon = PathBuf::from(env::var_os("CARGO_MANIFEST_DIR").unwrap()).join("assets/studio.ico");
    fs::copy(icon, out.join("studio.ico")).expect("copy assets/studio.ico to OUT_DIR");
    fs::write(out.join("studio.rc"), "101 ICON \"studio.ico\"\n").unwrap();
    let msvc = env::var("CARGO_CFG_TARGET_ENV").unwrap() == "msvc";
    let obj = out.join(if msvc { "icon.res" } else { "icon.o" });
    let mut compiler = if msvc {
        // Cargo can find the linker without adding the SDK bin directory to PATH.
        println!("cargo:rerun-if-env-changed=RC");
        let arch = env::var("CARGO_CFG_TARGET_ARCH").unwrap();
        let rc = env::var_os("RC")
            .map(PathBuf::from)
            .or_else(|| {
                find_msvc_tools::find_windows_sdk(&arch)?
                    .path()
                    .map(|dir| dir.join("rc.exe"))
                    .find(|p| p.is_file())
            })
            .unwrap_or_else(|| "rc.exe".into());
        let mut cmd = Command::new(rc);
        cmd.args(["/nologo", "/fo", "icon.res", "studio.rc"]);
        cmd
    } else {
        println!("cargo:rerun-if-env-changed=WINDRES");
        let mut cmd = Command::new(env::var_os("WINDRES").unwrap_or_else(|| "windres".into()));
        cmd.args(["studio.rc", "-O", "coff", "-o", "icon.o"]);
        cmd
    };
    let status = compiler.current_dir(&out).status().unwrap_or_else(|err| {
        panic!(
            "Cannot compile assets/studio.ico with {compiler:?}: {err}. \
             Install Windows SDK or set RC (MSVC) / WINDRES (GNU)."
        )
    });
    assert!(
        status.success(),
        "Icon compiler {compiler:?} failed: {status}"
    );
    println!("cargo:rustc-link-arg={}", obj.display());
}

// Share USB identities, physical key order and firmware effect codes with
// WebHID. The three data tables consist of one JSON row per line.
fn build_boards(out: &std::path::Path) {
    use serde_json::Value;
    let catalog = fs::read_to_string("site/js/catalog.js").unwrap();
    let table = |name: &str| -> Vec<Value> {
        let start = format!("const {name}");
        let mut lines = catalog.lines().skip_while(|line| !line.starts_with(&start));
        assert!(lines.next().unwrap().trim_end().ends_with('['));
        lines
            .take_while(|line| line.trim() != "]")
            .map(|line| {
                serde_json::from_str(line.trim().trim_end_matches(',')).expect("catalog JSON row")
            })
            .collect()
    };
    let rows = table("rows");
    let effects = table("effects");
    let mut result = String::from("const BOARDS: &[Board] = &[");
    for variant in table("variants") {
        let index = |i: usize| variant[i].as_u64().unwrap() as usize;
        let layout = rows[index(10)].as_array().unwrap();
        let keys: Vec<u8> = layout
            .iter()
            .flat_map(|row| row.as_array().unwrap())
            .map(|key| u8::try_from(key[0].as_u64().unwrap()).unwrap())
            .collect();
        let leds = effects[index(12)].as_array().unwrap();
        let modes: Vec<(u8, u8, u8)> = leds
            .iter()
            .map(|m| serde_json::from_value(m.clone()).unwrap())
            .collect();
        let pages = if layout.len() == 5 && index(0) != 603 {
            6
        } else {
            7
        };
        result.push_str(&format!(
            "Board{{model:{},sig:{},high:{},minimum:{},modern:{},keys:&{keys:?},modes:&{modes:?},pages:{pages}}},\n",
            index(0), variant[3],index(4),index(5),variant[7]));
    }
    result.push_str("];");
    fs::write(out.join("boards.rs"), result).unwrap();
}
