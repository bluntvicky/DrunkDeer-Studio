//! Passive identification only. Windows exposes a device path for each raw
//! keyboard. Discard everything except its USB vendor and product numbers.
#[cfg(any(test, windows))]
fn ids(path: &str) -> Option<(u16, u16)> {
    let path = path.to_ascii_uppercase();
    let mut parts = path.split('#');
    if parts.next()? != r"\\?\HID" {
        return None;
    }
    let mut fields = parts.next()?.split('&');
    let parse = |s: &str| {
        (s.len() == 4)
            .then(|| u16::from_str_radix(s, 16).ok())
            .flatten()
    };
    let vid = parse(fields.next()?.strip_prefix("VID_")?)?;
    let pid = parse(fields.next()?.strip_prefix("PID_")?)?;
    (vid != 0 && pid != 0).then_some((vid, pid))
}

#[cfg(windows)]
pub fn inventory() -> String {
    use std::{collections::BTreeSet, mem::size_of, ptr::null_mut};
    #[repr(C)]
    #[derive(Copy, Clone, Default)]
    struct Item {
        handle: isize,
        kind: u32,
    }
    #[link(name = "user32")]
    extern "system" {
        fn GetRawInputDeviceList(data: *mut Item, count: *mut u32, size: u32) -> u32;
        fn GetRawInputDeviceInfoW(handle: isize, cmd: u32, ptr: *mut u16, count: *mut u32) -> u32;
    }
    let mut result = BTreeSet::new();
    let size = size_of::<Item>() as u32;
    let mut count = 0;
    // Windows may add a device between calls. Never consume a partial list.
    unsafe {
        if GetRawInputDeviceList(null_mut(), &mut count, size) != 0 || count == 0 || count > 512 {
            return "[]".into();
        }
        let mut items = vec![Item::default(); count as usize];
        let n = GetRawInputDeviceList(items.as_mut_ptr(), &mut count, size) as usize;
        if n > items.len() {
            return "[]".into();
        }
        for item in items[..n].iter().filter(|i| i.kind == 1) {
            let mut path = [0u16; 1024];
            let mut units = path.len() as u32;
            let used =
                GetRawInputDeviceInfoW(item.handle, 0x20000007, path.as_mut_ptr(), &mut units)
                    as usize;
            if used > 0 && used <= path.len() {
                if let Some(pair) = ids(&String::from_utf16_lossy(&path[..used])) {
                    result.insert(pair);
                }
            }
        }
    }
    serde_json::json!(result).to_string()
}

#[cfg(not(windows))]
pub fn inventory() -> String {
    "[]".into()
}

#[test]
fn only_usb_ids_leave_the_native_api() {
    assert_eq!(
        ids(r"\\?\HID#Vid_320f&Pid_5055&MI_02#private#etc"),
        Some((0x320f, 0x5055))
    );
    for path in [
        r"\\?\HID#VID_12345&PID_1234",
        r"\\?\HID#NOTUSB#VID_2222&PID_1111",
        r"\\?\HID#VID_0000&PID_1111",
    ] {
        assert!(ids(path).is_none());
    }
}
