use super::*;
use crate::{desktop, system, PAUSE};
use hidapi::{HidApi, HidDevice};
use serde_json::json;
use std::{
    sync::{
        atomic::{AtomicBool, Ordering},
        Mutex,
    },
    thread,
    time::Instant,
};

static TRAY: AtomicBool = AtomicBool::new(false);
static STARTING: AtomicBool = AtomicBool::new(false);
static ACTIVE: Mutex<Option<Worker>> = Mutex::new(None);

pub fn enable_tray() {
    TRAY.store(true, Ordering::SeqCst)
}
pub fn shutdown() {
    TRAY.store(false, Ordering::SeqCst);
    // Finish any acknowledged transaction before closing the tray.
    ACTIVE.lock().unwrap().take();
}

impl Keyboard for HidDevice {
    fn exchange(&self, request: Report) -> Result<Report, ()> {
        let mut frame = [4; 64];
        frame[1..].copy_from_slice(&request);
        // The native backend returns zero for synchronous success. Require
        // a matching reply in either case, and reject partial writes.
        if !matches!(self.write(&frame), Ok(0 | 64)) {
            return Err(());
        }
        let deadline = Instant::now() + Duration::from_millis(3200);
        loop {
            let left = deadline
                .saturating_duration_since(Instant::now())
                .as_millis() as i32;
            if left == 0 || self.read_timeout(&mut frame, left).map_err(|_| ())? != 64 {
                return Err(());
            }
            if frame[0] != 4
                || frame[1] != request[0]
                || frame[1] == 253 && matches!(frame[2], 8 | 10 | 11)
            {
                continue;
            }
            return frame[1..].try_into().map_err(|_| ());
        }
    }
}

struct Worker {
    session: Session,
    device: HidDevice,
    started: Instant,
}
impl Worker {
    fn open(session: Session) -> Option<Self> {
        let api = HidApi::new().ok()?;
        let mut list = api.device_list().filter(|d| {
            d.vendor_id() == 0x352d
                && d.product_id() == session.plan.product
                && d.usage_page() == 0xff00
                && d.usage() == 0
        });
        let info = list.next()?;
        if list.next().is_some() {
            return None;
        }
        let device = info.open_device(&api).ok()?;
        identity(&device, &session.plan).ok()?;
        Some(Self {
            session,
            device,
            started: Instant::now(),
        })
    }
    fn tick(&mut self) -> Result<(), ()> {
        let now = self.started.elapsed();
        if PAUSE.load(Ordering::SeqCst) {
            self.session.stage = self.session.plan.applied;
            self.session.since = now;
            return Ok(());
        }
        // A pinned profile needs only a non-blocking process-handle check.
        let p = &self.session.plan;
        if p.hold
            && self.session.stage == p.applied
            && p.applied
                .is_some_and(|i| desktop::pinned_alive(&p.rules[i].name))
        {
            return Ok(());
        }
        let active = desktop::active_basename();
        self.session
            .sample(now, active.as_deref(), desktop::game_running, &self.device)
    }
}
fn run(token: String) {
    loop {
        thread::sleep(Duration::from_millis(900));
        let mut state = ACTIVE.lock().unwrap();
        let Some(worker) = state.as_mut() else { return };
        if worker.session.plan.token != token {
            return;
        }
        if worker.tick().is_err() {
            let warning=match worker.session.plan.lang.as_str(){
                "en"=>"Tray switching stopped. Check the keyboard and reconnect it in Studio. Some settings may have been written.",
                "zh"=>"托盘切换已停止。请检查键盘并在 Studio 中重新连接。部分设置可能已写入。",
                _=>"Смена профилей в трее остановлена. Проверь клавиатуру и подключи её заново в Studio. Часть настроек могла записаться."
            };
            state.take();
            PAUSE.store(true, Ordering::SeqCst);
            drop(state);
            desktop::clear_game();
            desktop::error(warning);
            return;
        }
    }
}

#[derive(Deserialize)]
#[serde(tag = "action", rename_all = "lowercase", deny_unknown_fields)]
enum Request {
    Take,
    Status,
    Start { plan: Box<Plan> },
}

pub fn api(body: &[u8]) -> String {
    let Ok(request) = serde_json::from_slice::<Request>(body) else {
        return json!({"error":"invalid"}).to_string();
    };
    let available = TRAY.load(Ordering::SeqCst);
    if matches!(request, Request::Status) {
        return json!({"available":available,"active":ACTIVE.lock().unwrap().is_some()})
            .to_string();
    }
    // Serialize the entire ownership handoff, including the confirmation dialog.
    if STARTING.swap(true, Ordering::SeqCst) {
        return json!({"error":"busy"}).to_string();
    }
    let result = match request {
        Request::Take => {
            let mut active = ACTIVE.lock().unwrap();
            let resume = active.take().map(|worker| {
                let p = worker.session.plan;
                desktop::clear_game();
                json!({"token":p.token,"current":p.current,"prior":p.prior,"applied":p.applied})
            });
            json!({"available":available,"resume":resume})
        }
        Request::Start { plan } => match start(*plan) {
            Ok(()) => json!({"started":true}),
            Err(reason) => json!({"error":reason}),
        },
        Request::Status => unreachable!(),
    };
    STARTING.store(false, Ordering::SeqCst);
    result.to_string()
}

fn start(plan: Plan) -> Result<(), &'static str> {
    if !TRAY.load(Ordering::SeqCst) || !system::keep_in_tray() {
        return Err("tray");
    }
    if PAUSE.load(Ordering::SeqCst) || ACTIVE.lock().unwrap().is_some() {
        return Err("busy");
    }
    let session = Session::new(plan).ok_or("invalid")?;
    let question=match session.plan.lang.as_str(){
        "en"=>"Let Studio switch saved profiles with the browser closed? This session can write sensitivity, Rapid Trigger and main lighting to your DrunkDeer. Key assignments stay unchanged. Reconnect in the editor to end this session.",
        "zh"=>"允许 Studio 在浏览器关闭时切换已保存的配置吗？本次会话可以向 DrunkDeer 写入灵敏度、快速触发和主灯光设置。按键映射保持不变。在编辑器中重新连接即可结束。",
        _=>"Разрешить Studio менять профили при закрытом браузере? До подключения в редакторе Studio сможет записывать на DrunkDeer чувствительность, Rapid Trigger и основную подсветку. Назначения клавиш останутся прежними."
    };
    if !desktop::confirm(question) {
        return Err("cancelled");
    }
    let token = session.plan.token.clone();
    let worker = Worker::open(session).ok_or("device")?;
    let mut slot = ACTIVE.lock().unwrap();
    if !TRAY.load(Ordering::SeqCst) || PAUSE.load(Ordering::SeqCst) {
        return Err("busy");
    }
    *slot = Some(worker);
    if thread::Builder::new()
        .name("profiles".into())
        .spawn(move || run(token))
        .is_err()
    {
        slot.take();
        return Err("busy");
    }
    Ok(())
}
