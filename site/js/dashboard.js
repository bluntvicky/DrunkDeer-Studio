import {storage} from './storage.js'
import {lang} from './language.js'
import {initSettings} from './settings.js'
import {$,toast,show,modal,close,safeSave} from './ui.js'
import {icon} from './art.js'
import {match,filters,report,acquire,identifyNative} from './devices.js'

const tr=(ru,en,zh)=>({ru,en,zh})[lang]
const query=new URLSearchParams(location.search)
const route=new AbortController()
let shell,active,release,controller,busy=false,opening=false,stopTest
let replugged=false
const text=(name,ru,en,zh)=>'<button type="button" class="ksLink" id="'+name+'">'+tr(ru,en,zh)+'</button>'
const canUse=()=>navigator.hid?.requestDevice&&window.isSecureContext
const noUSB=()=>toast(tr('Для доступа по USB открой Studio в Chrome или Edge.','USB requires Chrome or Edge.','请使用 Chrome 或 Edge 连接 USB。'))
const title=model=>document.title='Keyboard Studio'+(query.get('studio')==='app'?' — ':' · ')+model
function theme(){
 const isDark=document.documentElement.classList.contains('dark')
 $('ksTheme').innerHTML=icon(isDark?'sun':'moon')
 if($('ksMode'))$('ksMode').innerHTML=$('ksTheme').innerHTML
}
function abandon(){
 controller?.dispose()
 controller=null
 const previous=active,done=release
 active=release=null
 if(previous?.opened)return previous.close().catch(()=>{}).finally(()=>done?.())
 done?.()
}
async function editor(d){
 stopTest?.()
 route.abort()
 const {activate}=await import('./studio.js')
 const consent=$('consentUpdate')
 if(consent)document.querySelector('.work').append(consent)
 shell.remove();shell=null
 document.documentElement.classList.remove('launch')
 await activate(d)
}
function test(){
 let current
 const clear=()=>{
   window.removeEventListener('keydown',listen,true)
   window.removeEventListener('blur',stop)
   if(current)current.textContent="…"
   stopTest=null
 }
 const stop=()=>{if(stopTest){clear();close()}}
 function listen(e){
   if(e.code==='Escape'){stop();return}
   if(e.code==='Tab')return
   if(e.metaKey||e.altKey||e.ctrlKey)return
   if(e.target.closest?.('button')&&['Space','Enter'].includes(e.code))return
   e.preventDefault()
   if(!e.repeat&&e.code)current.textContent=e.code
 }
 show(tr('Проверка клавиш','Key test','按键测试'),'keyboard',
   '<p>'+tr('Нажми клавишу на любой клавиатуре. Здесь видна только последняя клавиша, которую передал браузер. Для выхода нажми Esc.','Press a key on any keyboard. Only the last code received by this window appears here. Esc ends the test.','按下任意键盘上的按键。仅显示窗口最后收到的按键代码。按 Esc 结束。')+'</p>'+
   '<output id="ksTestKey" tabindex="0">…</output><div class="modalfoot"><button class="btn dark" data-close>'+tr('Завершить','Finish','结束')+'</button></div>',clear)
 current=$('ksTestKey')
 current.focus()
 stopTest=stop
 window.addEventListener('keydown',listen,true)
 window.addEventListener('blur',stop)
}
function request(d){
 const url='https://github.com/bluntvicky/DrunkDeer-Studio/issues/new?template=keyboard.md'
 show(tr('Добавить мою клавиатуру','Request a keyboard','申请支持键盘'),'keyboard',
  '<p>'+tr('Скопируй данные USB и добавь их в заявку вместе с моделью с наклейки. Серийный номер не нужен. Ничего не отправляется автоматически.','Copy the USB details and include your model in a GitHub request. Leave out serial numbers. Nothing is sent automatically.','复制 USB 信息并填写键盘型号，无需序列号。数据不会自动发送。')+'</p>'+
  '<pre id="ksReport" hidden></pre><div class="modalfoot"><button class="btn secondary" id="ksInspect">'+tr('Выбрать USB-устройство','Choose USB device','选择 USB 设备')+'</button><button class="btn secondary" id="ksCopy" hidden>'+tr('Скопировать','Copy','复制')+'</button><a class="btn dark" href="'+url+'" target="_blank" rel="noopener noreferrer">GitHub '+icon('external')+'</a></div>')
 const display=device=>{
   $('ksReport').hidden=$('ksCopy').hidden=false
   $('ksReport').textContent=JSON.stringify(report(device),null,2)
 }
 if(d)display(d)
 $('ksInspect').onclick=async()=>{
   if(!canUse())return noUSB()
   try{
     const [device]=await navigator.hid.requestDevice({filters:[]})
     if(device&&$('ksReport'))display(device)
   }catch{}
 }
 $('ksCopy').onclick=async()=>{
   try{await navigator.clipboard.writeText($('ksReport').textContent);$('ksCopy').textContent=tr('Скопировано','Copied','已复制')}
   catch{getSelection().selectAllChildren($('ksReport'))}
 }
}
function picture(){
 const labels=['Esc 1 2 3 4 5 6 7 8 9 0 – + ←','Tab Q W E R T Y U I O P [ ]','Caps A S D F G H J K L ; ↵','Shift Z X C V B N M , . ↑ /','Ctrl Fn Alt _ Alt → ↓ ←']
 return '<div class="ksIllustration" aria-hidden="true">'+labels.map(row=>'<div>'+row.split(' ').map(k=>'<i class="'+(k==='_'?'space':k==='↵'||k==='Esc'?'orange':'WASD'.includes(k)?'brown':'')+'">'+(k==='_'?'':k)+'</i>').join('')+'</div>').join('')+'</div>'
}
function home(message='',device){
 title(tr('Подключение','Connect','连接'))
 const area=$('ksBody')
 area.innerHTML='<div class="ksWelcome"><div class="ksIntro"><div class="ksPill">USB · WebHID</div><h1>'+tr('Подключи клавиатуру','Connect your keyboard','连接键盘')+'</h1><p>'+tr('Подключи кабель и разреши доступ в окне браузера. Studio сама подберёт раскладку и покажет доступные настройки.','Plug in your keyboard and allow access in the browser. Studio will show settings for your layout.','使用数据线连接并在浏览器中授权。Studio 会显示匹配的布局和可用设置。')+'</p>'+
 '<button class="btn primary" id="ksConnect">'+icon('plug')+tr('Подключить','Connect','连接')+'</button><div id="ksHint" role="status"></div></div><div class="ksCover">'+picture()+'</div></div>'+
 '<div class="ksTiles"><button id="ksOffline">'+icon('layers')+'<span><b>'+tr('Редактор DrunkDeer','DrunkDeer editor','DrunkDeer 编辑器')+'</b><small>'+tr('Открыть профили без подключения','Open profiles offline','离线查看配置')+'</small></span>'+icon('chevron')+'</button><button id="ksTest">'+icon('keyboard')+'<span><b>'+tr('Проверить клавиши','Test keys','按键测试')+'</b><small>'+tr('Без записи истории','No input history','不保留输入历史')+'</small></span>'+icon('chevron')+'</button><button id="ksRequest">'+icon('plus')+'<span><b>'+tr('Добавить модель','Request a model','申请新型号')+'</b><small>'+tr('Подготовить заявку на GitHub','Prepare a GitHub request','准备 GitHub 请求')+'</small></span>'+icon('chevron')+'</button></div>'+
 '<p class="ksNote">'+tr('В бете доступны отдельные модели','Selected models in this beta','测试版支持部分型号')+' · DrunkDeer, ZET, ARDOR, CIDOO, Dark Project</p>'
 $('ksHint').textContent=message
 $('ksConnect').onclick=choose
 $('ksOffline').onclick=()=>{
   const url=new URL(location.href)
   url.searchParams.delete('home')
   url.searchParams.set('editor','drunkdeer')
   location.assign(url)
 }
 $('ksTest').onclick=test
 $('ksRequest').onclick=()=>request(device)
}
function connectionError(stage){
 switch(stage){
   case 'access':return tr('Доступ к USB заблокирован. Проверь разрешения Studio в браузере.','USB access blocked. Check Studio permissions in your browser.','USB 访问被阻止。请检查浏览器中 Studio 的权限。')
   case 'open':return tr('Не удалось открыть USB-интерфейс. Закрой другие программы подсветки и повтори подключение.','Could not open the USB interface. Close other lighting apps and reconnect.','无法打开 USB 接口。请关闭其他灯光软件并重新连接。')
   case 'timeout':return tr('Клавиатура не ответила на запрос версии. Переподключи кабель и нажми «Подключить».','No reply to the version request. Reconnect the cable and click Connect.','键盘未响应版本请求。请重新插拔连接线并点击连接。')
   case 'request':return tr('Не удалось запросить версию по USB. Проверь кабель и повтори подключение.','Could not request the version over USB. Check the cable and reconnect.','无法通过 USB 请求版本信息。请检查连接线并重试。')
   case 'revision':return tr('Версия клавиатуры не распознана. Можно добавить модель через GitHub.','Unrecognized revision. You can request support via GitHub.','未识别此版本。可在 GitHub 上申请支持。')
   default:return tr('Не удалось открыть редактор. Перезапусти Studio.','Could not open the editor. Restart Studio.','无法打开编辑器。请重启 Studio。')
 }
}
async function connect(d){
 const adapter=match(d)
 if(!adapter||busy||active||modal.open)return
 if(adapter.editor){busy=true;return editor(d)}
 busy=true
 if($('ksConnect'))$('ksConnect').disabled=true
 let stage='open'
 try{
   release=await acquire()
   if(!release){home(tr('Клавиатура занята в другом окне Studio.','Another Studio window is using this keyboard.','另一个窗口正在使用键盘。'));return}
   active=d
   if(!d.opened)await d.open()
   if($('ksHint'))$('ksHint').textContent=tr('Проверяю модель и читаю настройки…','Checking model and reading settings…','正在检查型号和读取设置…')
   if(d!==active){if(d.opened)await d.close();return}
   stage='revision'
   const adapterDevice=await adapter.detect(d,reason=>{stage=reason})
   if(d!==active)return
   if(!adapterDevice||!d.opened)throw Error('Unknown revision')
   stage='editor'
   if(adapterDevice.readLighting&&!adapterDevice.initialLight){
     // Read a verified baseline before showing any lighting sliders. A failed
     // lighting probe must not unlock writes or make key mapping disappear.
     try{adapterDevice.initialLight=await adapterDevice.readLighting()}
     catch{adapterDevice.effects=[]}
     if(d!==active)return
     if(!d.opened)throw Error('Detached')
   }
   title(adapterDevice.brand+' '+adapterDevice.model)
   const {openPanel}=await import('./panel.js')
   if(d!==active||!d.opened)return
   controller=openPanel($('ksBody'),adapterDevice,{tr,test,request:()=>request(d),disconnect:async()=>{
     await abandon()
     home()
   }})
 }catch{
   if(active===d){await abandon();home(connectionError(stage),d)}
   else if(!active&&d.opened)await d.close().catch(()=>{})
 }finally{
   busy=false
   if($('ksConnect'))$('ksConnect').disabled=false
   checkReplug()
 }
}
async function choose(){
 if(!canUse())return noUSB()
 if(opening||busy||active)return
 opening=true
 try{
   const devices=await navigator.hid.requestDevice({filters})
   const selected=devices.filter(match)
   if(selected.length===1)await connect(selected[0])
   else if(devices.length)home(tr('Неоднозначный USB-интерфейс. Подготовь заявку на поддержку.','Ambiguous USB interface. Please request support.','USB 接口不明确，请申请支持。'),devices[0])
 }catch(e){
   if(e.name==='SecurityError'||e.name==='NotAllowedError')home(connectionError('access'))
   else if(e.name!=='NotFoundError')home(connectionError('open'))
 }
 finally{opening=false;checkReplug()}
}
// A disconnect clears active immediately. A matching connect event can
// arrive while the previous identity request still owns the opening slot.
function checkReplug(){
 if(!replugged||busy||opening)return
 replugged=false
 if(!route.signal.aborted)discover()
}
async function discover(){
 if(busy||opening||active||modal.open||storage.getItem('studio.reconnect')==='off'||!navigator.hid?.getDevices)return
 try{
   const granted=(await navigator.hid.getDevices()).filter(match)
   if(granted.length===1&&!opening&&!route.signal.aborted)await connect(granted[0])
 }catch{}
}
async function inventory(){
 try{
   const response=await fetch('/api/keyboards',{method:'POST',headers:{'X-Studio':'desktop-3'},signal:AbortSignal.timeout(1800)})
   if(!response.ok)return
   const brand=identifyNative(await response.json())
   if(brand&&$('ksHint')&&!$('ksHint').textContent)$('ksHint').textContent=tr('Возможное совпадение по USB','Possible USB match','可能匹配的 USB 设备')+' · '+brand
 }catch{}
}
export async function start(){
 shell=document.createElement('div')
 shell.className='ksShell'
 shell.setAttribute('translate','no')
 shell.innerHTML='<div class="ksTop"><div class="ksLogo"><img src="images/mark.svg" alt=""><b>Keyboard</b> Studio</div><div class="ksSpacer"></div><button id="ksTheme" class="icon" aria-label="'+tr('Сменить тему','Theme','主题')+'"></button><button id="ksConfig" class="icon" aria-label="'+tr('Настройки','Settings','设置')+'">'+icon('sliders')+'</button></div><div id="ksBody"></div><div class="ksBottom">'+text('ksUpdates','5.0 · Бета 6','5.0 · Beta 6','5.0 · 测试版 6')+text('ksSupport','Поддержать проект','Support the project','支持项目')+'</div>'
 document.body.append(shell)
 if(query.get('editor')==='drunkdeer')return editor()
 home()
 $('theme').onclick=$('ksTheme').onclick=()=>{
   const dark=document.documentElement.classList.toggle('dark')
   safeSave('dd.theme',dark?'dark':'light')
   theme()
 }
 theme()
 $('ksConfig').onclick=()=>$('settings').click()
 $('ksUpdates').onclick=()=>$('version').click()
 $('ksSupport').onclick=()=>$('support').click()
 initSettings({generic:true,editing:()=>!!(busy||controller?.editing())})
 if($('consentUpdate'))shell.append($('consentUpdate'))
 const options={signal:route.signal}
 window.addEventListener('pagehide',abandon,options)
 window.addEventListener('beforeunload',event=>{
   if(controller?.editing()){event.preventDefault();event.returnValue=true}
 },options)
 navigator.hid?.addEventListener('connect',()=>{
   if(busy&&!active)replugged=true
   else discover()
   inventory()
 },options)
 navigator.hid?.addEventListener('disconnect',async e=>{
   if(e.device!==active)return
   if(modal.open)close()
   await abandon()
   home(tr('Клавиатура отключена','Keyboard disconnected','键盘已断开'))
 },options)
 inventory()
 if(!query.has('home'))await discover()
 else{
   const url=new URL(location.href)
   url.searchParams.delete('home')
   history.replaceState(null,'',url)
 }
}
