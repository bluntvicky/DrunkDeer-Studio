import {storage as localStorage} from './storage.js'
import {$,mm,copy,show,close,footer,toast,modal,safeSave,message,round,clamp,finishDialog} from './ui.js'
import {icon} from './art.js'
import {model,physical,label} from './keyboard.js'
import {device,inUse,automaticWrite,playInTray} from './usb.js'
import {trigger} from './trigger.js'
import {lang,t} from './language.js'
import {zones} from './themes.js'

let revision=0
let app,windows=false,desktop=false,paused=false,game=-1,stage=-1,since=0,applied=-1,prior=null
let busy=false,engine=false,live=null,result=null,refreshId,autoKey,config,lastTick=0
let cards=[],suspended=false,polling=false
const switcher=(id,active,text)=>'<button role="switch" class="toggle" aria-checked="'+!!active+'" id="'+id+'" aria-label="'+text+'"></button>'
const btn=(id,fn)=>{if($(id))$(id).onclick=fn}
const ruleName=/^[a-zA-Z0-9._ ()+\-]{1,104}\.exe$/i
export function loadRules(){
 if(autoKey==='games.'+model.id)return
 autoKey='games.'+model.id
 let opts
 try{opts=JSON.parse(localStorage.getItem(autoKey)||'{}')}catch{}
 config={hold:opts?.hold===true,enabled:opts?.enabled===true,hardware:opts?.hardware===true,restore:opts?.restore!==false,rules:[]}
 if(Array.isArray(opts?.rules))config.rules=opts.rules.filter(r=>r&&ruleName.test(r.name)&&typeof r.profile==='string').slice(0,40)
 else config.rules=[{name:'dota2.exe',profile:'b4'},{name:'League of Legends.exe',profile:'b4'},{name:'cs2.exe',profile:'b3'},{name:'VALORANT-Win64-Shipping.exe',profile:'b3'}]
 applied=-1;stage=-1;game=-1;prior=null;indicator();schedule()
}
function saveRules(reset=true){
 revision++
 safeSave(autoKey,JSON.stringify(config))
 if(reset){applied=-1;stage=-1;game=-1}
 if(!config.enabled)prior=null
 indicator();schedule()
}
function indicator(){
 const active=windows&&config?.enabled&&!paused
 $('autoDot').classList.toggle('on',!!active)
 $('games').title=active?'Автопереключение включено':paused?'Пауза в трее':'Автопереключение выключено'
}
async function check(names,hold=-1){
 const theme=document.documentElement.classList.contains('dark')?'dark':'light'
 const headers={'X-Studio':'desktop-3','X-Studio-Menu':lang+'-'+theme}
 if(hold>=0)headers['X-Studio-Hold']=String(hold)
 const res=await fetch('/api/desktop',{method:'POST',headers,body:names.join(','),signal:AbortSignal.timeout(2500)})
 if(!res.ok)throw Error('Сервер Windows недоступен')
 return res.json()
}
export function initSession(api){
 app=api
 document.addEventListener('studio-resume',({detail})=>{
   loadRules()
   let marker
   try{marker=JSON.parse(localStorage.getItem('tray.session'))}catch{}
   const valid=id=>app.entries().some(entry=>entry.id===id)
   if(marker?.token!==detail.token||marker.model!==model.id||marker.product!==device.info.product||marker.sig!==device.info.sig
     ||marker.fw!==device.info.fw||!Array.isArray(marker.ids)
     ||JSON.stringify(marker.rules)!==JSON.stringify(config.rules)||!valid(marker.ids[detail.current])
     ||(detail.prior!=null&&!valid(marker.ids[detail.prior]))||app.editing()){
      config.enabled=false;saveRules()
      toast(t('Проверь профили и включи автопереключение заново.','Check your profiles and turn switching back on.'),6500)
      return
   }
   revision++
   prior=marker.ids[detail.prior]??null
   stage=applied=detail.applied??-1
   app.choose(marker.ids[detail.current])
   toast(t('Редактор снова управляет клавиатурой.','The editor is back in control.'),4500)
 })
 document.addEventListener('studio-theme',()=>{if(windows)check([]).catch(()=>{})})
 btn('watch',()=>live?.quick?endStats():startDepth())
 window.addEventListener('focus',()=>{if(live)monitor()})
 document.addEventListener('visibilitychange',()=>{if(live){monitor();if(!document.hidden)draw()}})
 window.addEventListener('storage',e=>{
    if(autoKey&&(e.key===null||e.key===localStorage.fullKey(autoKey))){revision++;autoKey=null;loadRules()}
 })
 btn('games',gameDialog);btn('meter',()=>live?.quick?endStats():document.querySelector('[data-tab=stats]').click());btn('library',toolsPanel)
 setTimeout(async()=>{
    loadRules()
    try{const state=await check([]);desktop=true;windows=state.windows;paused=state.paused}catch{}
    indicator();tick()
 },0)
 window.addEventListener('pagehide',()=>endStats(true))
 window.addEventListener('keydown',e=>{
    if(modal.open||e.repeat||!e.altKey||!e.shiftKey||!/^Digit[1-6]$/.test(e.code))return
    const target=app.entries()[+e.code.at(-1)-1]
    if(target){e.preventDefault();app.requestProfile(target.id,()=>toast('Открыт профиль «'+target.profile.showname+'»'))}
 })
}
// No periodic work for an idle editor. Restart on a rule, model or test
// change. A paused tray is polled until the user resumes it.
function schedule(){
 clearTimeout(refreshId)
 if(desktop&&!polling&&(live||paused||windows&&config?.enabled))
   refreshId=setTimeout(tick,live?.scope==='games'?450:960)
}
async function tick(){
 clearTimeout(refreshId)
 polling=true
 loadRules()
 const key=autoKey,rev=revision
 try{
    if(!desktop||busy||(!live&&!config.enabled&&!paused))return
    const need=(windows&&config.enabled)||live?.scope==='games'
    const hold=windows&&config.enabled&&config.hold?(applied>=0?applied:stage):-1
    const state=await check(need?config.rules.map(g=>g.name):[],hold)
    if(busy||rev!==revision||key!==autoKey||key!=='games.'+model.id)return
    // Commit peak travel only when both foreground samples belong to the same game.
    if(live?.scope==='games'){
       if(!state.paused&&game>=0&&state.index===game&&Date.now()-lastTick<2400){
          for(const [id,depth] of Object.entries(live.pending))result[id]=Math.max(result[id]??0,depth)
       }else live.depth={}
       live.pending={}
    }
    paused=state.paused;game=state.index;lastTick=Date.now();indicator()
    if(paused){if(live)endStats();return}
    if(windows&&config.enabled&&!live?.quick){
       // Keep diagnostics tied to the foreground. Only the profile can stay pinned.
       // A transient failure checking the process must not cause another USB write.
       const target=hold>=0&&hold!==game&&state.running!==false?hold:game
       // Avoid serializing the entire profile on every unchanged sample.
       if((stage!==target||stage!==applied)&&app.editing())return
       if(stage!==target){stage=target;since=Date.now()}
       if(stage!==applied&&Date.now()-since>=(stage<0?4500:1400)&&!modal.open){
          const id=stage<0?(config.restore?prior:null):config.rules[stage]?.profile
          if(id){const ok=await switchTo(id);if(!ok)return}
          applied=stage
          if(stage<0)prior=null
       }
    }
    if(live)monitor()
 }catch(e){
    if(live)endStats()
    paused=true;indicator()
 }finally{polling=false;schedule()}
}
async function switchTo(id){
 const p=app.entries().find(x=>x.id===id)
 if(!p||id===app.current()&&!config.hardware)return true
 if(inUse()&&!live?.tracking||config.hardware&&!device.info)return false
 busy=true
 try{
   if(live?.tracking){live.tracking=false;await device.stop()}
   const target=copy(p.profile)
   if(config.hardware){
     const {map,light,plus}=target.studio
     await automaticWrite(target,{sense:true,light:light.enabled,map:map.enabled,plus:plus.enabled,knobs:map.enabled&&map.knobEnabled})
   }
   // A local edit can start while a previously authorized USB write is in flight.
   const editing=app.editing()
   if(editing&&!config.hardware)return false
   if(prior===null)prior=app.current()
   if(!editing)app.choose(id)
   toast((config.hardware?'Отправлен':'Открыт')+' профиль «'+target.showname+'»'+(config.hardware?' · сохранённая версия':''))
   return true
 }catch(e){
    config.enabled=false;saveRules()
    message('Автопереключение остановлено',e.message)
    return false
 }finally{busy=false}
}
function selectProfile(select,id){
 for(const p of app.entries()){
   const opt=new Option(p.profile.showname,p.id)
   if(p.id.startsWith('u'))opt.translate=false
   select.add(opt)
 }
 select.value=id
}
function supportsTray(){
 const d=device.info
 return windows&&device.tray&&d?.vendor===0x352d&&(!d.iso||+localStorage.getItem('current_iso')===model.id)
    &&!d.turbo&&!d.rdt&&!d.lw&&!d.match
}
async function startTray(){
 if(!supportsTray()||!config.enabled||!config.hardware||paused||!config.rules.length||busy||live||inUse()||app.editing()){
   return message(t('Перед запуском','Before you start'),t('Сохрани изменения, выключи Live-режим и заверши замеры. Проверь правила и сними паузу в трее.','Save your changes, turn off Live mode and finish any tests. Check your rules and resume switching in the tray.'))
 }
 busy=true
 await finishDialog(async()=>{
    try{
       const {trayPlan}=await import('./tray.js')
       const plan=trayPlan(app,config,device,applied,prior)
       await playInTray(plan)
       const url=new URL(location.href)
       url.searchParams.set('tray','1')
       location.replace(url)
    }catch(error){
       busy=false
       localStorage.removeItem('tray.session')
       if(error.message==='cancelled')return
       const hint=error.message==='tray'?t('В настройках системы включи «Сворачивать в трей при закрытии».','Enable Close to tray in System settings.'):
          ['profile','invalid','changed'].includes(error.message)?t('Проверь профили в правилах. Для расширенных режимов и Turbo оставь окно открытым.','Review the profiles in your rules. Advanced modes and Turbo need the editor open.'):
          t('Проверь USB, подключи одну клавиатуру и сними паузу в трее.','Check USB, connect one keyboard and resume switching in the tray.')
       message(t('Не удалось перейти в трей','Could not switch to tray mode'),hint)
    }
 })
}
function gameDialog(){
 loadRules()
 const tray=supportsTray()&&config.enabled&&config.hardware
 const note=tray?t('В трее работают чувствительность, Rapid Trigger и основная подсветка. Назначения клавиш останутся прежними. Сеанс закончится при подключении в редакторе или выходе из Studio.','Tray mode switches sensitivity, Rapid Trigger and main lighting. Key assignments stay unchanged. Reconnect in the editor or quit Studio to end the session.'):
    'Без записи меняется только профиль в редакторе. Для USB используется сохранённая версия без черновиков. Оставьте одно окно Studio открытым. Настройки действуют для '+model.name+' · '+model.layout+'.'
 show('Автопереключение','target',
   '<div class="row"><strong>Менять профиль для игр</strong><div class="spacer"></div>'+switcher('autoSwitch',config.enabled,'Автопереключение')+'</div>'+
   '<p class="smallnote">'+(!windows?'Запустите приложение на Windows для распознавания игр. Список можно подготовить здесь.':paused?'Пауза включена в меню значка Studio.':'Открой игру из списка, и Studio выберет её профиль.')+'</p>'+
   '<div id="rules"></div><div class="ruleEntry"><input type="text" placeholder="Например, game.exe" id="exe" maxlength="108"><select aria-label="Профиль игры" id="ruleProfile"></select><button class="mini" id="addGame">Добавить</button></div><p class="warn" id="gameError"></p>'+
   '<div class="holdRule"><div class="row"><strong>Сохранять профиль до выхода из игры</strong><div class="spacer"></div>'+switcher('holdGame',config.hold,'Сохранять профиль до выхода из игры')+'</div>'+
   '<p class="smallnote" id="holdHint">Если свернёшь игру или откроешь чат на втором мониторе, профиль и подсветка останутся прежними. Когда выключено, профиль меняется вместе с активным окном.</p></div>'+
   '<label><input id="restoreGame" type="checkbox" '+(config.restore?'checked':'')+'>Возвращать предыдущий профиль после выхода из игры</label>'+
   '<label><input id="autoWrite" type="checkbox" '+(config.hardware?'checked':'')+'>Автоматически записывать на клавиатуру</label>'+
   '<p class="note smallnote">'+note+'</p><div class="modalfoot">'+
   (tray?'<button class="btn secondary" id="playInTray">'+icon('target')+t('Играть без окна','Play without the editor')+'</button>':'')+
   '<button class="btn dark" data-close>Готово</button></div>')
 btn('playInTray',startTray)
 $('autoSwitch').disabled=!windows
 $('autoWrite').disabled=!windows
 $('holdGame').disabled=!windows
 $('holdGame').setAttribute('aria-describedby','holdHint')
 btn('holdGame',()=>{
    config.hold=!config.hold
    $('holdGame').setAttribute('aria-checked',String(config.hold))
    saveRules(false)
 })
 for(const [i,r] of config.rules.entries()){
    const row=document.createElement('div');row.className='ruleEntry'
    const name=document.createElement('span');name.textContent=r.name;name.title=r.name
    const sel=document.createElement('select');sel.setAttribute('aria-label',r.name)
    selectProfile(sel,r.profile)
    if(!sel.value)sel.add(new Option('Удалён','',true,true))
    sel.onchange=()=>{r.profile=sel.value;saveRules()}
    const remove=document.createElement('button');remove.innerHTML=icon('trash');remove.title='Удалить правило'
    remove.onclick=()=>{config.rules.splice(i,1);saveRules();gameDialog()}
    row.append(name,sel,remove);$('rules').append(row)
 }
 selectProfile($('ruleProfile'),app.current())
 btn('addGame',()=>{
    const name=$('exe').value.trim()
    if(!ruleName.test(name)||config.rules.some(r=>r.name.toLowerCase()===name.toLowerCase())||config.rules.length>=40){
       $('gameError').textContent='Укажите уникальное имя .exe латиницей без пути. Лимит — 40 программ.';return
    }
    config.rules.push({name,profile:$('ruleProfile').value});saveRules();gameDialog()
 })
 btn('autoSwitch',()=>{config.enabled=!config.enabled;saveRules();gameDialog()})
 $('restoreGame').onchange=e=>{config.restore=e.target.checked;saveRules(false)}
 $('autoWrite').onchange=e=>{
   if(!e.target.checked){config.hardware=false;saveRules();gameDialog();return}
   show('Разрешить автоматическую запись?','keyboard','<p>При смене игры Studio будет без повторного подтверждения отправлять чувствительность и включённые в сохранённый профиль разделы. Настройка продолжит действовать после перезапуска.</p><p class="note">Экспортируйте прежние настройки. На некоторых прошивках запись меняет память, поэтому избегайте частых переключений. Для остановки выключите ползунок или выберите «Пауза смены профилей» в меню значка Studio.</p>'+footer('Разрешить'))
   btn('accept',()=>{config.hardware=true;saveRules();gameDialog()})
 }
}

export const activeGame=()=>!!(busy||game>=0&&Date.now()-lastTick<3000)
export const isMeasuring=()=>!!live
export async function pauseSensors(){
 suspended=true
 if(live){live.tracking=false;live.samples={};live.depth={};live.pending={}}
 await device.stop()
}
export function resumeSensors(){suspended=false;monitor()}
export function depthPanel(visible){
 if(document.body.dataset.view!=='stats'&&cards.length)cards=[]
 $('watch').hidden=!visible
 if(!visible&&live?.quick)endStats()
}
function startDepth(){
 if(live)return toast('Сначала завершите замер на вкладке «Диагностика».')
 if(!device.info)return message('Нужно USB-подключение','Подключите клавиатуру для просмотра глубины нажатий.')
 if(device.info.turbo||inUse())return message('Датчики недоступны','Выключите Turbo и дождитесь завершения других операций.')
 if(paused&&desktop)return message('Пауза','Снимите паузу в меню значка Studio.')
 show('Монитор хода','sound','<p>Показывать глубину нажатий по USB в активном окне Studio в течение пяти минут? Показания остаются в памяти окна до остановки.</p>'+
 '<p class="note">Выделите одну клавишу для наблюдения или несколько для сравнения. Момент срабатывания рассчитывается по порогам профиля. При смене вкладки монитор остановится.</p>'+
 '<label><input id="consent" type="checkbox">Разрешаю чтение датчиков на время теста</label>'+footer('Включить монитор'))
 $('accept').disabled=true
 $('consent').onchange=e=>$('accept').disabled=!e.target.checked
 btn('accept',()=>{
   if(!$('consent').checked||!device.info||live)return
   close()
   const duration=300000
   live={quick:true,scope:'window',end:Date.now()+duration,samples:{},timer:setTimeout(()=>endStats(),duration)}
   $('watch').setAttribute('aria-checked','true')
   $('travel').hidden=false
   $('meter').hidden=false
   schedule()
   live.draw=setInterval(()=>{if(live?.quick){monitor();draw()}},250)
   monitor();draw()
 })
}
function drawDepth(s,values){
 const keys=app.selection(),ids=keys.length?keys:physical
 let id=ids.includes(s.key)?s.key:ids[0]
 if(values){
   for(const i of ids)if(values[i]>values[id])id=i
   s.key=id
   for(const i of ids)s.samples[i]=trigger(s.samples[i],values[i],app.get().keys_array[i])
 }
 const r=s.tracking?s.samples[id]:null,ap=app.get().keys_array[id].action_point
 // Always process the sample. Throttle only the visual gauge, never an
 // activation, release, threshold edit or a change of the selected key.
 const now=performance.now()
 if(values&&id===s.paintedKey&&r?.active===s.paintedActive&&ap===s.paintedPoint&&now-s.lastPaint<36)return
 s.paintedKey=id;s.paintedActive=r?.active;s.paintedPoint=ap;s.lastPaint=now
 const set=(key,txt)=>{if($(key).textContent!==txt)$(key).textContent=txt}
 set('depthKey',label(id))
 set('depthNow',r?mm(r.depth)+' мм':'—')
 set('depthState',!r?'Пауза':r.active?'Сработала':r.depth>0&&r.depth<ap?'До порога':'Отпущена')
 set('depthPoint','Порог '+mm(ap)+' мм')
 set('depthPeak',r?'Пик '+mm(r.peak)+' мм':'')
 set('depthRT',r?.limit!=null?'RT '+(r.active?'↑ ':'↓ ')+mm(r.limit)+' мм':'')
 const pct=v=>clamp(v*50,0,100)+'%'
 $('travel').classList.toggle('fired',!!r?.active)
 $('depthMark').style.left=pct(ap)
 $('rtMark').hidden=r?.limit==null
 if(r?.limit!=null)$('rtMark').style.left=pct(r.limit)
 $('depthFill').style.width=pct(r?.depth||0)
}

export function endStats(reset=false){
 if(live?.quick){
    $('watch').setAttribute('aria-checked','false')
    $('travel').hidden=true
    for(const node of $('travel').querySelectorAll('b,output,span'))node.textContent=''
    $('depthFill').style.width='0%'
 }
 if(live){clearTimeout(live.timer);clearInterval(live.draw);if(live.tracking)device.stop();live=null}
 if(reset===true)result=null
 $('meter').hidden=true
 if(reset!==true&&document.body.dataset.view==='stats')app.render()
}
function elapsed(){
 if(!live)return ''
 const left=Math.max(0,Math.ceil((live.end-Date.now())/1000))
 return Math.floor(left/60)+':'+String(left%60).padStart(2,'0')
}
function measure(){
 if(!device.info)return message('Нужно USB-подключение','Для замера нужны датчики самой клавиатуры. Подключите устройство в Chrome или Edge. Вкладка не перехватывает ввод других приложений.')
 if(device.info.turbo||inUse())return message('Датчики недоступны','Выключите Turbo и дождитесь завершения других операций.')
 loadRules()
 if(paused&&desktop)return message('Пауза','Снимите паузу в меню значка Studio.')
 const canGame=windows&&config.rules.length
 show('Разрешить замер датчиков?','sound',
 '<p>Studio покажет текущий ход клавиш и запомнит наибольшую глубину за время теста. Фоновый замер охватывает ввод в других окнах.</p>'+
 '<label>Где измерять<select id="scope">'+(canGame?'<option value="games">Только игры из списка</option>':'')+'<option value="window">Только активное окно Studio</option><option value="all">Любые программы, включая фон</option></select></label>'+
 '<label>Продолжительность<select id="duration"><option value="5">5 минут</option><option value="15">15 минут</option><option value="30">30 минут</option><option value="60">1 час</option><option value="120">2 часа</option></select></label>'+
 '<p class="note smallnote">Текст и порядок нажатий не записываются. Итоги остаются в памяти окна до очистки, смены модели или закрытия. Новый замер заменит старый. В режиме игр Windows периодически сверяет активное окно со списком. При быстром переключении окон возможна погрешность. Остановить тест можно в любой момент.</p>'+
 '<label><input id="consent" type="checkbox">Я разрешаю сбор этих показателей на время выбранного теста.</label>'+footer('Начать замер'))
 $('accept').disabled=true
 $('consent').onchange=e=>$('accept').disabled=!e.target.checked
 btn('accept',()=>{
    if(!$('consent').checked||!device.info)return
    const scope=$('scope').value,duration=+$('duration').value*60000
    close()
    result={}
    live={scope,tracking:false,end:Date.now()+duration,pending:{},depth:{},timer:setTimeout(()=>endStats(),duration)}
    game=-1;lastTick=0
    $('meter').hidden=false
    schedule()
    live.draw=setInterval(()=>{if(!live)return;monitor();draw()},300)
    monitor();app.render();draw()
 })
}
function monitor(){
 const s=live
 if(!s)return
 if(!device.info||Date.now()>=s.end||device.info.turbo||paused&&desktop){endStats();return}
 const allowed=!busy&&!suspended&&(s.scope==='all'||s.scope==='window'&&document.hasFocus()&&!document.hidden||s.scope==='games'&&game>=0&&Date.now()-lastTick<2400)
 if(!allowed&&s.tracking){s.tracking=false;device.stop();s.depth={};s.pending={};s.samples={};if(s.quick)drawDepth(s)}
 if(!allowed||s.tracking||inUse())return
 s.tracking=true
 device.track(values=>{
   if(!live||s!==live||!s.tracking)return
   if(Date.now()>s.end||s.scope==='games'&&(game<0||Date.now()-lastTick>2400)||s.scope==='window'&&(!document.hasFocus()||document.hidden)){monitor();return}
   if(s.quick){drawDepth(s,values);return}
   const peaks=s.scope==='games'?s.pending:result
   for(const i of physical){
     const depth=values[i]
     if(!Number.isFinite(depth)||depth<0||depth>2){delete s.depth[i];continue}
     s.depth[i]=depth
     peaks[i]=Math.max(peaks[i]??0,depth)
   }
 },err=>{endStats();toast(err)})
}
window.addEventListener('blur',()=>{if(live?.scope==='window')monitor()})
function draw(){
 if(document.hidden)return
 const set=(id,text)=>{if($(id).textContent!==text)$(id).textContent=text}
 if(live)set('meter',(live.tracking?'● Замер ':'Пауза ')+elapsed())
 if(live?.quick){drawDepth(live);return}
 if(document.body.dataset.view!=='stats'||!$('travelNow'))return
 set('measureInfo',live?(live.tracking?'Идёт замер · ':'Ожидание · ')+elapsed():result?'Замер завершён':'Сбор выключен')
 const value=d=>d==null?'—':mm(d)+' мм'
 for(const k of cards){
   const id=+k.dataset.id,d=live?.tracking?live.depth[id]:null
   if(sameDepth.has(k)&&sameDepth.get(k)===d)continue
   sameDepth.set(k,d)
   k.style.setProperty('--travel',Math.round((d??0)*50)+'%')
   const cell=k.querySelector('small'),next=d==null?'':mm(d)
   if(cell.textContent!==next)cell.textContent=next
   k.title=label(id)+' · '+value(d)
 }
 const id=app.selection()[0]
 set('keySummary',id==null?'Выберите клавишу':label(id))
 set('travelNow',value(live?.tracking?live.depth[id]:null))
 set('maxDepth',value(result?.[id]))
 set('travelThreshold',value(id==null?null:app.get().keys_array[id].action_point))
 $('clearStats').disabled=!result
}
const sameDepth=new WeakMap()
export function statsPanel(buttons){
 cards=buttons
 for(const key of cards)sameDepth.delete(key)
 $('aux').innerHTML=icon(live?'x':'sound')+(live?'Остановить':'Начать замер')
 btn('aux',live?()=>endStats():measure)
 $('tool').innerHTML='<span>'+icon('sound')+'Ход в мм</span>'
 $('editor').innerHTML='<div class="twocol"><section class="panel card"><div class="title">'+icon('sound')+'<h2 id="measureInfo"></h2><div class="spacer"></div><button class="textLink" id="clearStats">Очистить</button></div><div class="readings"><div>Текущий ход<strong id="travelNow"></strong></div><div>Пик<strong id="maxDepth"></strong></div><div>Порог профиля<strong id="travelThreshold"></strong></div></div></section><section class="panel card"><div class="title">'+icon('eye')+'<h2>Монитор датчиков</h2><div class="spacer"></div><strong id="keySummary"></strong></div><p class="hint">Выбери клавишу на схеме и нажми её на клавиатуре. После остановки останется только максимальная глубина каждой клавиши.</p></section></div>'
 btn('clearStats',()=>{endStats(true);app.render()});draw()
}

function toolsPanel(){
 show('Инструменты профиля','layers','<div class="toolList">'+
    [['compare','Сравнить с сохранённым профилем'],['cloneGroup','Копировать параметры клавиши'],['cloneLight','Перенести подсветку из профиля'],['quick','Общая чувствительность группы'],['history','История текущего редактирования']].map(([id,t])=>'<button id="'+id+'">'+t+icon('right')+'</button>').join('')+
    '</div><p class="smallnote">Alt + Shift + 1…6 открывают встроенные профили в окне Studio. При смене профиля несохранённые изменения сбросятся.</p>')
 btn('history',()=>{
    const history=app.history()
    show('История изменений','undo','<p>До 60 шагов текущего редактирования. При переключении профиля или перезагрузке список очищается.</p><div id="versions"></div>')
    if(!history.length)$('versions').textContent='Пока нет изменений'
    history.forEach((v,i)=>{
       const b=document.createElement('button');b.className='version'
       const next=history[i+1]||app.get()
       b.textContent='Шаг '+(i+1)+' · '+diff(v,next)+' · вернуть состояние до шага'
       b.onclick=()=>{app.replace(v);close()};$('versions').prepend(b)
    })
 })
 btn('quick',()=>{
    const ids=app.selection()
    if(!ids.length)return message('Нужно выделение','Выберите клавиши на схеме.')
    show('Общая чувствительность','sliders','<p>Сместить пороги выделенных клавиш относительно текущих значений. Количество клавиш — '+ids.length+'.</p><input type="range" min="-8" max="8" value="0" id="amount" style="--pct:50%"><div class="ticks"><span>Точность</span><strong id="delta">0 мм</strong><span>Скорость</span></div>'+footer('Применить'))
    $('amount').oninput=e=>{const n=+e.target.value;e.target.style.setProperty('--pct',(n+8)/16*100+'%');$('delta').textContent=mm(-n/10)+' мм'}
    btn('accept',()=>{
       const p=copy(app.get())
       for(const i of ids){const k=p.keys_array[i];k.action_point=round(clamp(k.action_point-Number($('amount').value)/10,.2,2-k.downstroke))}
       close();app.replace(p)
    })
 })
 btn('cloneGroup',()=>{
    const ids=app.selection()
    if(!ids.length)return message('Нужно выделение','Сначала выберите клавиши, на которые перенести настройки.')
    show('Копирование','layers','<p>Порог и Rapid Trigger выбранного источника будут перенесены на выделенные клавиши ('+ids.length+').</p><label>Источник<select id="copyFrom"></select></label>'+footer('Применить'))
    physical.forEach(i=>$('copyFrom').add(new Option(label(i)+' · '+mm(app.get().keys_array[i].action_point)+' мм',i)))
    btn('accept',()=>{
       const p=copy(app.get()),s=p.keys_array[+$('copyFrom').value]
       ids.forEach(i=>p.keys_array[i]={...s,keyname:p.keys_array[i].keyname})
       close();app.replace(p)
    })
 })
 for(const id of ['compare','cloneLight'])btn(id,()=>{
   const clone=id==='cloneLight'
   show(clone?'Копирование подсветки':'Сравнение профилей','layers','<label>Сохранённый профиль<select id="comp"></select></label><div id="changes"></div>'+(clone?footer('Скопировать'):''))
   selectProfile($('comp'),app.current())
   const source=()=>app.entries().find(x=>x.id===$('comp').value).profile
   function update(){
     const p=source(),a=app.get()
     $('changes').textContent=clone?'Скопируются цвета, рисунок и параметры эффекта. Другие настройки останутся прежними.':diff(p,a)
     if(!clone){
       const rows=document.createElement('table')
       rows.innerHTML='<thead><tr><th>Клавиша</th><th>Порог, мм</th><th>RT вниз</th><th>RT вверх</th></tr></thead>'
       for(const i of physical){
          const x=p.keys_array[i],y=a.keys_array[i]
          if(JSON.stringify(x)===JSON.stringify(y))continue
          const row=rows.insertRow()
          row.insertCell().textContent=label(i)
          for(const k of ['action_point','downstroke','upstroke'])row.insertCell().textContent=x[k]===y[k]?'—':mm(x[k])+' → '+mm(y[k])
       }
       if(rows.rows.length>1)$('changes').append(rows)
     }
   }
   $('comp').onchange=update;update()
   if(clone)btn('accept',()=>{app.change(o=>o.light={...copy(source().studio.light),role:o.light.role});close()})
 })
}
function diff(p,a){
 const n=physical.filter(i=>JSON.stringify(p.keys_array[i])!==JSON.stringify(a.keys_array[i])).length
 const changed=k=>JSON.stringify(p.studio[k])!==JSON.stringify(a.studio[k])
 const d=['light','map','plus'].map((k,j)=>changed(k)?['подсветка','назначения','режимы'][j]:null).filter(Boolean)
 if(changed('groups')||changed('hiddenGroups')||changed('groupEdits'))d.push('группы')
 if(n)d.unshift(n+' клав.')
 return d.join(', ')||'Различий нет'
}

