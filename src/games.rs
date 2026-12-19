//! An opt-in, memory-only session for games. Inputs are saved settings, never
//! raw HID reports. Reuse the editor's model tables and restrict native writes
//! to travel, ordinary Rapid Trigger and the main LED matrix.
use serde::Deserialize;
use std::time::Duration;

#[cfg(windows)]
#[path = "games_windows.rs"]
mod windows;
#[cfg(windows)]
pub use windows::{api, enable_tray, shutdown};

struct Board {
    model: u16,
    sig: &'static str,
    high: u16,
    minimum: u16,
    modern: bool,
    keys: &'static [u8],
    modes: &'static [(u8, u8, u8)],
    pages: usize,
}
include!(concat!(env!("OUT_DIR"), "/boards.rs"));
type Report = [u8; 63];

#[derive(Deserialize, Debug, PartialEq)]
#[serde(deny_unknown_fields)]
struct Light {
    mode: u8,
    speed: u8,
    brightness: u8,
    color: u8,
    rgb: Vec<[u8; 3]>,
}
#[derive(Deserialize, Debug, PartialEq)]
#[serde(deny_unknown_fields)]
struct Profile {
    // Tenths of a millimetre, using the same 126 sensor slots as WebHID.
    keys: Vec<[u8; 3]>,
    light: Option<Light>,
}
#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Rule {
    name: String,
    profile: usize,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Plan {
    model: u16,
    product: u16,
    sig: String,
    firmware: [u8; 2],
    hold: bool,
    restore: bool,
    rules: Vec<Rule>,
    profiles: Vec<Profile>,
    current: usize,
    prior: Option<usize>,
    applied: Option<usize>,
    token: String,
    lang: String,
}

impl Plan {
    fn fw(&self) -> Option<u16> {
        let [lo, hi] = self.firmware;
        if hi == 255 || lo == 255 {
            return None;
        }
        format!("{hi}{lo}").parse::<u16>().ok().filter(|x| *x > 0)
    }
    fn validate(&self) -> Option<&'static Board> {
        let sig = match self.sig.as_str() {
            "11.1.1" => "11.4.1",
            "15.1.1" => "11.2.1",
            s => s,
        };
        let board = BOARDS
            .iter()
            .find(|b| b.model == self.model && b.sig == sig)?;
        let fw = self.fw()?;
        if !matches!(self.product,9090..=9092|9094|9095|9103..=9105|9108|9139..=9142)
            || self.token.len() != 32
            || !self.token.bytes().all(|c| c.is_ascii_hexdigit())
            || !matches!(self.lang.as_str(), "ru" | "en" | "zh")
            || !(1..=40).contains(&self.rules.len())
            || !(1..=42).contains(&self.profiles.len())
            || self.current >= self.profiles.len()
            || self.prior.is_some_and(|p| p >= self.profiles.len())
            || self
                .applied
                .is_some_and(|i| self.rules.get(i).is_none_or(|r| r.profile != self.current))
        {
            return None;
        }
        for (i, r) in self.rules.iter().enumerate() {
            if !(5..=108).contains(&r.name.len())
                || !r.name.to_ascii_lowercase().ends_with(".exe")
                || !r
                    .name
                    .bytes()
                    .all(|c| c.is_ascii_alphanumeric() || b"._ ()+-".contains(&c))
                || r.profile >= self.profiles.len()
                || self.rules[..i]
                    .iter()
                    .any(|a| a.name.eq_ignore_ascii_case(&r.name))
            {
                return None;
            }
        }
        for p in &self.profiles {
            if p.keys.len() != 126
                || p.keys
                    .iter()
                    .any(|&[ap, down, up]| !(2..=20).contains(&ap) || down > 20 - ap || up > 18)
            {
                return None;
            }
            if let Some(l) = &p.light {
                if fw < board.minimum
                    || l.brightness > 9
                    || l.speed > 9
                    || l.color > 7
                    || l.mode == 20
                    || !board.modes.iter().any(|m| m.0 == l.mode)
                    || l.rgb.len() != if l.mode == 21 { board.keys.len() } else { 0 }
                {
                    return None;
                }
            }
        }
        Some(board)
    }
}

fn packet(data: &[u8]) -> Report {
    let mut report = [0; 63];
    report[..data.len()].copy_from_slice(data);
    report
}

impl Profile {
    fn rt(&self) -> bool {
        self.keys.iter().any(|k| k[1] != 0 || k[2] != 0)
    }
    fn reports(&self, board: &Board, fw: u16, rt: bool, previous: Option<&Self>) -> Vec<Report> {
        let mut out = Vec::new();
        if previous.is_none_or(|old| old.keys != self.keys) || rt != self.rt() {
            let stride = if board.modern { 30 } else { 59 };
            let scale = if board.modern {
                20
            } else if fw >= board.high {
                10
            } else {
                1
            };
            for (field, kind) in [1, 4, 5].into_iter().enumerate() {
                for (page, keys) in self.keys.chunks(stride).enumerate() {
                    let mut data = if board.modern {
                        packet(&[253, kind, page as u8])
                    } else {
                        packet(&[182, kind, 0, page as u8])
                    };
                    for (i, k) in keys.iter().enumerate() {
                        let units = (k[field] as u16 * scale).max(scale / 10);
                        if board.modern {
                            data[3 + i * 2..5 + i * 2].copy_from_slice(&units.to_le_bytes());
                        } else {
                            data[4 + i] = units as u8
                        }
                    }
                    out.push(data)
                }
            }
            if rt != self.rt() {
                out.push(packet(&[181, 0, 30, 1, 0, 0, 1, 0, self.rt() as u8]))
            }
        }
        if let Some(l) = &self.light {
            if previous.and_then(|p| p.light.as_ref()) == Some(l) {
                return out;
            }
            if l.mode == 21 {
                let code = if board.modern {
                    19
                } else {
                    (board.modes.len() - 2) as u8
                };
                let mut pixels = board.keys.iter().zip(&l.rgb);
                for _ in 0..board.pages {
                    let mut data = packet(&[174, 1, 0, 0, code, 6, l.brightness, 255]);
                    let mut offset = 8;
                    for (&key, &[r, g, b]) in pixels.by_ref().take(13) {
                        data[offset..offset + 4].copy_from_slice(&[128 + key, r, g, b]);
                        offset += 4;
                    }
                    data[offset] = 255;
                    out.push(data)
                }
            } else if let Some(&(_, code, flags)) = board.modes.iter().find(|m| m.0 == l.mode) {
                out.push(packet(&[
                    174,
                    1,
                    0,
                    0,
                    code,
                    if flags & 2 != 0 { l.speed } else { 0 },
                    if l.mode == 1 { 0 } else { l.brightness },
                    if flags & 1 != 0 { l.color } else { 0 },
                ]))
            }
        }
        out
    }
}

trait Keyboard {
    fn exchange(&self, request: Report) -> Result<Report, ()>;
}
fn identity(hid: &impl Keyboard, plan: &Plan) -> Result<bool, ()> {
    let b = hid.exchange(packet(&[160, 2]))?;
    if b[..3] != [160, 2, 0]
        || format!("{}.{}.{}", b[4], b[5], b[6]) != plan.sig
        || b[7..9] != plan.firmware
        || [15, 18, 19, 30].iter().any(|&i| b[i] != 0)
    {
        return Err(());
    }
    Ok(b[16] != 0)
}

struct Session {
    plan: Plan,
    board: &'static Board,
    stage: Option<usize>,
    since: Duration,
    // Set only after the hardware confirmed an entire native write.
    confirmed: Option<usize>,
}
impl Session {
    fn new(plan: Plan) -> Option<Self> {
        let board = plan.validate()?;
        Some(Self {
            board,
            stage: plan.applied,
            plan,
            since: Duration::ZERO,
            confirmed: None,
        })
    }
    fn sample(
        &mut self,
        now: Duration,
        active: Option<&str>,
        running: impl FnOnce(&str) -> Option<bool>,
        hid: &impl Keyboard,
    ) -> Result<(), ()> {
        let p = &mut self.plan;
        let mut target =
            active.and_then(|s| p.rules.iter().position(|r| r.name.eq_ignore_ascii_case(s)));
        if p.hold {
            if let Some(i) = p.applied.or(self.stage) {
                if target != Some(i) && running(&p.rules[i].name) != Some(false) {
                    target = Some(i)
                }
            }
        }
        if target != self.stage {
            self.stage = target;
            self.since = now;
            return Ok(());
        }
        let delay = if target.is_some() { 1400 } else { 4500 };
        if target == p.applied || now.saturating_sub(self.since) < Duration::from_millis(delay) {
            return Ok(());
        }
        let next = match target {
            Some(i) => Some(p.rules[i].profile),
            None if p.restore => p.prior,
            None => None,
        };
        if let Some(n) = next {
            let profile = &p.profiles[n];
            let previous = self.confirmed.map(|idx| &p.profiles[idx]);
            if previous != Some(profile) {
                let rt = identity(hid, p)?;
                let packets = profile.reports(self.board, p.fw().ok_or(())?, rt, previous);
                for data in packets {
                    let answer = hid.exchange(data)?;
                    if answer[0] != data[0] || data[0] == 181 && answer[8] != data[8] {
                        return Err(());
                    }
                }
                if identity(hid, p)? != profile.rt() {
                    return Err(());
                }
            }
            self.confirmed = Some(n);
            if target.is_some() {
                p.prior.get_or_insert(p.current);
            }
            p.current = n;
        }
        p.applied = target;
        if target.is_none() {
            p.prior = None
        }
        Ok(())
    }
}

#[cfg(test)]
#[path = "games_tests.rs"]
mod tests;
