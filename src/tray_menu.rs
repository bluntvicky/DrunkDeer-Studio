//! Owner-drawn Win32 menu. Keep the system popup loop for keyboard navigation,
//! dismissal, placement at the screen edge and handling of multiple monitors.
use super::{wide, AppendMenuW, Ordering, H, PAUSE};
use std::mem::{size_of, zeroed};
use std::sync::atomic::AtomicUsize;

static STYLE: AtomicUsize = AtomicUsize::new(0);
const STYLES: [&str; 6] = [
    "ru-light", "en-light", "zh-light", "ru-dark", "en-dark", "zh-dark",
];
pub fn set_appearance(style: &str) {
    if let Some(i) = STYLES.iter().position(|v| *v == style) {
        STYLE.store(i, Ordering::Relaxed);
    }
}
const MENU: [[&str; 8]; 3] = [
    [
        "Открыть Studio",
        "Открыть в браузере",
        "Пауза смены профилей",
        "Обновления",
        "Выйти",
        "Продолжить смену профилей",
        "Замер тоже остановится",
        "Новый замер запускается в Studio",
    ],
    [
        "Open Studio",
        "Open in browser",
        "Pause profile switching",
        "Updates",
        "Quit",
        "Resume profile switching",
        "Also ends the current test",
        "Start a new test in Studio",
    ],
    [
        "打开 Studio",
        "在浏览器中打开",
        "暂停切换配置",
        "Studio 更新",
        "退出 Studio",
        "继续切换配置",
        "当前测量也会结束",
        "可在 Studio 中重新开始测量",
    ],
];
const GLYPHS: [&str; 6] = [
    "\u{e765}", "\u{e774}", "\u{e769}", "\u{e72c}", "\u{e7e8}", "\u{e768}",
];
struct Entry {
    label: &'static str,
    hint: &'static str,
    icon: &'static str,
    dark: bool,
    line: bool,
}
fn entry(id: usize, style: usize, pause: bool) -> Entry {
    let labels = &MENU[style % 3];
    let i = if id == 3 && pause { 5 } else { id - 1 };
    Entry {
        label: labels[i],
        hint: if id == 3 {
            labels[if pause { 7 } else { 6 }]
        } else {
            ""
        },
        icon: GLYPHS[i],
        dark: style >= 3,
        line: id == 3 || id == 5,
    }
}
pub fn chinese() -> bool {
    STYLE.load(Ordering::Relaxed) % 3 == 2
}
pub fn tooltip() -> &'static str {
    if !PAUSE.load(Ordering::SeqCst) {
        return "DrunkDeer Studio";
    }
    [
        "DrunkDeer Studio · Пауза",
        "DrunkDeer Studio · Paused",
        "DrunkDeer Studio · 已暂停",
    ][STYLE.load(Ordering::Relaxed) % 3]
}

#[repr(C)]
#[derive(Clone, Copy)]
struct Rect {
    left: i32,
    top: i32,
    right: i32,
    bottom: i32,
}
#[repr(C)]
struct Measure {
    kind: u32,
    ctrl: u32,
    id: u32,
    width: u32,
    height: u32,
    data: usize,
}
#[repr(C)]
struct Draw {
    kind: u32,
    ctrl: u32,
    id: u32,
    action: u32,
    state: u32,
    hwnd: H,
    dc: H,
    rect: Rect,
    data: usize,
}
#[repr(C)]
struct HighContrast {
    size: u32,
    flags: u32,
    scheme: *mut u16,
}
#[link(name = "user32")]
extern "system" {
    fn GetDpiForWindow(hwnd: H) -> u32;
    fn FillRect(dc: H, rect: *const Rect, brush: H) -> i32;
    fn DrawTextW(dc: H, text: *const u16, count: i32, rect: *mut Rect, format: u32) -> i32;
    fn SystemParametersInfoW(action: u32, param: u32, data: *mut HighContrast, flags: u32) -> i32;
}
#[link(name = "gdi32")]
extern "system" {
    fn CreateSolidBrush(color: u32) -> H;
    fn DeleteObject(obj: H) -> i32;
    fn SelectObject(dc: H, obj: H) -> H;
    fn SetTextColor(dc: H, color: u32) -> u32;
    fn SetBkMode(dc: H, mode: i32) -> i32;
    fn CreateFontW(
        height: i32,
        width: i32,
        angle: i32,
        orient: i32,
        weight: i32,
        italic: u32,
        underline: u32,
        strike: u32,
        charset: u32,
        out: u32,
        clip: u32,
        quality: u32,
        pitch: u32,
        face: *const u16,
    ) -> H;
}
fn color(rgb: u32) -> u32 {
    rgb.swap_bytes() >> 8
}
unsafe fn fill(dc: H, r: Rect, c: u32) {
    let brush = CreateSolidBrush(color(c));
    if brush != 0 {
        FillRect(dc, &r, brush);
        DeleteObject(brush);
    }
}
unsafe fn text(dc: H, mut rect: Rect, label: &str, c: u32, size: i32, icon: bool) {
    let font = CreateFontW(
        -size,
        0,
        0,
        0,
        400,
        0,
        0,
        0,
        1,
        0,
        0,
        5,
        0,
        wide(if icon {
            "Segoe MDL2 Assets"
        } else {
            "Segoe UI"
        })
        .as_ptr(),
    );
    let prev = if font != 0 { SelectObject(dc, font) } else { 0 };
    let old = SetTextColor(dc, color(c));
    let mode = SetBkMode(dc, 1);
    DrawTextW(
        dc,
        wide(label).as_ptr(),
        -1,
        &mut rect,
        0x04 | 0x20 | 0x800 | 0x8000,
    );
    SetTextColor(dc, old);
    SetBkMode(dc, mode);
    if font != 0 {
        SelectObject(dc, prev);
        DeleteObject(font);
    }
}
thread_local! {
    static CURRENT: std::cell::Cell<(usize,bool)> = const {std::cell::Cell::new((0,false))};
}
pub unsafe fn populate(menu: H) {
    let style = STYLE.load(Ordering::Relaxed);
    let pause = PAUSE.load(Ordering::SeqCst);
    CURRENT.with(|state| state.set((style, pause)));
    let mut contrast: HighContrast = zeroed();
    contrast.size = size_of::<HighContrast>() as u32;
    let native = SystemParametersInfoW(0x42, contrast.size, &mut contrast, 0) == 0
        || contrast.flags & 1 != 0;
    for id in 1..=5 {
        let item = entry(id, style, pause);
        if native {
            if item.line {
                AppendMenuW(menu, 0x800, 0, std::ptr::null());
            }
            let mut label = String::from(item.label);
            if !item.hint.is_empty() {
                label.push_str(" · ");
                label.push_str(item.hint);
            }
            AppendMenuW(menu, 0, id, wide(&label).as_ptr());
        } else {
            AppendMenuW(menu, 0x100, id, std::ptr::null());
        }
    }
}
pub unsafe fn paint(host: H, msg: u32, l: isize) -> bool {
    if l == 0 {
        return false;
    }
    let dpi = GetDpiForWindow(host).max(96) as i32;
    let px = |n: i32| (n * dpi + 48) / 96;
    if msg == 0x2c {
        let r = &mut *(l as *mut Measure);
        if r.kind != 1 || !(1..=5).contains(&r.id) {
            return false;
        }
        let style = CURRENT.with(|state| state.get().0);
        r.width = px([226, 202, 178][style % 3]) as u32;
        r.height = px(if r.id == 3 { 44 } else { 30 }) as u32;
        return true;
    }
    let d = &*(l as *const Draw);
    if d.kind != 1 || !(1..=5).contains(&d.id) {
        return false;
    }
    let (style, pause) = CURRENT.with(|state| state.get());
    let item = entry(d.id as usize, style, pause);
    let (paper, hover, ink, muted, accent, rule) = if item.dark {
        (0x30231e, 0x503329, 0xfff6eb, 0xd7bfae, 0xffa474, 0x524038)
    } else {
        (0xfffcf6, 0xfce6d5, 0x392c25, 0x77655b, 0xb64c1d, 0xe5d8ca)
    };
    let dc = d.dc;
    let mut r = d.rect;
    fill(dc, r, if d.state & 1 != 0 { hover } else { paper });
    if item.line {
        fill(
            dc,
            Rect {
                left: r.left + px(12),
                right: r.right - px(12),
                bottom: r.top + px(1),
                ..r
            },
            rule,
        );
    }
    text(
        dc,
        Rect {
            left: r.left + px(10),
            ..r
        },
        item.icon,
        accent,
        px(14),
        true,
    );
    r.left += px(34);
    r.right -= px(8);
    if !item.hint.is_empty() {
        text(
            dc,
            Rect {
                top: r.top + px(15),
                ..r
            },
            item.hint,
            muted,
            px(11),
            false,
        );
        r.bottom -= px(14);
    }
    text(dc, r, item.label, ink, px(13), false);
    true
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn labels_follow_current_state() {
        for i in 0..6 {
            assert_ne!(entry(3, i, false).label, entry(3, i, true).label);
            for id in 1..=5 {
                let item = entry(id, i, false);
                assert!(!item.label.is_empty());
                assert_eq!(item.dark, i >= 3);
            }
        }
    }
}
