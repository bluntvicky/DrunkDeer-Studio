import {storage as localStorage} from './storage.js'
import {$,mm,copy,show,close,footer,toast,modal,safeSave,message,round,clamp} from './ui.js'
import {icon} from './art.js'
import {model,physical,label} from './keyboard.js'
import {device,inUse,automaticWrite} from './usb.js'
import {trigger} from './trigger.js'
import {lang} from './language.js'
import {zones} from './themes.js'

let revision=0
let app,windows=false,desktop=false,paused=false,game=-1,stage=-1,since=0,applied=-1,prior=null
let busy=false,engine=false,live=null,result=null,refreshId,autoKey,config,lastTick=0
let cards=[],liveView=false,suspended=false
const switcher=(id,active,text)=>'<button role="switch" class="toggle" aria-checked="'+!!active+'" id="'+id+'" aria-label="'+text+'"></button>'
const btn=(id,fn)=>{if($(id))$(id).onclick=fn}
const ruleName=/^[a-zA-Z0-9._ ()+\-]{1,104}\.exe$/i
function loadRules(){
 if(autoKey==='games.'+model.id)return
 autoKey='games.'+model.id
 let opts
 try{opts=JSON.parse(localStorage.getItem(autoKey)||'{}')}catch{}
 config={hold:opts?.hold===true,enabled:opts?.enabled===true,hardware:opts?.hardware===true,restore:opts?.restore!==false,rules:[]}
 if(Array.isArray(opts?.rules))config.rules=opts.rules.filter(r=>r&&ruleName.test(r.name)&&typeof r.profile==='string').slice(0,40)
 else config.rules=[{name:'dota2.exe',profile:'b4'},{name:'League of Legends.exe',profile:'b4'},{name:'cs2.exe',profile:'b3'},{name:'VALORANT-Win64-Shipping.exe',profile:'b3'}]
 applied=-1;stage=-1;game=-1;prior=null;indicator()
}
function saveRules(reset=true){
 revision++
 safeSave(autoKey,JSON.stringify(config))
 if(reset){applied=-1;stage=-1;game=-1}
 if(!config.enabled)prior=null
 indicator()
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
 document.addEventListener('studio-theme',()=>{if(windows)check([]).catch(()=>{})})
 btn('watch',()=>live?.quick?endStats():startDepth())
 window.addEventListener('focus',()=>{if(live?.quick)monitor()})
 document.addEventListener('visibilitychange',()=>{if(live?.quick)monitor()})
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
    if(target){e.preventDefault();app.choose(target.id);toast('Открыт профиль «'+target.profile.showname+'»')}
 })
}
async function tick(){
 clearTimeout(refreshId)
 loadRules()
 const key=autoKey,rev=revision
 try{
    if(!desktop||busy||(!live&&!config.enabled&&!paused))return
    const need=(windows&&config.enabled)||live?.scope==='games'
    const hold=windows&&config.enabled&&config.hold?(applied>=0?applied:stage):-1
    const state=await check(need?config.rules.map(g=>g.name):[],hold)
    if(rev!==revision||key!==autoKey||key!=='games.'+model.id)return
    // Count only completed intervals whose two foreground samples agree.
    if(live?.scope==='games'){
       if(!state.paused&&game>=0&&state.index===game&&Date.now()-lastTick<2400){
          for(const [id,r] of Object.entries(live.pending)){
            const dst=result[id]
            dst.sum+=r.sum;dst.n+=r.n;dst.max=Math.max(dst.max,r.max);dst.shallow+=r.shallow
          }
       }else{live.depth={};live.held={};live.ready={}}
       live.pending={}
    }
    paused=state.paused;game=state.index;lastTick=Date.now();indicator()
    if(paused){if(live)endStats();return}
    if(windows&&config.enabled&&!app.editing()&&!live?.quick){
       // Keep diagnostics tied to the foreground. Only the profile can stay pinned.
       // A transient failure checking the process must not cause another USB write.
       const target=hold>=0&&hold!==game&&state.running!==false?hold:game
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
 }finally{refreshId=setTimeout(tick,live?.scope==='games'?450:960)}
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
   if(prior===null)prior=app.current()
   app.choose(id)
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
function gameDialog(){
 loadRules()
 show('Автопереключение','target',
   '<div class="row"><strong>Менять профиль для игр</strong><div class="spacer"></div>'+switcher('autoSwitch',config.enabled,'Автопереключение')+'</div>'+
   '<p class="smallnote">'+(!windows?'Запустите приложение на Windows для распознавания игр. Список можно подготовить здесь.':paused?'Пауза включена в меню значка Studio.':'Открой игру из списка, и Studio выберет её профиль.')+'</p>'+
   '<div id="rules"></div><div class="ruleEntry"><input type="text" placeholder="Например, game.exe" id="exe" maxlength="108"><select aria-label="Профиль игры" id="ruleProfile"></select><button class="mini" id="addGame">Добавить</button></div><p class="warn" id="gameError"></p>'+
   '<div class="holdRule"><div class="row"><strong>Сохранять профиль до выхода из игры</strong><div class="spacer"></div>'+switcher('holdGame',config.hold,'Сохранять профиль до выхода из игры')+'</div>'+
   '<p class="smallnote" id="holdHint">Если свернёшь игру или откроешь чат на втором мониторе, профиль и подсветка останутся прежними. Когда выключено, профиль меняется вместе с активным окном.</p></div>'+
   '<label><input id="restoreGame" type="checkbox" '+(config.restore?'checked':'')+'>Возвращать предыдущий профиль после выхода из игры</label>'+
   '<label><input id="autoWrite" type="checkbox" '+(config.hardware?'checked':'')+'>Автоматически записывать на клавиатуру</label>'+
   '<p class="note smallnote">Без записи меняется только профиль в редакторе. Для USB используется сохранённая версия без черновиков. Оставьте одно окно Studio открытым. Настройки действуют для '+model.name+' · '+model.layout+'.</p><div class="modalfoot"><button class="btn dark" data-close>Готово</button></div>')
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
   if(!e.target.checked){config.hardware=false;saveRules();return}
   show('Разрешить автоматическую запись?','keyboard','<p>При смене игры Studio будет без повторного подтверждения отправлять чувствительность и включённые в сохранённый профиль разделы. Настройка продолжит действовать после перезапуска.</p><p class="note">Экспортируйте прежние настройки. На некоторых прошивках запись меняет память, поэтому избегайте частых переключений. Для остановки выключите ползунок или выберите «Пауза смены профилей» в меню значка Studio.</p>'+footer('Разрешить'))
   btn('accept',()=>{config.hardware=true;saveRules();gameDialog()})
 }
}

export const activeGame=()=>!!(busy||game>=0&&Date.now()-lastTick<3000)
export const isMeasuring=()=>!!live
export async function pauseSensors(){
 suspended=true
 if(live){live.tracking=false;live.samples={};live.held={};live.ready={}}
 await device.stop()
}
export function resumeSensors(){suspended=false;monitor()}
export function depthPanel(visible){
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
 '<p>Пока идёт тест, Studio получает глубину нажатий по USB и считает число нажатий и среднюю глубину каждой клавиши. В фоне это может включать ввод в других окнах.</p>'+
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
    result=Object.fromEntries(physical.map(i=>[i,{n:0,sum:0,max:0,shallow:0}]))
    live={scope,tracking:false,end:Date.now()+duration,pending:{},depth:{},held:{},ready:{},timer:setTimeout(()=>endStats(),duration)}
    game=-1;lastTick=0
    $('meter').hidden=false
    live.draw=setInterval(()=>{if(!live)return;monitor();draw()},300)
    monitor();app.render();draw()
 })
}
function monitor(){
 const s=live
 if(!s)return
 if(!device.info||Date.now()>=s.end||device.info.turbo||paused&&desktop){endStats();return}
 const allowed=!busy&&!suspended&&(s.scope==='all'||s.scope==='window'&&document.hasFocus()&&!document.hidden||s.scope==='games'&&game>=0&&Date.now()-lastTick<2400)
 if(!allowed&&s.tracking){s.tracking=false;device.stop();s.depth={};s.held={};s.ready={};s.samples={};if(s.quick)drawDepth(s)}
 if(!allowed||s.tracking||inUse())return
 s.tracking=true
 device.track(values=>{
   if(!live||s!==live||!s.tracking)return
   if(Date.now()>s.end||s.scope==='games'&&(game<0||Date.now()-lastTick>2400)||s.scope==='window'&&!document.hasFocus()){monitor();return}
   if(s.quick){drawDepth(s,values);return}
   for(const i of physical){
      const v=values[i]
      s.depth[i]=v
      if(v<.13){
        s.ready[i]=true
        if(s.held[i]){
           const r=s.scope==='games'?(s.pending[i]??={n:0,sum:0,max:0,shallow:0}):result[i]
           const peak=s.held[i]
           r.sum+=peak;r.n++;r.max=Math.max(r.max,peak)
           if(peak<app.get().keys_array[i].action_point)r.shallow++
           s.held[i]=0
        }
      }else if(v>=.2&&s.ready[i])s.held[i]=Math.max(s.held[i]||0,v)
   }
 },err=>{endStats();toast(err)})
}
window.addEventListener('blur',()=>{if(live?.scope==='window')monitor()})
function draw(){
 if(live)$('meter').textContent=(live.tracking?'● Замер ':'Пауза ')+elapsed()
 if(live?.quick){drawDepth(live);return}
 if(document.body.dataset.view!=='stats'||!$('sumCount'))return
 let total=0,peak=0,shallow=0,max=1
 if(result)for(const r of Object.values(result)){total+=r.n;peak=Math.max(peak,r.max);shallow+=r.shallow;max=Math.max(max,r.n)}
 $('sumCount').textContent=total;$('maxDepth').textContent=peak.toFixed(2).replace('.',',')+' мм';$('shortCount').textContent=shallow
 $('measureInfo').textContent=live?(live.tracking?'Идёт замер · ':'Ожидание · ')+elapsed():result?'Замер завершён':'Сбор выключен'
 for(const k of cards){
   const id=+k.dataset.id,n=result?.[id]?.n||0,d=live?.depth[id]||0
   k.style.setProperty('--heat',Math.round((liveView?Math.min(1,d/2):Math.sqrt(n/max))*100)+'%')
   k.querySelector('small').textContent=liveView?mm(d):String(n)
   k.title=label(id)+' · '+n+' нажатий · пик '+mm(result?.[id]?.max||0)+' мм'
 }
 const id=app.selection()[0],r=result?.[id]
 $('keySummary').textContent=id==null?'Выберите клавишу':label(id)+' · '+(r?.n||0)+' нажатий · средний пик '+mm(r?.n?r.sum/r.n:0)+' мм'
}
export function statsPanel(buttons){
 cards=buttons
 $('aux').innerHTML=icon(live?'x':'sound')+(live?'Остановить':'Начать замер')
 btn('aux',live?()=>endStats():measure)
 $('tool').innerHTML='<select id="displayMode" aria-label="Режим диагностики"><option value="heat">Тепловая карта</option><option value="live">Ход в мм</option></select>'
 $('displayMode').value=liveView?'live':'heat'
 $('displayMode').onchange=e=>{liveView=e.target.value==='live';draw()}
 $('editor').innerHTML='<div class="twocol"><section class="panel card"><div class="title">'+icon('sound')+'<h2 id="measureInfo"></h2><div class="spacer"></div><button class="textLink" id="clearStats">Очистить</button></div><div class="readings"><div>Нажатия<strong id="sumCount"></strong></div><div>Пик<strong id="maxDepth"></strong></div><div>Ниже порога<strong id="shortCount"></strong></div></div></section><section class="panel card"><div class="title">'+icon('eye')+'<h2>Монитор датчиков</h2></div><p id="keySummary"></p><p class="hint">Считаются полные нажатия от 0,2 мм с отпусканием. Короткий ход не обязательно означает ошибку. В фоне браузер может пропускать быстрые нажатия.</p></section></div>'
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

