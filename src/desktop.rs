//! Windows tray, launch and optional foreground application matching.
//! Only the basename of the active executable is compared in memory.
use super::{Ordering, PAUSE, URL};
use std::{
    env,
    mem::{size_of, zeroed},
    path::Path,
    process::Command,
    ptr::null,
};
type H = isize;
type WndProc = unsafe extern "system" fn(H, u32, usize, isize) -> isize;
#[repr(C)]
struct WndClass {
    style: u32,
    proc: WndProc,
    cls_extra: i32,
    wnd_extra: i32,
    instance: H,
    icon: H,
    cursor: H,
    brush: H,
    menu: *const u16,
    name: *const u16,
}
#[repr(C)]
struct Point {
    x: i32,
    y: i32,
}
#[repr(C)]
struct Msg {
    hwnd: H,
    id: u32,
    w: usize,
    l: isize,
    time: u32,
    point: Point,
    private: u32,
}
#[repr(C)]
struct Notify {
    size: u32,
    hwnd: H,
    id: u32,
    flags: u32,
    callback: u32,
    icon: H,
    tip: [u16; 128],
    state: u32,
    mask: u32,
    info: [u16; 256],
    version: u32,
    title: [u16; 64],
    info_flags: u32,
    guid: [u8; 16],
    balloon: H,
}
#[link(name = "kernel32")]
extern "system" {
    fn GetModuleHandleW(s: *const u16) -> H;
    fn OpenProcess(access: u32, inherit: i32, id: u32) -> H;
    fn QueryFullProcessImageNameW(process: H, flags: u32, name: *mut u16, len: *mut u32) -> i32;
    fn CloseHandle(h: H) -> i32;
}
#[link(name = "shell32")]
extern "system" {
    fn Shell_NotifyIconW(action: u32, data: *mut Notify) -> i32;
    fn ShellExecuteW(
        hwnd: H,
        verb: *const u16,
        file: *const u16,
        args: *const u16,
        dir: *const u16,
        show: i32,
    ) -> H;
}
#[link(name = "user32")]
extern "system" {
    fn MessageBoxW(hwnd: H, text: *const u16, title: *const u16, flags: u32) -> i32;
    fn GetForegroundWindow() -> H;
    fn GetWindowThreadProcessId(hwnd: H, pid: *mut u32) -> u32;
    fn LoadIconW(instance: H, name: *const u16) -> H;
    fn RegisterClassW(class: *const WndClass) -> u16;
    fn CreateWindowExW(
        extra: u32,
        class: *const u16,
        title: *const u16,
        style: u32,
        x: i32,
        y: i32,
        w: i32,
        h: i32,
        parent: H,
        menu: H,
        instance: H,
        arg: H,
    ) -> H;
    fn DefWindowProcW(hwnd: H, msg: u32, w: usize, l: isize) -> isize;
    fn GetMessageW(msg: *mut Msg, hwnd: H, min: u32, max: u32) -> i32;
    fn DispatchMessageW(msg: *const Msg) -> isize;
    fn TranslateMessage(msg: *const Msg) -> i32;
    fn CreatePopupMenu() -> H;
    fn AppendMenuW(menu: H, flags: u32, id: usize, label: *const u16) -> i32;
    fn TrackPopupMenu(menu: H, flags: u32, x: i32, y: i32, reserved: i32, hwnd: H, rect: H) -> i32;
    fn DestroyMenu(menu: H) -> i32;
    fn GetCursorPos(point: *mut Point) -> i32;
    fn SetForegroundWindow(hwnd: H) -> i32;
    fn PostQuitMessage(code: i32);
    fn RegisterWindowMessageW(name: *const u16) -> u32;
}
fn wide(s: &str) -> Vec<u16> {
    s.encode_utf16().chain([0]).collect()
}
pub fn error(msg: &str) {
    unsafe {
        MessageBoxW(
            0,
            wide(msg).as_ptr(),
            wide("DrunkDeer Studio").as_ptr(),
            0x30,
        );
    }
}
pub fn active_basename() -> Option<String> {
    unsafe {
        let win = GetForegroundWindow();
        if win == 0 {
            return None;
        }
        let mut id = 0;
        GetWindowThreadProcessId(win, &mut id);
        let h = OpenProcess(0x1000, 0, id);
        if h == 0 {
            return None;
        }
        let mut path = [0u16; 2048];
        let mut len = path.len() as u32;
        let ok = QueryFullProcessImageNameW(h, 0, path.as_mut_ptr(), &mut len);
        CloseHandle(h);
        if ok == 0 {
            return None;
        }
        Path::new(&String::from_utf16_lossy(&path[..len as usize]))
            .file_name()
            .map(|n| n.to_string_lossy().into_owned())
    }
}
pub fn open(web: bool) {
    open_page(web, URL)
}
fn open_page(web: bool, url: &str) {
    for exe in [
        "Google/Chrome/Application/chrome.exe",
        "Microsoft/Edge/Application/msedge.exe",
    ] {
        for source in ["ProgramFiles", "ProgramFiles(x86)", "LOCALAPPDATA"] {
            if let Some(dir) = env::var_os(source) {
                let p = Path::new(&dir).join(exe);
                if !p.is_absolute() || !p.is_file() {
                    continue;
                }
                let mut cmd = Command::new(p);
                if web {
                    cmd.arg(url);
                } else {
                    cmd.arg(format!("--app={url}"))
                        .arg("--window-size=1430,960");
                }
                if cmd.spawn().is_ok() {
                    return;
                }
            }
        }
    }
    unsafe {
        ShellExecuteW(0, null(), wide(url).as_ptr(), null(), null(), 1);
    }
}
unsafe fn notify(hwnd: H, op: u32) -> bool {
    let mut n: Notify = zeroed();
    n.size = size_of::<Notify>() as u32;
    n.hwnd = hwnd;
    n.id = 1;
    n.flags = 7;
    n.callback = 0x8001;
    n.icon = LoadIconW(GetModuleHandleW(null()), 101 as *const u16);
    if n.icon == 0 {
        n.icon = LoadIconW(0, 32512 as *const u16);
    }
    let text = wide(if PAUSE.load(Ordering::SeqCst) {
        "DrunkDeer Studio · Пауза"
    } else {
        "DrunkDeer Studio"
    });
    n.tip[..text.len()].copy_from_slice(&text);
    Shell_NotifyIconW(op, &mut n) != 0
}
unsafe extern "system" fn window(hwnd: H, msg: u32, w: usize, l: isize) -> isize {
    if msg == 0x8001 {
        if l == 0x203 {
            open(false)
        }
        if l == 0x205 {
            let menu = CreatePopupMenu();
            let paused = PAUSE.load(Ordering::SeqCst);
            for (i, s) in [
                "Открыть Studio",
                "Открыть в браузере",
                if paused {
                    "Возобновить автопереключение"
                } else {
                    "Приостановить автоматику и тесты"
                },
                "Обновления Studio",
                "Выйти из Studio",
            ]
            .iter()
            .enumerate()
            {
                AppendMenuW(menu, 0, i + 1, wide(s).as_ptr());
            }
            let mut pt = zeroed();
            GetCursorPos(&mut pt);
            SetForegroundWindow(hwnd);
            let cmd = TrackPopupMenu(menu, 0x102, pt.x, pt.y, 0, hwnd, 0);
            DestroyMenu(menu);
            match cmd {
                1 => open(false),
                2 => open(true),
                3 => {
                    PAUSE.store(!paused, Ordering::SeqCst);
                    notify(hwnd, 1);
                }
                4 => open_page(false, &format!("{URL}#updates")),
                5 => PostQuitMessage(0),
                _ => (),
            }
        }
        return 0;
    }
    if msg == 16 || msg == 2 {
        PostQuitMessage(0);
        return 0;
    }
    DefWindowProcW(hwnd, msg, w, l)
}
pub fn tray() -> Result<(), String> {
    unsafe {
        let instance = GetModuleHandleW(null());
        let name = wide("DrunkDeerStudio3");
        let class = WndClass {
            style: 0,
            proc: window,
            cls_extra: 0,
            wnd_extra: 0,
            instance,
            icon: 0,
            cursor: 0,
            brush: 0,
            menu: null(),
            name: name.as_ptr(),
        };
        if RegisterClassW(&class) == 0 {
            return Err("Не удалось создать класс окна".into());
        }
        let h = CreateWindowExW(
            0,
            name.as_ptr(),
            name.as_ptr(),
            0,
            0,
            0,
            0,
            0,
            0,
            0,
            instance,
            0,
        );
        if h == 0 || !notify(h, 0) {
            return Err("Не удалось добавить значок в область уведомлений.".into());
        }
        let restart = RegisterWindowMessageW(wide("TaskbarCreated").as_ptr());
        let mut msg = zeroed();
        while GetMessageW(&mut msg, 0, 0, 0) > 0 {
            if msg.id == restart {
                notify(h, 0);
            }
            TranslateMessage(&msg);
            DispatchMessageW(&msg);
        }
        notify(h, 2);
        Ok(())
    }
}

pub fn confirm(question: &str) -> bool {
    unsafe {
        MessageBoxW(
            0,
            wide(question).as_ptr(),
            wide("DrunkDeer Studio").as_ptr(),
            0x10000 | 0x100 | 0x20 | 4,
        ) == 6
    }
}
pub fn system_tool(name: &str) -> Result<std::path::PathBuf, &'static str> {
    #[link(name = "kernel32")]
    extern "system" {
        fn GetSystemDirectoryW(buf: *mut u16, size: u32) -> u32;
    }
    let mut path = [0u16; 512];
    let len = unsafe { GetSystemDirectoryW(path.as_mut_ptr(), 512) } as usize;
    if len == 0 || len >= 512 {
        return Err("system");
    }
    Ok(Path::new(&String::from_utf16_lossy(&path[..len])).join(name))
}
