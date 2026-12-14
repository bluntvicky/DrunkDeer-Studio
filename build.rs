use std::{env, fs, path::PathBuf, process::Command};
fn main() {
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
    println!("cargo:rerun-if-changed=assets/studio.ico");
    if !env::var("TARGET").unwrap().contains("windows") {
        return;
    }
    let out = PathBuf::from(env::var("OUT_DIR").unwrap());
    let rc = out.join("studio.rc");
    fs::write(&rc, "101 ICON \"assets/studio.ico\"\n").unwrap();
    let msvc = env::var("TARGET").unwrap().ends_with("msvc");
    let obj = out.join(if msvc { "icon.res" } else { "icon.o" });
    let result = if msvc {
        Command::new("rc.exe")
            .arg("/nologo")
            .arg("/fo")
            .arg(&obj)
            .arg(&rc)
            .status()
    } else {
        Command::new(env::var("WINDRES").unwrap_or_else(|_| "windres".into()))
            .arg(&rc)
            .arg("-O")
            .arg("coff")
            .arg("-o")
            .arg(&obj)
            .status()
    };
    if result.map(|s| s.success()).unwrap_or(false) {
        println!("cargo:rustc-link-arg={}", obj.display());
    } else {
        println!("cargo:warning=Building without resource icon")
    }
}
