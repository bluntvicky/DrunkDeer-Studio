//! Windows tray, launch and optional foreground application matching.
//! Only the basename of the active executable is compared in memory.
use super::{Ordering, PAUSE, URL};
#[path = "tray_menu.rs"]
mod tray_menu;
use std::{
    env,
    mem::{size_of, zeroed},
    path::Path,
    process::Command,
    ptr::null,
};
pub use tray_menu::{chinese, set_appearance};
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
    fn WaitForSingleObject(handle: H, timeout: u32) -> u32;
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
            wide("Keyboard Studio").as_ptr(),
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
        let result = process_name(h);
        CloseHandle(h);
        result
    }
}
fn process_name(h: H) -> Option<String> {
    let mut path = [0u16; 2048];
    let mut len = path.len() as u32;
    if unsafe { QueryFullProcessImageNameW(h, 0, path.as_mut_ptr(), &mut len) } == 0 {
        return None;
    }
    Path::new(&String::from_utf16_lossy(&path[..len as usize]))
        .file_name()
        .map(|n| n.to_string_lossy().into_owned())
}

// Retain at most one handle. A handle follows the same process even if
// Windows reuses its PID. Recheck the session on exit/restart or access denial.
struct PinnedGame(String, H);
impl Drop for PinnedGame {
    fn drop(&mut self) {
        unsafe {
            CloseHandle(self.1);
        }
    }
}
static PINNED: std::sync::Mutex<Option<PinnedGame>> = std::sync::Mutex::new(None);
pub fn pinned_alive(name: &str) -> bool {
    PINNED.lock().unwrap().as_ref().is_some_and(|game| {
        game.0.eq_ignore_ascii_case(name) && unsafe { WaitForSingleObject(game.1, 0) } == 258
    })
}
pub fn clear_game() {
    PINNED.lock().unwrap().take();
}
// Check a single configured game, in this Windows session only. No process
// names, paths or IDs leave the native side. None means "could not check".
pub fn game_running(name: &str) -> Option<bool> {
    #[repr(C)]
    struct ProcessEntry {
        size: u32,
        usage: u32,
        id: u32,
        heap: usize,
        module: u32,
        threads: u32,
        parent: u32,
        priority: i32,
        flags: u32,
        file: [u16; 260],
    }
    #[link(name = "kernel32")]
    extern "system" {
        fn CreateToolhelp32Snapshot(flags: u32, pid: u32) -> H;
        fn Process32FirstW(snapshot: H, entry: *mut ProcessEntry) -> i32;
        fn Process32NextW(snapshot: H, entry: *mut ProcessEntry) -> i32;
        fn ProcessIdToSessionId(pid: u32, session: *mut u32) -> i32;
    }
    unsafe {
        let mut cached = PINNED.lock().unwrap();
        if let Some(game) = cached.as_ref() {
            if game.0.eq_ignore_ascii_case(name) && WaitForSingleObject(game.1, 0) == 258 {
                return Some(true);
            }
        }
        cached.take();
        let mut uncertain = false;
        let mut me = 0;
        if ProcessIdToSessionId(std::process::id(), &mut me) == 0 {
            return None;
        }
        let snapshot = CreateToolhelp32Snapshot(2, 0);
        if snapshot == -1 {
            return None;
        }
        let mut process: ProcessEntry = zeroed();
        process.size = size_of::<ProcessEntry>() as u32;
        let mut ok = Process32FirstW(snapshot, &mut process);
        let mut found = None;
        while ok != 0 {
            let len = process.file.iter().position(|&x| x == 0).unwrap_or(260);
            if len == name.len()
                && String::from_utf16_lossy(&process.file[..len]).eq_ignore_ascii_case(name)
            {
                let mut session = 0;
                if ProcessIdToSessionId(process.id, &mut session) == 0 {
                    uncertain = true;
                } else if me == session {
                    // SYNCHRONIZE | PROCESS_QUERY_LIMITED_INFORMATION
                    let handle = OpenProcess(0x101000, 0, process.id);
                    if handle != 0 {
                        let game = PinnedGame(name.to_owned(), handle);
                        if process_name(handle).is_some_and(|s| s.eq_ignore_ascii_case(name))
                            && ProcessIdToSessionId(process.id, &mut session) != 0
                            && session == me
                            && WaitForSingleObject(handle, 0) == 258
                        {
                            *cached = Some(game);
                        }
                    }
                    found = Some(true);
                    break;
                }
            }
            ok = Process32NextW(snapshot, &mut process);
        }
        if !uncertain && ok == 0 && std::io::Error::last_os_error().raw_os_error() == Some(18) {
            found = Some(false);
        }
        CloseHandle(snapshot);
        found
    }
}

// The hidden tray window is our single-instance endpoint for this desktop.
// Never treat another service listening on our port as an instance of Studio.
const CLASS: &str = "DrunkDeerStudio3";
const ACTIVATE: u32 = 0x8002;
const WATCH: usize = 71;
const WM_TIMER: u32 = 0x113;
const SW_RESTORE: i32 = 9;
const SW_SHOWMINNOACTIVE: i32 = 7;

#[link(name = "user32")]
extern "system" {
    fn FindWindowExW(parent: H, after: H, class: *const u16, title: *const u16) -> H;
    fn PostMessageW(hwnd: H, msg: u32, w: usize, l: isize) -> i32;
    fn AllowSetForegroundWindow(pid: u32) -> i32;
    fn GetWindowTextW(hwnd: H, text: *mut u16, len: i32) -> i32;
    fn IsWindow(hwnd: H) -> i32;
    fn IsIconic(hwnd: H) -> i32;
    fn ShowWindowAsync(hwnd: H, command: i32) -> i32;
    fn SetTimer(hwnd: H, id: usize, ms: u32, callback: usize) -> usize;
    fn KillTimer(hwnd: H, id: usize) -> i32;
}
fn pid(hwnd: H) -> u32 {
    let mut id = 0;
    unsafe {
        GetWindowThreadProcessId(hwnd, &mut id);
    }
    id
}
pub fn activate_running() -> bool {
    let name = wide(CLASS);
    for _ in 0..15 {
        let hwnd = unsafe { FindWindowExW(0, 0, name.as_ptr(), name.as_ptr()) };
        if hwnd != 0 {
            if env::args().any(|a| a == "--autostart") {
                return true;
            }
            let owner = pid(hwnd);
            if owner == 0 {
                return false;
            }
            unsafe {
                AllowSetForegroundWindow(owner);
                return PostMessageW(
                    hwnd,
                    ACTIVATE,
                    usize::from(env::args().any(|a| a == "--web")),
                    0,
                ) != 0;
            }
        }
        // A simultaneous launch can bind before it registers the tray window.
        std::thread::sleep(std::time::Duration::from_millis(50));
    }
    false
}

// Only the dedicated --app page uses the em dash marker. Ordinary tabs keep
// their regular title. Inspect Chromium captions only while locating our UI.
fn studio_window(prefix: &str) -> H {
    let class = wide("Chrome_WidgetWin_1");
    let mut h = 0;
    let mut text = [0u16; 256];
    loop {
        h = unsafe { FindWindowExW(0, h, class.as_ptr(), null()) };
        if h == 0 {
            return 0;
        }
        let n = unsafe { GetWindowTextW(h, text.as_mut_ptr(), text.len() as i32) };
        if n > 0 && String::from_utf16_lossy(&text[..n as usize]).starts_with(prefix) {
            return h;
        }
    }
}

fn foreground(hwnd: H) {
    unsafe {
        if IsIconic(hwnd) != 0 {
            ShowWindowAsync(hwnd, SW_RESTORE);
        }
        SetForegroundWindow(hwnd);
    }
}

// A tray click is consumed once, on focus. An old request must not pop up
// later if the window closes while Windows is bringing it to the front.
static UPDATES: std::sync::Mutex<Option<std::time::Instant>> = std::sync::Mutex::new(None);
pub fn take_updates_request() -> bool {
    UPDATES
        .lock()
        .unwrap()
        .take()
        .is_some_and(|at| at.elapsed().as_secs() < 8)
}

#[derive(Default)]
struct AppWindow {
    hwnd: H,
    owner: u32,
    pending: Option<std::time::Instant>,
    minimize: bool,
    resuming: bool,
}
thread_local! {
    static APP: std::cell::RefCell<AppWindow> = Default::default();
    static WEB_LAUNCH: std::cell::Cell<Option<std::time::Instant>> = const { std::cell::Cell::new(None) };
}
impl AppWindow {
    fn alive(&self) -> bool {
        self.hwnd != 0 && unsafe { IsWindow(self.hwnd) != 0 } && pid(self.hwnd) == self.owner
    }
    fn track(&mut self, host: H, minimize: bool) {
        self.hwnd = 0;
        self.pending = Some(std::time::Instant::now());
        self.minimize = minimize;
        self.resuming = false;
        unsafe {
            SetTimer(host, WATCH, 300, 0);
        }
    }
    fn attach(&mut self, host: H, window: H) {
        self.hwnd = window;
        self.owner = pid(window);
        self.pending = None;
        unsafe {
            if self.minimize {
                ShowWindowAsync(window, SW_SHOWMINNOACTIVE);
            }
            SetTimer(host, WATCH, 750, 0);
        }
        self.minimize = false;
    }
    fn tick(&mut self, host: H) {
        if self.alive() {
            return;
        }
        if let Some(start) = self.pending {
            let h = studio_window("Keyboard Studio — ");
            if h != 0 {
                self.attach(host, h);
                return;
            }
            if start.elapsed().as_secs() < 30 {
                return;
            }
            self.pending = None;
        }
        unsafe {
            KillTimer(host, WATCH);
        }
        if self.hwnd != 0 && !crate::system::keep_in_tray() {
            unsafe {
                PostQuitMessage(0);
            }
        }
        self.hwnd = 0;
    }
    fn show(&mut self, host: H, minimize: bool) {
        let h = if self.alive() {
            self.hwnd
        } else {
            studio_window("Keyboard Studio — ")
        };
        if h != 0 {
            self.minimize = false;
            self.attach(host, h);
            foreground(h);
        } else if self
            .pending
            .is_some_and(|start| !self.resuming || start.elapsed().as_secs() < 2)
        {
            // A second click while Chromium loads should reveal the same window.
            self.minimize = false;
        } else {
            self.track(host, minimize);
            open_page(false, &format!("{URL}?studio=app"));
        }
    }
}
fn open(host: H, web: bool) {
    if web {
        // Only a selected browser tab has a matching window title. Never
        // close a browser window or send it simulated shortcuts.
        let existing = studio_window("Keyboard Studio · ");
        if existing != 0 {
            foreground(existing);
        } else {
            WEB_LAUNCH.with(|pending| {
                if pending.get().is_none_or(|t| t.elapsed().as_secs() >= 3) {
                    pending.set(Some(std::time::Instant::now()));
                    open_page(true, URL)
                }
            });
        }
    } else {
        APP.with(|app| app.borrow_mut().show(host, false));
    }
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
    let text = wide(tray_menu::tooltip());
    n.tip[..text.len()].copy_from_slice(&text);
    Shell_NotifyIconW(op, &mut n) != 0
}
unsafe extern "system" fn window(hwnd: H, msg: u32, w: usize, l: isize) -> isize {
    if (msg == 0x2b || msg == 0x2c) && tray_menu::paint(hwnd, msg, l) {
        return 1;
    }
    if msg == ACTIVATE {
        open(hwnd, w == 1);
        return 0;
    }
    if msg == WM_TIMER && w == WATCH {
        APP.with(|app| app.borrow_mut().tick(hwnd));
        return 0;
    }
    if msg == 0x8001 {
        if l == 0x203 {
            open(hwnd, false)
        }
        if l == 0x205 {
            let menu = CreatePopupMenu();
            let paused = PAUSE.load(Ordering::SeqCst);
            tray_menu::populate(menu);
            let mut pt = zeroed();
            GetCursorPos(&mut pt);
            SetForegroundWindow(hwnd);
            let cmd = TrackPopupMenu(menu, 0x102, pt.x, pt.y, 0, hwnd, 0);
            DestroyMenu(menu);
            match cmd {
                1 => open(hwnd, false),
                2 => open(hwnd, true),
                3 => {
                    PAUSE.store(!paused, Ordering::SeqCst);
                    clear_game();
                    notify(hwnd, 1);
                }
                4 => {
                    *UPDATES.lock().unwrap() = Some(std::time::Instant::now());
                    let web = studio_window("Keyboard Studio · ");
                    if web != 0 && studio_window("Keyboard Studio — ") == 0 {
                        foreground(web);
                    } else {
                        open(hwnd, false);
                    }
                }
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
        let name = wide(CLASS);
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
        crate::games::enable_tray();
        let restart = RegisterWindowMessageW(wide("TaskbarCreated").as_ptr());
        if env::args().any(|a| a == "--resume") {
            // The updater reloads its existing window, which may take a few seconds.
            APP.with(|app| {
                let mut app = app.borrow_mut();
                app.track(h, false);
                // Updates can originate from an ordinary tab without a managed window.
                app.resuming = true;
            });
        } else if !env::args().any(|a| a == "--no-browser") {
            if env::args().any(|a| a == "--web") {
                open(h, true)
            } else {
                let login = env::args().any(|a| a == "--autostart");
                if !login || !crate::system::tray_only_at_login() {
                    let minimized = login && env::args().any(|a| a == "--minimized");
                    APP.with(|app| app.borrow_mut().show(h, minimized));
                }
            }
        }
        let mut msg = zeroed();
        while GetMessageW(&mut msg, 0, 0, 0) > 0 {
            if msg.id == restart {
                notify(h, 0);
            }
            TranslateMessage(&msg);
            DispatchMessageW(&msg);
        }
        crate::games::shutdown();
        notify(h, 2);
        Ok(())
    }
}

pub fn confirm(question: &str) -> bool {
    unsafe {
        MessageBoxW(
            0,
            wide(question).as_ptr(),
            wide("Keyboard Studio").as_ptr(),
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

#[cfg(test)]
mod tests {
    use super::*;
    #[link(name = "user32")]
    extern "system" {
        fn PeekMessageW(msg: *mut Msg, hwnd: H, min: u32, max: u32, remove: u32) -> i32;
        fn DestroyWindow(hwnd: H) -> i32;
        fn UnregisterClassW(name: *const u16, instance: H) -> i32;
    }

    #[test]
    fn matches_only_the_running_game_name() {
        let name = std::env::current_exe().unwrap();
        assert_eq!(
            game_running(
                &name
                    .file_name()
                    .unwrap()
                    .to_string_lossy()
                    .to_ascii_uppercase()
            ),
            Some(true)
        );
        assert_eq!(game_running("studio-absent-game-135-438.exe"), Some(false));
    }
    // Test the same Windows message path as a second shortcut launch, without
    // opening a browser, installing a tray icon, or contacting a running copy.
    #[test]
    fn shortcut_activation_message() {
        unsafe {
            let name = wide(CLASS);
            if FindWindowExW(0, 0, name.as_ptr(), name.as_ptr()) != 0 {
                return;
            }
            let instance = GetModuleHandleW(null());
            let class = WndClass {
                style: 0,
                proc: DefWindowProcW,
                cls_extra: 0,
                wnd_extra: 0,
                instance,
                icon: 0,
                cursor: 0,
                brush: 0,
                menu: null(),
                name: name.as_ptr(),
            };
            assert_ne!(RegisterClassW(&class), 0);
            let host = CreateWindowExW(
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
            assert_ne!(host, 0);
            assert!(activate_running());
            let mut msg = zeroed();
            assert_ne!(PeekMessageW(&mut msg, host, ACTIVATE, ACTIVATE, 1), 0);
            assert_eq!(msg.id, ACTIVATE);
            assert_eq!(msg.w, 0);
            DestroyWindow(host);
            UnregisterClassW(name.as_ptr(), instance);
        }
    }
}
