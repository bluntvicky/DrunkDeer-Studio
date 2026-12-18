//! Per-user Windows preferences. Only the running executable can be registered.
//! Both the installer and Studio use the same Run value, including its arguments.
use serde_json::{json, Value};

#[cfg(any(test, windows))]
fn command(exe: &str, minimized: bool) -> String {
    format!(
        "\"{exe}\" --autostart{}",
        if minimized { " --minimized" } else { "" }
    )
}

#[cfg(any(test, windows))]
fn launch_state(exe: &str, existing: Option<&str>) -> Result<(bool, bool), &'static str> {
    match existing {
        None => Ok((false, false)),
        Some(s) if s.eq_ignore_ascii_case(&command(exe, false)) => Ok((true, false)),
        Some(s) if s.eq_ignore_ascii_case(&command(exe, true)) => Ok((true, true)),
        Some(_) => Err("other-copy"),
    }
}

#[cfg(windows)]
mod registry {
    use super::*;
    use std::{env, ptr::null_mut, sync::Mutex};
    const HKCU: isize = 0x80000001u32 as i32 as isize;
    const RUN: &str = r"Software\Microsoft\Windows\CurrentVersion\Run";
    const NAME: &str = "DrunkDeerStudio";
    const PREFS: &str = r"Software\DrunkDeer Studio";
    const TRAY: &str = "CloseToTray";
    const TRAY_ONLY: &str = "TrayOnlyAtLogin";
    const REG_SZ: u32 = 1;
    const REG_DWORD: u32 = 4;
    static LOCK: Mutex<()> = Mutex::new(());

    #[link(name = "advapi32")]
    extern "system" {
        fn RegGetValueW(
            root: isize,
            key: *const u16,
            name: *const u16,
            flags: u32,
            kind: *mut u32,
            data: *mut u8,
            size: *mut u32,
        ) -> i32;
        fn RegSetKeyValueW(
            root: isize,
            key: *const u16,
            name: *const u16,
            kind: u32,
            data: *const u8,
            size: u32,
        ) -> i32;
        fn RegDeleteKeyValueW(root: isize, key: *const u16, name: *const u16) -> i32;
    }
    fn wide(s: &str) -> Vec<u16> {
        s.encode_utf16().chain([0]).collect()
    }
    fn read(key: &str, name: &str, flags: u32, data: &mut [u16]) -> Result<usize, &'static str> {
        let mut size = std::mem::size_of_val(data) as u32;
        let err = unsafe {
            RegGetValueW(
                HKCU,
                wide(key).as_ptr(),
                wide(name).as_ptr(),
                flags,
                null_mut(),
                data.as_mut_ptr().cast(),
                &mut size,
            )
        };
        match err {
            0 => Ok(size as usize / 2),
            2 => Ok(0), // Missing key or value.
            _ => Err("registry"),
        }
    }
    fn write(key: &str, name: &str, kind: u32, data: &[u16]) -> Result<(), &'static str> {
        let err = unsafe {
            RegSetKeyValueW(
                HKCU,
                wide(key).as_ptr(),
                wide(name).as_ptr(),
                kind,
                data.as_ptr().cast(),
                std::mem::size_of_val(data) as u32,
            )
        };
        if err == 0 {
            Ok(())
        } else {
            Err("registry")
        }
    }
    fn launch(exe: &str) -> Result<(bool, bool), &'static str> {
        let mut value = [0; 512];
        let n = read(RUN, NAME, 0x2, &mut value)?;
        if n == 0 {
            return Ok((false, false));
        }
        let text = String::from_utf16(&value[..n - 1]).map_err(|_| "registry")?;
        launch_state(exe, Some(&text))
    }
    fn read_tray() -> Result<bool, &'static str> {
        let mut v = [0; 2];
        Ok(read(PREFS, TRAY, 0x10, &mut v)? == 0 || v[0] != 0)
    }
    fn read_tray_only() -> Result<bool, &'static str> {
        let mut v = [0; 2];
        Ok(read(PREFS, TRAY_ONLY, 0x10, &mut v)? != 0 && v[0] != 0)
    }
    pub fn tray_only_at_login() -> bool {
        read_tray_only().unwrap_or(false)
    }
    pub fn keep_in_tray() -> bool {
        read_tray().unwrap_or(true)
    }
    pub fn handle(request: &Value) -> Result<Value, &'static str> {
        let _guard = LOCK.lock().map_err(|_| "busy")?;
        let exe = env::current_exe().map_err(|_| "path")?;
        let exe = exe.to_str().ok_or("path")?;
        let action = request["action"].as_str().ok_or("request")?;
        if action == "updatesRequested" {
            return Ok(json!({"open":crate::desktop::take_updates_request()}));
        }
        if action != "status" {
            let flag = request["value"].as_bool().ok_or("request")?;
            match action {
                "startup" | "minimized" => {
                    let (on, minimized) = launch(exe)?;
                    if action == "startup" && !flag {
                        if on
                            && unsafe {
                                RegDeleteKeyValueW(HKCU, wide(RUN).as_ptr(), wide(NAME).as_ptr())
                            } != 0
                        {
                            return Err("registry");
                        }
                    } else {
                        if action == "minimized" && !on {
                            return Err("inactive");
                        }
                        let line = wide(&command(
                            exe,
                            if action == "startup" { minimized } else { flag },
                        ));
                        // Windows Run commands are limited to 260 characters.
                        if line.len() > 260 {
                            return Err("path");
                        }
                        write(RUN, NAME, REG_SZ, &line)?;
                    }
                }
                "trayOnly" => {
                    if !launch(exe)?.0 {
                        return Err("inactive");
                    }
                    write(PREFS, TRAY_ONLY, REG_DWORD, &[u16::from(flag), 0])?
                }
                "tray" => write(PREFS, TRAY, REG_DWORD, &[u16::from(flag), 0])?,
                _ => return Err("request"),
            }
        }
        let (startup, minimized, other) = match launch(exe) {
            Ok((a, b)) => (a, b, false),
            Err("other-copy") => (false, false, true),
            Err(e) => return Err(e),
        };
        Ok(
            json!({"windows":true,"startup":startup,"minimized":minimized,"tray":read_tray()?,"trayOnly":read_tray_only()?,"other":other}),
        )
    }
}
#[cfg(windows)]
pub use registry::{keep_in_tray, tray_only_at_login};

pub fn api(data: &[u8]) -> String {
    let Ok(req) = serde_json::from_slice::<Value>(data) else {
        return json!({"error":"request"}).to_string();
    };
    #[cfg(windows)]
    let result = registry::handle(&req);
    #[cfg(not(windows))]
    let result = if req["action"] == "status" {
        Ok(json!({"windows":false}))
    } else {
        Err("unsupported")
    };
    result.unwrap_or_else(|e| json!({"error":e})).to_string()
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn startup_is_quoted_and_only_recognizes_our_copy() {
        let exe = r"C:\Рабочий стол\DrunkDeer Studio\DrunkDeer-Studio.exe";
        assert_eq!(launch_state(exe, None), Ok((false, false)));
        for minimized in [false, true] {
            let line = command(exe, minimized);
            assert!(line.starts_with(&format!("\"{exe}\" --autostart")));
            assert_eq!(launch_state(exe, Some(&line)), Ok((true, minimized)));
        }
        assert!(launch_state(exe, Some(&command("another.exe", false))).is_err());
        assert!(launch_state(exe, Some(&format!("{} --other", command(exe, false)))).is_err());
    }
}
