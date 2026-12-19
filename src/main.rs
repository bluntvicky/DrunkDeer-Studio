#![cfg_attr(windows, windows_subsystem = "windows")]
//! Studio serves the editor on this computer at 127.0.0.1:17876.
//! On Windows, desktop handles the tray and game detection, system manages
//! startup preferences, and update verifies new versions before installation.
use std::{
    io::{self, BufRead, BufReader, Read, Write},
    net::{TcpListener, TcpStream},
    path::Path,
    sync::atomic::{AtomicBool, AtomicUsize, Ordering},
    thread,
    time::Duration,
};
#[cfg(windows)]
mod desktop;
mod devices;
#[cfg(any(test, windows))]
mod games;
mod system;
mod update;
include!(concat!(env!("OUT_DIR"), "/site.rs"));
static PAUSE: AtomicBool = AtomicBool::new(false);
static CLIENTS: AtomicUsize = AtomicUsize::new(0);
const ADDRESS: &str = "127.0.0.1:17876";
const URL: &str = "http://127.0.0.1:17876/";

fn basename_index(names: &str, active: Option<String>) -> i32 {
    let Some(active) = active else { return -1 };
    for (i, key) in names.split(',').take(50).enumerate() {
        if key.len() <= 110
            && key.to_ascii_lowercase().ends_with(".exe")
            && key.eq_ignore_ascii_case(&active)
        {
            return i as i32;
        }
    }
    -1
}
fn reply(
    mut sock: &TcpStream,
    status: &str,
    mime: &str,
    data: &[u8],
    head: bool,
) -> io::Result<()> {
    write!(sock,"HTTP/1.1 {status}\r\nConnection: close\r\nContent-Type: {mime}\r\nContent-Length: {}\r\nX-Frame-Options: DENY\r\nX-Content-Type-Options: nosniff\r\nCache-Control: no-store\r\nReferrer-Policy: no-referrer\r\nCross-Origin-Resource-Policy: same-origin\r\n\r\n",data.len())?;
    if !head {
        sock.write_all(data)?
    }
    Ok(())
}
fn serve(sock: TcpStream) -> io::Result<()> {
    let timeout = Some(Duration::from_secs(5));
    sock.set_read_timeout(timeout)?;
    sock.set_write_timeout(timeout)?;
    let mut input = BufReader::new((&sock).take(16384));
    let mut req = String::new();
    input.read_line(&mut req)?;
    let mut parts = req.split_ascii_whitespace();
    let method = parts.next().unwrap_or("");
    let path = parts.next().unwrap_or("").split('?').next().unwrap_or("");
    let mut host = false;
    let mut bridge = false;
    let mut origin = false;
    #[cfg(windows)]
    let mut hold = None;
    #[cfg(windows)]
    let mut appearance = None;
    let mut size = 0;
    loop {
        let mut line = String::new();
        if input.read_line(&mut line)? == 0 {
            return Ok(());
        }
        if line == "\r\n" {
            break;
        }
        if let Some((name, v)) = line.split_once(':') {
            match name.to_ascii_lowercase().as_str() {
                "host" => host = v.trim() == ADDRESS,
                "origin" => origin = v.trim() == URL.trim_end_matches('/'),
                "x-studio" => bridge = v.trim() == "desktop-3",
                #[cfg(windows)]
                "x-studio-hold" => hold = v.trim().parse::<usize>().ok().filter(|i| *i < 40),
                #[cfg(windows)]
                "x-studio-menu" => appearance = Some(v.trim().to_owned()),
                "content-length" => size = v.trim().parse::<usize>().unwrap_or(usize::MAX),
                _ => (),
            }
        }
    }
    let bad = || reply(&sock, "403 Forbidden", "text/plain", b"Forbidden", false);
    if !host {
        return bad();
    }
    if matches!(
        path,
        "/api/keyboards" | "/api/tray" | "/api/desktop" | "/api/update" | "/api/system"
    ) && method == "POST"
    {
        let limit = if path == "/api/tray" { 131072 } else { 6000 };
        if size > limit {
            return bad();
        }
        let mut buf = vec![0; size];
        // Drain the bounded body even on origin errors. On Windows closing a
        // socket with unread data can reset the connection before the 403 arrives.
        // Keep headers bounded separately from the profile data.
        input.get_mut().set_limit(size as u64);
        input.read_exact(&mut buf)?;
        if !origin || !bridge {
            return bad();
        }
        if path == "/api/tray" {
            #[cfg(windows)]
            let data = games::api(&buf);
            #[cfg(not(windows))]
            let data = r#"{"available":false}"#;
            return reply(&sock, "200 OK", "application/json", data.as_bytes(), false);
        }
        if path == "/api/keyboards" {
            return reply(
                &sock,
                "200 OK",
                "application/json",
                devices::inventory().as_bytes(),
                false,
            );
        }
        if path == "/api/update" || path == "/api/system" {
            let body = if path == "/api/update" {
                update::api(&buf)
            } else {
                system::api(&buf)
            };
            return reply(&sock, "200 OK", "application/json", body.as_bytes(), false);
        }
        let names = String::from_utf8_lossy(&buf);
        let paused = PAUSE.load(Ordering::SeqCst);
        #[cfg(windows)]
        let active = if !paused && !names.is_empty() {
            desktop::active_basename()
        } else {
            None
        };
        #[cfg(not(windows))]
        let active = None;
        let index = basename_index(&names, active);
        #[cfg(windows)]
        let running = {
            if let Some(style) = appearance {
                desktop::set_appearance(&style);
            }
            if hold.is_none() && !names.is_empty() {
                desktop::clear_game();
            }
            // Only check the selected rule after the game loses focus.
            hold.filter(|&i| !paused && index != i as i32)
                .and_then(|i| names.split(',').nth(i))
                .filter(|s| s.len() <= 110 && s.to_ascii_lowercase().ends_with(".exe"))
                .and_then(desktop::game_running)
        };
        #[cfg(not(windows))]
        let running: Option<bool> = None;
        let data = serde_json::json!({"windows":cfg!(windows), "paused":paused, "index":index, "running":running}).to_string();
        return reply(&sock, "200 OK", "application/json", data.as_bytes(), false);
    }
    if method != "GET" && method != "HEAD" {
        return bad();
    }
    let file = if path == "/" {
        "index.html"
    } else {
        path.strip_prefix('/').unwrap_or("")
    };
    if file.is_empty()
        || file.contains("..")
        || file.contains(['\\', ':', '%'])
        || file.starts_with('/')
    {
        return bad();
    }
    let Some(data) = asset(file) else {
        return reply(&sock, "404 Not Found", "text/plain", b"Missing", false);
    };
    let p = Path::new(file);
    let typ = match p.extension().and_then(|s| s.to_str()).unwrap_or("") {
        "js" => "text/javascript; charset=utf-8",
        "css" => "text/css; charset=utf-8",
        "html" => "text/html; charset=utf-8",
        "svg" => "image/svg+xml",
        "png" => "image/png",
        "ico" => "image/x-icon",
        "webp" => "image/webp",
        "jpg" | "jpeg" => "image/jpeg",
        "ttf" => "font/ttf",
        "woff2" => "font/woff2",
        "txt" => "text/plain; charset=utf-8",
        _ => "application/octet-stream",
    };

    reply(&sock, "200 OK", typ, data, method == "HEAD")
}
fn listen(server: TcpListener) {
    for socket in server.incoming().flatten() {
        if CLIENTS.fetch_add(1, Ordering::Relaxed) >= 32 {
            CLIENTS.fetch_sub(1, Ordering::Relaxed);
            continue;
        }

        thread::spawn(move || {
            let _ = serve(socket);
            CLIENTS.fetch_sub(1, Ordering::Relaxed);
        });
    }
}
fn run() -> Result<(), String> {
    #[cfg(windows)]
    use std::env;
    #[cfg(windows)]
    if env::args().any(|a| a == "--resume") {
        thread::sleep(Duration::from_millis(1400));
    }
    let server = match TcpListener::bind(ADDRESS) {
        Ok(listener) => listener,
        Err(err) => {
            #[cfg(windows)]
            if err.kind() == io::ErrorKind::AddrInUse
                && !env::args().any(|a| a == "--server-only")
                && desktop::activate_running()
            {
                return Ok(());
            }
            return Err(format!("Не удалось открыть локальный адрес {URL}. Проверь, свободен ли порт 17876. ({err})"));
        }
    };
    #[cfg(windows)]
    {
        if env::args().any(|a| a == "--server-only") {
            listen(server);
            return Ok(());
        }
        thread::spawn(move || listen(server));
        desktop::tray()?;
    }
    #[cfg(not(windows))]
    {
        println!("Keyboard Studio  {URL}");
        listen(server);
    }
    Ok(())
}
fn main() {
    if let Err(msg) = run() {
        #[cfg(windows)]
        desktop::error(&msg);
        #[cfg(not(windows))]
        eprintln!("{msg}");
    }
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn exact_names() {
        assert_eq!(
            basename_index("game.exe,app X.exe", Some("APP x.EXE".into())),
            1
        );
        assert_eq!(basename_index("foo.exe", Some("bigfoo.exe".into())), -1);
        assert_eq!(basename_index("foo.exe", None), -1)
    }
}
