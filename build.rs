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
    if result.as_ref().is_ok_and(|s| s.success()) {
        println!("cargo:rustc-link-arg={}", obj.display());
    } else {
        println!("cargo:warning=Building without resource icon: {result:?}")
    }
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
