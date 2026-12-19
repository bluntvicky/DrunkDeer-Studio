use super::*;
use serde_json::json;
use std::cell::{Cell, RefCell};

fn sample() -> Plan {
    let base = vec![[20, 0, 0]; 126];
    let mut game = base.clone();
    game[44] = [4, 2, 2];
    serde_json::from_value(json!({
        "lang":"ru","token":"ab".repeat(16),"sig":"11.4.1","model":75,"product":9091,
        "firmware":[5,3],"hold":true,"restore":true,"current":0,
        "rules":[{"name":"dota2.exe","profile":1},{"name":"another.exe","profile":1}],
        "profiles":[{"keys":base},{"keys":game,"light":{"mode":21,"speed":5,"brightness":7,"color":0,"rgb":vec![[5,15,25];82]}}]
    })).unwrap()
}
#[derive(Default)]
struct Fake {
    rt: Cell<u8>,
    sent: RefCell<Vec<Report>>,
    bad: Cell<bool>,
    fail: Cell<bool>,
}
impl Keyboard for Fake {
    fn exchange(&self, p: Report) -> Result<Report, ()> {
        if p[0] == 160 {
            let mut b = packet(&[160, 2, 0, 0, 11, 4, 1, 5, 3]);
            b[16] = self.rt.get();
            if self.bad.get() {
                b[7] = 7;
            }
            Ok(b)
        } else {
            assert!(matches!(p[0], 182 | 181 | 174));
            self.sent.borrow_mut().push(p);
            if self.fail.get() {
                return Err(());
            }
            if p[0] == 181 {
                self.rt.set(p[8])
            }
            Ok(p)
        }
    }
}
#[test]
fn debounce_pin_no_extra_writes_and_restore() {
    let mut s = Session::new(sample()).unwrap();
    let hid = Fake::default();
    let tick = |s: &mut Session, time, name, running| {
        s.sample(
            Duration::from_millis(time),
            name,
            |n| {
                assert_eq!(n, "dota2.exe");
                running
            },
            &hid,
        )
        .unwrap()
    };
    tick(&mut s, 0, Some("DOTA2.EXE"), None);
    tick(&mut s, 100, Some("dota2.exe"), None);
    assert!(hid.sent.borrow().is_empty());
    tick(&mut s, 1500, Some("dota2.exe"), None);
    assert_eq!(s.plan.current, 1);
    assert_eq!(s.plan.prior, Some(0));
    assert_eq!(hid.sent.borrow().len(), 17);
    for t in 2..7202 {
        tick(
            &mut s,
            t * 1000,
            None,
            if t % 3 == 0 { None } else { Some(true) },
        );
    }
    tick(&mut s, 7203000, Some("another.exe"), Some(false));
    tick(&mut s, 7206000, Some("another.exe"), Some(false));
    assert_eq!(s.plan.applied, Some(1));
    assert_eq!(hid.sent.borrow().len(), 17);
    s.plan.hold = false;
    tick(&mut s, 7207000, None, None);
    tick(&mut s, 7211000, None, None);
    assert_eq!(s.plan.current, 1);
    tick(&mut s, 7212000, None, None);
    assert_eq!(s.plan.current, 0);
    assert_eq!(s.plan.prior, None);
    assert_eq!(hid.sent.borrow().len(), 27);
    assert_eq!(hid.rt.get(), 0);
}

#[test]
fn failure_never_advances_profile() {
    let mut s = Session::new(sample()).unwrap();
    let hid = Fake::default();
    s.stage = Some(0);
    let tick =
        |s: &mut Session| s.sample(Duration::from_secs(2), Some("dota2.exe"), |_| None, &hid);
    hid.bad.set(true);
    assert!(tick(&mut s).is_err());
    assert!(hid.sent.borrow().is_empty());
    hid.bad.set(false);
    hid.fail.set(true);
    assert!(tick(&mut s).is_err());
    assert_eq!(s.confirmed, None);
    assert_eq!(s.plan.current, 0);
    assert_eq!(hid.sent.borrow().len(), 1);
}

#[test]
fn reject_invalid_plan_before_opening_hardware() {
    let mut plan = sample();
    plan.profiles[1].keys[5] = [21, 0, 0];
    assert!(plan.validate().is_none());
    let mut plan = sample();
    plan.profiles[1].light.as_mut().unwrap().rgb.pop();
    assert!(plan.validate().is_none());
    let mut plan = sample();
    plan.rules[0].name = "C:/game.exe".to_string();
    assert!(plan.validate().is_none());
    let mut plan = sample();
    plan.product = 0;
    assert!(plan.validate().is_none());
    let mut plan = sample();
    plan.applied = Some(44);
    assert!(plan.validate().is_none());
}

#[test]
fn webhid_parity_for_all_layouts() {
    let result = std::process::Command::new("node")
        .arg("tests/tray-fixtures.mjs")
        .output()
        .expect("Node.js 22+ is required for WebHID parity");
    assert!(
        result.status.success(),
        "{}",
        String::from_utf8_lossy(&result.stderr)
    );
    let mut checked = std::collections::BTreeSet::new();
    #[derive(Deserialize)]
    struct Case {
        native: Plan,
        reports: Vec<Vec<u8>>,
    }
    for line in result
        .stdout
        .split(|b| *b == b'\n')
        .filter(|l| !l.is_empty())
    {
        let Case { native, reports } = serde_json::from_slice(line).unwrap();
        let board = native.validate().unwrap();
        checked.insert(board.model);
        let all = native.profiles[0].reports(board, native.fw().unwrap(), false, None);
        assert_eq!(all.len(), reports.len());
        for (i, (a, b)) in all.iter().zip(reports).enumerate() {
            assert_eq!(
                a.as_slice(),
                b.as_slice(),
                "board {}, report {i}",
                board.model
            );
        }
    }
    assert_eq!(checked.len(), BOARDS.len());
}
