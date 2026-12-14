import {$,toast,safeSave,show,modal,close,footer,message} from './ui.js'
import {icon} from './art.js'
import {isMeasuring,activeGame} from './session.js'
import {inUse,device} from './usb.js'
import {model,fullName} from './keyboard.js'
import {lang,t,translatedLabel} from './language.js'

const repo='https://github.com/bluntvicky/DrunkDeer-Studio'
let editsPending=()=>false
const current='4.0.0',read=k=>localStorage.getItem('dd31.'+k),save=(k,v)=>safeSave('dd31.'+k,v)
const enabled=k=>read(k)==='1',channel=()=>read('channel')==='beta'?'beta':'stable'
const when=ms=>new Date(+ms).toLocaleString(lang==='zh'?'zh-CN':lang==='en'?'en-GB':'ru-RU',{dateStyle:'short',timeStyle:'short'})
const on=(key,fn)=>{if($(key))$(key).onclick=fn}
const ext=(url,title,symbol='external')=>'<a target="_blank" rel="noopener noreferrer" class="ddLink" href="'+url+'">'+icon(symbol)+title+icon('external')+'</a>'
const item=(id,title,symbol)=>'<button class="ddLink" id="'+id+'">'+icon(symbol)+title+icon('chevron')+'</button>'
const toggle=(id,title,value)=>'<div class="ddBool"><span>'+title+'</span><button aria-label="'+title+'" role="switch" class="toggle" aria-checked="'+!!value+'" id="'+id+'"></button></div>'
const note=txt=>'<p class="smallnote">'+txt+'</p>'
let found=null,checking=false,updating=false,feedback='',caps={},history=[]
const scoped=/^(studio\.(profile\.\d+|a75\.ansi\.v1|model|rgb\.(?:scenes\.\d+|favorites|recent))|finish\.\d+|games\.\d+|dd\.theme|current_iso)$/
function listCopies(){
 try{const a=JSON.parse(read('copies'));if(Array.isArray(a))return a.slice(0,10)}catch{}
 return []
}
function localData(){
 const map={}
 for(const key of Object.keys(localStorage))if(scoped.test(key))map[key]=localStorage.getItem(key)
 return map
}
// Kept outside the rolling list so normal saves never evict the pre-upgrade copy.
export function beforeUpgrade(){
 if(read('before4')!==null)return
 const map=localData()
 const old=Object.keys(map).some(k=>k.startsWith('studio.profile.')||k==='studio.a75.ansi.v1'||k.startsWith('studio.rgb.')||k.startsWith('games.'))
 save('before4',JSON.stringify(old?{ms:Date.now(),reason:'before4',map}:null))
}
export function snapshot(reason){
 const map=localData()
 const all=[{reason,ms:Date.now(),map},...listCopies()].slice(0,10)
 while(all.length){
    try{localStorage.setItem('dd31.copies',JSON.stringify(all));return true}
    catch{all.pop()}
 }
 toast(t('Недостаточно места для копии. Экспортируйте профили.','Storage full. Please export your profiles.'))
 return false
}
function copies(){
 const list=listCopies()
 try{
    const pinned=JSON.parse(read('before4'))
    if(pinned?.reason==='before4'&&pinned.map&&Number.isFinite(pinned.ms))list.unshift(pinned)
 }catch{}
 show(t('Резервные копии','Backups'),'layers',
   note(t('До 10 локальных копий профилей, подсветки и правил игр. Данные диагностики в них не входят.','Up to 10 local copies of profiles, lights and game rules. No diagnostic data.'))+
   '<button class="btn primary" id="takeCopy">'+icon('plus')+t('Создать копию','Back up now')+'</button><div id="copyList"></div>')
 on('takeCopy',()=>{if(snapshot('manual'))copies()})
 const reasons={manual:t('Вручную','Manual'),reset:t('До сброса','Before reset'),save:t('До сохранения','Before save'),delete:t('До удаления','Before deletion'),import:t('До импорта','Before import'),update:t('До обновления','Before update'),restore:t('До восстановления','Before restore')}
 reasons.before4=t('До обновления до 4.0','Before the 4.0 update')
 for(const copy of list){
   const b=document.createElement('button');b.className='ddLink'
   b.textContent=(reasons[copy.reason]||'Studio')+' · '+when(copy.ms)
   b.insertAdjacentHTML('beforeend',icon('undo'))
   b.onclick=()=>{
     if(editsPending()||inUse()||isMeasuring()||activeGame())return toast(t('Завершите редактирование, тест или игру.','Finish testing, playing or writing first.'))
     show(t('Восстановить копию?','Restore backup?'),'undo',note(t('Профили всех моделей будут заменены. Автопереключение отключится. Studio перезагрузится.','Profiles for all devices will be replaced. Game switching will be turned off and Studio will reload.'))+footer(t('Восстановить','Restore')))
     on('accept',()=>{
       if(!snapshot('restore'))return
       for(const key of Object.keys(localStorage))if(scoped.test(key))localStorage.removeItem(key)
       for(let [key,value] of Object.entries(copy.map)){
          if(!scoped.test(key))continue
          if(key.startsWith('games.'))value=JSON.stringify({...JSON.parse(value),enabled:false,hardware:false})
          safeSave(key,value)
       }
       location.reload()
     })
   }
   $('copyList').append(b)
 }
}
function support(){
 show(t('Поддержать проект','Support the project'),'heart',
   '<div class="ddHero">'+icon('heart')+'<strong>'+t('Спасибо, что пользуешься Studio','Thanks for using Studio')+'</strong>'+
   note(t('Звезда на GitHub помогает другим найти проект. Если чего-то не хватает, расскажи об этом автору.','Starring the project helps others find it. Send feedback if something is missing.'))+'</div>'+
   ext(repo,t('Поставить звезду на GitHub','Star on GitHub'),'star')+
   ext(repo+'/issues/new?template=idea.md',t('Предложить функцию','Suggest a feature'),'spark')+
   ext(repo+'/issues/new?template=bug.md',t('Сообщить об ошибке','Report an issue'),'info')+
   ext(repo+'/issues/new?template=keyboard.md',t('Запросить поддержку модели','Request a keyboard'),'keyboard')+
   item('tech',t('Скопировать сведения о сборке','Copy build details'),'layers')+
   note(t('На GitHub откроется форма. Ничего не отправляется автоматически.','GitHub opens a form. Nothing is submitted automatically.')))
 on('tech',async()=>{
   const details='Studio '+current+' / '+fullName(model)+' / firmware '+(device.info?.digits||'–')+' / WebHID '+!!navigator.hid
   try{await navigator.clipboard.writeText(details);toast(t('Сведения скопированы','Details copied'))}catch{message('Studio',details)}
 })
}
function settings(){
 show(t('Настройки Studio','Studio settings'),'sliders',
 '<div class="ddPair"><span>'+t('Язык','Language')+'</span><select id="lang"><option translate="no" value="ru">Русский</option><option value="en">English</option><option value="zh">简体中文</option></select></div>'+
 toggle('appearance',t('Тёмная тема','Dark theme'),document.documentElement.classList.contains('dark'))+
 toggle('reconnect',t('Подключать разрешённую клавиатуру','Reconnect authorized keyboard'),localStorage.getItem('studio.reconnect')!=='off')+
 toggle('motion',t('Уменьшить анимацию','Reduce motion'),enabled('motion'))+
 (caps.install?item('systemPage',t('Система','System'),'sliders'):'')+
 item('openUpdates',t('Обновления','Updates'),'refresh')+
 item('backups',t('Резервные копии','Backups'),'layers')+
 item('deviceReport',t('Данные клавиатуры','Keyboard details'),'keyboard')+
 item('rulesPage',t('Автопереключение','Game switching'),'target')+
 item('privacy',t('Конфиденциальность','Privacy'),'eye')+
 item('about',t('О приложении','About'),'info'))
 $('lang').value=lang
 $('lang').onchange=()=>{
   if(editsPending()||inUse()||isMeasuring()){$('lang').value=lang;toast(t('Сначала завершите замер и редактирование.','Finish recording or writing first.'));return}
   save('lang',$('lang').value);location.reload()
 }
 on('appearance',()=>{$('theme').click();settings()})
 on('deviceReport',deviceReport)
 on('reconnect',()=>{safeSave('studio.reconnect',localStorage.getItem('studio.reconnect')==='off'?'on':'off');settings()})
 on('motion',()=>{save('motion',+!enabled('motion'));document.body.classList.toggle('still',enabled('motion'));settings()})
 on('systemPage',systemSettings)
 on('openUpdates',updates);on('backups',copies);on('rulesPage',()=>$('games').click())
 on('privacy',()=>show(t('Конфиденциальность','Privacy'),'eye',
  note(t('Профили и их копии хранятся в этом браузере. Диагностика запускается с согласия на каждый тест. Сводные результаты остаются в памяти окна.','This browser stores your profiles and backups. Measurements require permission for each session. Results stay in window memory.'))+
  note(t('Для смены профиля Studio проверяет активное окно. Если включено удержание профиля, Windows также проверяет, запущена ли выбранная игра. История ввода не сохраняется. При проверке обновлений настройки клавиатуры не отправляются на GitHub.','Studio checks the active app for game switching. When you keep a game profile, Windows also checks whether that game is running. No input history is saved. Update checks contact GitHub without sending keyboard settings.'))+
  item('eraseCopies',t('Удалить резервные копии','Delete local backups'),'trash')))
 on('about',()=>show('DrunkDeer Studio','info','<div class="ddHero"><img src="images/mark.svg" alt=""><strong>Studio '+current+'</strong>'+note(t('Фанатский проект. Мы не связаны с производителем DrunkDeer.','A fan project, independent of DrunkDeer.'))+'</div>'+
  ext('NOTICES.txt',t('Лицензии','Licenses'),'info')+ext(repo,'GitHub','star')+ext(repo+'/releases',t('История изменений','Release history'),'refresh')+
  ext('https://drunkdeer-antler.com/drunk/index.html',t('Открыть Antler на сайте производителя','Open Antler on the vendor website'),'keyboard')+
  note(t('Закройте соединение USB в Studio перед открытием другого конфигуратора.','Disconnect USB in Studio before using a different configurator.'))))
}
function systemSettings(){
 show(t('Система','System'),'sliders',
   '<div id="systemPrefs">'+
   '<div class="systemRow">'+toggle('startup',t('Запускать вместе с Windows','Start with Windows'),false)+
     note(t('Studio откроется при входе в твою учётную запись.','Studio opens when you sign in to your Windows account.'))+'</div>'+
   '<div class="systemRow">'+toggle('minimized',t('Запускать в свёрнутом виде','Start minimized'),false)+
     note(t('Только при автозапуске. Окно свернётся, а профили смогут переключаться при запуске игр.','Only applies at sign-in. Studio minimizes the window so game switching can still run.'))+'</div>'+
   '<div class="systemRow">'+toggle('tray',t('Сворачивать в трей при закрытии','Keep Studio in the tray on close'),true)+
     '<p class="smallnote" id="closeHint"></p></div>'+
   '<div class="systemStatus" role="status" id="systemStatus"></div>'+
   '<div class="ddAct"><button id="backSettings" class="textLink">'+icon('left')+t('Настройки','Settings')+'</button>'+
   '<button class="mini" id="systemRetry" hidden>'+t('Повторить','Retry')+'</button></div></div>')
 const root=$('systemPrefs'),status=$('systemStatus')
 const switches=[...root.querySelectorAll('[role=switch]')]
 let state
 function display(){
    for(const button of switches){
       button.setAttribute('aria-checked',String(state[button.id]))
       const blocked=state.other&&button.id!=='tray'||button.id==='minimized'&&!state.startup
       button.disabled=blocked
       button.closest('.systemRow').classList.toggle('inactive',blocked)
    }
    $('closeHint').textContent=state.tray?
      t('Крестик закроет окно, но Studio останется рядом с часами. Чтобы сохранить связь с клавиатурой и переключать профили в играх, сверни окно кнопкой «−».','Closing the window keeps the local server and tray icon running. Use Minimize to keep USB and game switching active.'):
      t('Крестик в отдельном окне завершит работу Studio и локального сервера.','Closing the standalone window also stops Studio and the local server.')
 }
 async function change(action='status'){
    switches.forEach(btn=>btn.disabled=true)
    $('systemRetry').hidden=true
    status.classList.remove('problem')
    status.textContent=action==='status'?t('Читаю настройки Windows…','Reading Windows settings…'):t('Сохраняю…','Saving…')
    try{
       const r=await fetch('/api/system',{method:'POST',headers:{'X-Studio':'desktop-3','Content-Type':'application/json'},
          body:JSON.stringify({action,value:action==='status'?undefined:!state[action]}),signal:AbortSignal.timeout(6000)})
       const next=await r.json()
       if(!root.isConnected)return
       if(next.error)throw Error(next.error)
       if(!r.ok||!next.windows||switches.some(btn=>typeof next[btn.id]!=='boolean'))throw Error('response')
       state=next
       display()
       status.textContent=state.other?t('Автозапуск уже настроен для другой копии Studio. Выключи его в той копии, чтобы выбрать эту.','Another Studio copy starts with Windows. Turn off startup there before enabling it here.'):
         action==='status'?t('Изменения сохраняются сразу.','Changes are saved automatically.'):t('Сохранено в Windows','Saved in Windows')
    }catch(e){
       if(!root.isConnected)return
       if(state)display()
       status.classList.add('problem')
       status.textContent=e.message==='path'?t('Для автозапуска нужен более короткий путь к Studio.','Use a shorter path to Studio for Windows startup.'):
          t('Не удалось получить подтверждение от Windows. Проверь настройки ещё раз.','Windows did not confirm these settings. Check them again.')
       $('systemRetry').hidden=false
    }
 }
 for(const button of switches)button.onclick=()=>change(button.id)
 on('systemRetry',()=>change())
 on('backSettings',settings)
 change()
}
async function request(action,version){
 const r=await fetch('/api/update',{method:'POST',headers:{'X-Studio':'desktop-3','Content-Type':'application/json'},body:JSON.stringify({action,channel:channel(),version}),cache:'no-store',signal:AbortSignal.timeout(action==='check'?85000:380000)})
 if(!r.ok)throw Error('network')
 const data=await r.json()
 if(data.error)throw Error(data.error)
 return data
}
function badge(){
 const exists=found&&found.version!==read('skip')
 $('versionText').textContent=exists?t('Доступна ','Available ')+found.version:'Studio '+current
 $('version').classList.toggle('ready',!!exists)
}
function failure(e){
 const errors={
   network:t('Не удалось получить релизы GitHub. Проверьте сеть и доступность репозитория.','Cannot reach GitHub Releases. Check your connection and the repository.'),
   signature:t('Ошибка подписи Ed25519. Установка заблокирована.','Invalid Ed25519 signature. Installation blocked.'),
   digest:t('Контрольная сумма не совпадает. Установка заблокирована.','Checksum mismatch. Installation blocked.'),
   changed:t('Список версий изменился. Проверьте ещё раз.','Release changed. Check again.'),
   cancelled:t('Установка отменена.','Installation cancelled.'),
   write:t('Закройте другие копии Studio и проверьте доступ на запись в папку.','Close other Studio instances and check folder permissions.'),
   curl:t('Не найден системный curl.exe. Проверьте версию Windows.','System curl.exe not found. Check your Windows version.')
 }
 return errors[e.message]||t('Не удалось завершить операцию. Проверьте файлы и подключение.','Unable to complete operation. Check your files and network.')
}
async function check(manual){
 if(checking||updating)return
 checking=true;feedback='';const selected=channel()
 if(manual)updates()
 try{
   const data=await request('check')
   if(selected!==channel())return
   if(!/^\d+\.\d+\.\d+(-[a-zA-Z0-9.-]+)?$/.test(data.version))throw Error('response')
   found=data.current?null:data;save('last',Date.now())
   feedback=found?'':t('Установлена актуальная версия','Studio is up to date')
   if(manual&&found)save('skip','')
   if(found&&!manual&&read('skip')!==found.version){
     const text=t('Доступна Studio ','Studio update available ')+found.version
     toast(text,5500)
     if(enabled('notify')&&window.Notification?.permission==='granted')new Notification(text,{tag:'studio-update'})
   }
 }catch(e){feedback=failure(e)}
 finally{checking=false;badge();if($('checkNow')&&modal.open)updates()}
}
function updates(){
 const can=!!caps.install
 const newer=found&&found.version!==read('skip')
 show(t('Обновления','Updates'),'refresh',
   '<div class="ddHero">'+icon(newer?'spark':'refresh')+'<strong>'+(newer?'Studio '+current+' → '+found.version:'Studio '+current)+'</strong><span id="feedback" role="status"></span></div>'+
   (newer?'<div id="changeNotes"></div><div class="ddAct"><button class="textLink" id="skip">'+t('Пропустить версию','Skip this version')+'</button><button class="mini" data-close>'+t('Позже','Later')+'</button></div>'+
    (can?'<button class="btn primary ddMain" id="install">'+t('Скачать и установить','Download and install')+' · '+(found.size/1048576).toFixed(1)+' MB</button>':ext(repo+'/releases',t('Скачать с GitHub','Download from GitHub'),'bottom')):'')+
   '<div class="ddPair"><span>'+t('Канал обновлений','Update channel')+'</span><select id="channel"><option value="stable">Stable</option><option value="beta">Beta</option></select></div>'+
   toggle('autoCheck',t('Проверять раз в сутки','Check daily'),enabled('auto'))+
   toggle('notify',t('Системные уведомления','System notifications'),enabled('notify'))+
   note(t('Проверка обращается к GitHub. Установка выполняется по твоему подтверждению.','Checks contact GitHub. Installation requires your confirmation.'))+
   '<button class="btn dark ddMain" id="checkNow">'+icon('refresh')+t('Проверить обновления','Check for updates')+'</button>'+
   (caps.rollback?item('rollback',t('Вернуть предыдущую сборку','Restore previous version'),'undo'):'')+
   ext(repo+'/releases',t('История изменений','Release history'),'layers'))
 $('feedback').textContent=checking?t('Проверяем GitHub…','Checking GitHub…'):feedback||(newer?t('Доступно обновление','Update available'):read('last')?t('Проверено ','Last checked ')+when(read('last')):t('Локальная версия · Windows x64','Local version · Windows x64'))
 if(newer)$('changeNotes').textContent=String(found.notes||'').slice(0,2500)
 $('checkNow').disabled=checking;$('channel').disabled=checking;$('channel').value=channel()
 $('channel').onchange=e=>{save('channel',e.target.value);save('last','');found=null;feedback='';badge();updates()}
 on('checkNow',()=>check(true))
 on('skip',()=>{save('skip',found.version);badge();close()})
 on('install',()=>confirmInstall('install'));on('rollback',()=>confirmInstall('rollback'))
 on('autoCheck',()=>{save('auto',+!enabled('auto'));updates();scheduled()})
 on('notify',async()=>{
   if(enabled('notify'))save('notify',0)
   else if(window.Notification&&await Notification.requestPermission()==='granted')save('notify',1)
   else toast(t('Уведомления отключены в браузере.','Browser notifications are disabled.'))
   if($('notify')&&modal.open)updates()
 })
}
function confirmInstall(action){
 const title=action==='rollback'?t('Вернуть предыдущую версию?','Restore previous version?'):t('Установить обновление?','Install update?')
 show(title,'refresh',note(t('Закрой игру и другие окна Studio. Мы сохраним копию профилей. После проверки файлов Windows запросит подтверждение перезапуска.','Close your game and other Studio windows. Profiles will be backed up. After verification, confirm the restart in Windows.'))+footer(t('Продолжить','Continue')))
 on('accept',async()=>{
    if(updating||checking||editsPending()||inUse()||isMeasuring()||activeGame())return toast(t('Сначала завершите игру, диагностику и редактирование.','Finish playing, diagnostics or writing first.'))
    if(!device.info && navigator.locks?.query){
       const locks=await navigator.locks.query()
       if(locks.held.some(lock=>lock.name==='drunkdeer-studio-device'))return toast(t('Сначала отключи клавиатуру в другом окне Studio.','Disconnect the device in the other Studio window first.'))
    }
    if(!snapshot('update'))return
    updating=true
    show(t('Подготовка Studio','Preparing Studio'),'refresh','<progress class="ddMain"></progress>'+note(t('Проверяем файлы. Подтверди перезапуск в окне Windows.','Verifying files. Confirm the restart in Windows.')),null,true)
    try{
       const r=await request(action,found?.version)
       if(!r.restart)throw Error('restart')
       for(let i=0;i<25;i++){
          await new Promise(resolve=>setTimeout(resolve,1000))
          try{const next=await request('status');if(next.version!==current){location.reload();return}}catch{}
       }
       message('Studio',t('Открой Studio заново. Если запуск не удался, используй файл .previous.exe рядом с программой.','Reopen Studio. If startup fails use the adjacent .previous.exe backup.'))
    }catch(e){message('Studio',failure(e))}
    finally{updating=false}
 })
}
function scheduled(){
 if(enabled('auto')&&Date.now()-Number(read('last')||0)>=86400000&&Date.now()-Number(read('attempt')||0)>3600000&&!inUse()&&!activeGame()&&!isMeasuring()){
    save('attempt',Date.now());check(false)
 }
}
export function initSettings(app){
 editsPending=app.editing
 document.body.classList.toggle('still',enabled('motion'))
 on('settings',settings);on('support',support);on('version',updates)
 document.addEventListener('click',e=>{
   if(e.target.closest?.('#eraseCopies')){
     show(t('Удалить все копии?','Remove all backups?'),'trash',note(t('Текущие профили сохранятся.','Current profiles will remain.'))+footer(t('Удалить','Delete')))
     on('accept',()=>{localStorage.removeItem('dd31.copies');save('before4','null');close()})
   }
 })
 document.addEventListener('studio-notice',e=>{
    history.unshift([Date.now(),String(e.detail)]);history.length=Math.min(20,history.length)
    $('notifications').classList.add('unread')
 })
 on('notifications',()=>{
   $('notifications').classList.remove('unread')
   show(t('Уведомления','Notifications'),'bell',item('openUpdates',t('Обновления Studio','Studio updates'),'refresh')+'<div id="recent"></div>')
   on('openUpdates',updates)
   for(const [ms,body] of history){const p=document.createElement('p');p.textContent=when(ms)+' · '+body;$('recent').append(p)}
   if(!history.length)$('recent').textContent=t('Пока нет уведомлений','No notifications yet')
 })
 request('status').then(data=>{
   caps=data
   if(modal.open&&$('checkNow'))updates()
   if(modal.open&&$('lang')&&caps.install&&!$('systemPage'))settings()
 }).catch(()=>{})
 if(read('auto')===null){
   const box=document.createElement('div')
   box.id='consentUpdate'
   box.innerHTML=icon('refresh')+'<span>'+t('Проверять обновления на GitHub раз в сутки?','Check GitHub for updates daily?')+'</span><button class="mini" id="allowCheck">'+t('Включить','Enable')+'</button><button class="icon" id="noCheck" aria-label="'+t('Оставить выключенным','Keep disabled')+'">'+icon('x')+'</button>'
   document.querySelector('.work').append(box)
   const decide=v=>{save('auto',v);box.remove();scheduled()}
   on('allowCheck',()=>decide(1));on('noCheck',()=>decide(0))
   document.addEventListener('click',e=>{if(e.target.closest?.('#autoCheck'))box.remove()})
 }
 scheduled();setInterval(scheduled,15*60000)
 if(location.hash==='#updates'){updates();historyReplace()}
}
function historyReplace(){window.history.replaceState(null,'',location.pathname+location.search)}


// This is a local view of the last verified identity reply. No new USB request,
// keystrokes, serial numbers, or values from a Studio profile are included.
function deviceReport(){
 const title=t('Данные клавиатуры','Keyboard details')
 const info=device.info
 if(!info||info.model!==model.id){
    show(title,'keyboard',note(t('Подключи клавиатуру по USB кнопкой в шапке. Здесь появятся режимы, которые она сообщила при подключении.','Connect using the USB button at the top to see the modes reported by your keyboard.')))
    return
 }
 const effects=model.effects.filter(e=>![1,20,21].includes(e.num)).map(e=>translatedLabel(e.name))
 const data={source:'device-identity',readAt:new Date(info.readAt).toISOString(),
    model:fullName(model),firmware:'0.'+info.digits,
    reference:{source:'studio-catalog',effects},
    modes:{'Rapid Trigger':info.rt,'Turbo':info.turbo,'Last Win':info.lw,'RDT':info.rdt}}
 const row=(name,value)=>'<div class="ddPair"><span>'+name+'</span><b>'+value+'</b></div>'
 show(title,'keyboard',
   note(t('Последний ответ клавиатуры','Last keyboard reply')+' · '+when(info.readAt))+
   row(data.model,t('Прошивка ','Firmware ')+data.firmware)+
   Object.entries(data.modes).map(([name,value])=>row(name,value?t('Вкл.','On'):t('Выкл.','Off'))).join('')+
   note(t('Это текущие режимы. В ответе нет заводских сцен, цветов клавиш и порогов срабатывания. Отчёт не подходит для восстановления настроек.',
          'These are the current modes. The reply does not contain factory scenes, key colors or actuation points. This report cannot restore settings.'))+
   '<details id="catalogEffects"><summary>'+t('Эффекты из каталога Studio','Effects in the Studio catalog')+'</summary>'+
   note(t('Справочный список для модели. Версия прошивки может влиять на доступность эффектов.','Model reference only. Availability depends on firmware.'))+
   note(effects.join(' · '))+'</details>'+
   item('exportReport',t('Скачать отчёт в JSON','Download JSON report'),'export'))
 on('exportReport',()=>{
    const a=document.createElement('a')
    a.href=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}))
    a.download='DrunkDeer-'+model.id+'-status.json'
    a.click()
    setTimeout(()=>URL.revokeObjectURL(a.href),4000)
 })
}
