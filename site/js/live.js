import {storage as localStorage} from './storage.js'
import {$,copy,show,close,footer,toast,message,modal,safeSave} from './ui.js'
import {device,automaticWrite,plan} from './usb.js'
import {pauseSensors,resumeSensors,activeGame} from './session.js'
import {model} from './keyboard.js'
import {hasKnob,tones,colorStops} from './profile.js'
import {t} from './language.js'

// The picker previews a temporary light layer. Profile history receives only the accepted color.
let audition=null
function latest(){
 const profile=app.get()
 return audition?{...profile,studio:{...profile.studio,light:audition}}:profile
}
export function previewLight(light){
 audition=light
 queuePreview()
}
let saving=false
let app,session=null,timer,running=null,error='',recovering=false
const recoveryKey=()=> 'studio.rollback.'+model.id
const hasRecovery=()=>!!localStorage.getItem(recoveryKey())
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b)
const sectionNames={sense:'Чувствительность и Rapid Trigger',light:'Подсветка',map:'Назначения всех трёх слоёв',plus:'Режимы, Turbo и RT Plus',knobs:'Регулятор'}
const sectionList=parts=>Object.keys(sectionNames).filter(k=>parts[k]).map(k=>sectionNames[k]).join(' · ')
export const previewing=()=>!!session
export const pendingRecovery=()=>!!device.info&&!session&&hasRecovery()
export const previewBase=()=>session?.id
export const savingHardware=()=>saving||!!running||recovering
export function syncStatus(){
 const online=!!device.info
 $('sync').setAttribute('aria-checked',String(!!session))
 $('sync').disabled=recovering||saving
 $('save').disabled=recovering||saving
 $('save').title=online?'Сохранить профиль и применить настройки на клавиатуре':'Сохранить профиль на этом компьютере'
 $('save').setAttribute('aria-busy',String(saving))
 const current={sense:'sense',light:'light',map:$('layer')?.value==='3'?'knobs':'map',extra:'plus'}[document.body.dataset.view]
 const excluded=current&&session&&!session.parts[current]
 $('syncText').textContent=saving?'Записываю…':recovering?t('Возврат…','Restoring…'):pendingRecovery()?t('Вернуть настройки','Restore settings'):
   error?t('Ошибка USB','USB error'):session?(running||timer?t('Применяю…','Applying…'):excluded?t('Применится при сохранении','Applies on save'):t('Live-режим · Вкл.','Live mode · On')):
   t('Live-режим · Выкл.','Live mode · Off')
 $('sync').setAttribute('aria-label',t('Live-режим','Live mode'))
 const hint=t('Все изменения в выбранных разделах сразу передаются на клавиатуру.','All changes in the selected sections are sent to the keyboard immediately.')
 $('syncHint').textContent=error||(hint+(session?' '+sectionList(session.parts):' '+t('Когда режим выключен, нажми «Сохранить».','When live mode is off, click Save.')))
 if($('rgbStatus'))$('rgbStatus').textContent=session?.parts.light||error?$('syncText').textContent:t('Live-режим · Выкл.','Live mode · Off')
 $('syncArea').classList.toggle('warn',!!error||pendingRecovery())
}
function changes(a,b,allowed){
 if(!a)return {...allowed}
 const parts={}
 const x=a.studio,y=b.studio
 const rgb=p=>{
   const l=tones(p.studio.light,p.caseIndex)
   return [l.mode,l.brightness,l.speed,l.color,l.strip,l.mode===21?[p.caseIndex,l.role,l.pattern,colorStops(l,p.caseIndex),l.saturation,l.accent,l.paint]:null]
 }
 if(allowed.sense&&!same(a.keys_array,b.keys_array))parts.sense=true
 if(allowed.light&&!same(rgb(a),rgb(b)))parts.light=true
 if(allowed.map&&!same(x.map.layers,y.map.layers))parts.map=true
 if(allowed.knobs&&!same(x.map.knobs,y.map.knobs))parts.knobs=true
 if(allowed.plus&&(!same(x.plus,y.plus)||(parts.sense||parts.map)&&y.plus.kind!=='off'))parts.plus=true
 if(parts.plus){
    if(allowed.map&&!model.modern)parts.map=true
    if(allowed.sense)parts.sense=true
    if(allowed.light&&x.plus.turbo!==y.plus.turbo)parts.light=true
 }
 return parts
}
async function send(profile,parts){
 await pauseSensors()
 try{await automaticWrite(profile,parts)}finally{resumeSensors()}
}
// A single writer drains the newest snapshot. No trailing write may outrun a reset.
async function drain(s){
 while(session===s){
   const next=copy(latest()),parts=changes(s.last,next,s.parts)
   if(!Object.keys(parts).length){s.last=next;break}
   plan(next,device.info,parts)
   const dirty=Object.keys(changes(s.base,next,s.parts)).length>0
   if(!safeSave(recoveryKey(),JSON.stringify({sig:s.sig,fw:s.fw,base:s.base,parts:s.parts,stripChanged:!!(next.studio.light.strip||s.last?.studio.light.strip)})))throw Error('Недостаточно места для данных возврата.')
   // If the X60 strip had no profile setting, explicitly turn off a previewed strip on reset.
   const target=copy(next)
   if(parts.light&&model.id===603&&!target.studio.light.strip&&s.last?.studio.light.strip)
      target.studio.light.strip={mode:0,brightness:9,speed:5,color:0}
   await send(target,parts)
   if(s!==session)return false
   s.last=next
   if(!dirty)localStorage.removeItem(recoveryKey())
   if(!same(latest(),next))await new Promise(r=>setTimeout(r,audition?75:110))
 }
 return s===session
}
export function queuePreview(){
 if(!session)return
 error=''
 if(!timer&&!running)timer=setTimeout(flushPreview,audition?75:125)
 syncStatus()
}
export function flushPreview(){
 clearTimeout(timer);timer=null
 if(running)return running
 if(!session)return Promise.resolve(!recovering)
 error=''
 running=drain(session).catch(e=>{
    error=e.message
    toast(error,6500)
    return false
 }).finally(()=>{running=null;syncStatus()})
 syncStatus()
 return running
}
// The menu can restore the baseline profile while another profile is previewed.
// Keep that preview open and point any subsequent recovery at the restored base.
export function refreshPreviewBase(id,profile){
 if(session?.id!==id)return
 session.base=copy(profile)
 if(hasRecovery()){
   const key=recoveryKey()
   let record
   try{record=JSON.parse(localStorage.getItem(key))}catch{return}
   if(record?.sig!==session.sig||record?.fw!==session.fw)return
   record.base=session.base
   safeSave(key,JSON.stringify(record))
 }
}
// Manual Save and automatic game switching have different scopes. “For games”
// does not opt a section out of explicit saves. Never reset untouched layers.
export async function saveToKeyboard(){
 if(saving||recovering)return false
 if(pendingRecovery()){recover();return false}
 if(!device.info)return true
 const preview=session
 saving=true
 syncStatus()
 try{
   if(!await flushPreview()||preview!==session||!device.info)return false
   const target=copy(app.get()),{map,plus}=target.studio
   const base=app.saved().studio
   const knobs=hasKnob()&&(map.knobEnabled||map.knobs.some(Boolean)||!same(map.knobs,base.map.knobs))
   const modes=plus.enabled||plus.kind!=='off'||plus.turbo||plus.match!==255||!same(plus,base.plus)
   const remaps=map.enabled||map.layers.some(x=>Object.keys(x).length)||!same(map.layers,base.map.layers)
   const parts={sense:true,light:true,map:!!remaps,knobs,plus:modes}
   // A flushed preview already wrote these sections. Do not duplicate flash writes.
   if(preview)for(const k of Object.keys(parts))if(preview.parts[k])parts[k]=false
   if(parts.plus&&!device.info.modern&&(plus.kind!=='off'||device.info.lw||device.info.rdt))parts.map=true
   if(Object.values(parts).some(Boolean)){
      plan(target,device.info,parts)
      await send(target,parts)
   }
   error=''
   return !!device.info&&preview===session
 }catch(e){
   error=e.message
   message('Не удалось записать профиль на клавиатуру',error)
   return false
 }finally{saving=false;syncStatus()}
}
export function commitPreview(){
 if(!session)return
 session.base=copy(app.get());session.id=app.current()
 localStorage.removeItem(recoveryKey())
 syncStatus()
}
function disconnected(){
 clearTimeout(timer);timer=null;session=null;error=''
 syncStatus()
}
export async function leavePreview(){
 const s=session
 if(!s)return !recovering
 if(running)await running
 if(s!==session)return false
 if(!await restore()||s!==session)return false
 disconnected()
 return true
}
export async function restore(){
 if(session)app.reset(session.id)
 else app.reset(app.current())
 return flushPreview()
}
function recover(){
 if(!pendingRecovery()||recovering)return
 try{
    const r=JSON.parse(localStorage.getItem(recoveryKey()))
    if(r.sig!==device.info.sig||r.fw!==device.info.fw)throw Error('Проверьте модель и версию прошивки перед возвратом настроек.')
    const parts=Object.fromEntries(Object.keys(sectionNames).filter(k=>r.parts[k]===true).map(k=>[k,true]))
    const base=app.validate(r.base)
    base.caseIndex=r.base.caseIndex
    if(!Number.isInteger(base.caseIndex)||base.caseIndex<0||base.caseIndex>6)throw Error('Проверьте данные возврата.')
    if(parts.light&&model.id===603&&!base.studio.light.strip&&r.stripChanged)
       base.studio.light.strip={mode:0,brightness:9,speed:5,color:0}
    plan(base,device.info,parts)
    show('Вернуть сохранённые настройки?','undo','<p>Предпросмотр прервался. Убедитесь, что подключена та же клавиатура. Studio может повторно применить профиль <b id="recoverName"></b>.</p><p class="note">'+sectionList(parts)+'</p><div class="modalfoot"><button id="forget" class="btn secondary">Оставить как есть</button><button id="accept" class="btn primary">Вернуть настройки</button></div>')
    $('recoverName').textContent=base.showname
    $('forget').onclick=()=>{localStorage.removeItem(recoveryKey());close();syncStatus()}
    $('accept').onclick=async()=>{
       close();recovering=true;syncStatus()
       try{
         await send(base,parts)
         localStorage.removeItem(recoveryKey())
         toast('Сохранённые настройки восстановлены')
       }catch(e){message('Не удалось восстановить настройки',e.message)}
       finally{recovering=false;syncStatus();app.offerFinish()}
    }
 }catch(e){message('Не удалось восстановить настройки',e.message)}
}
async function configure(){
 if(recovering||running)return
 if(pendingRecovery())return recover()
 if(session){
   show('Live-режим','keyboard','<p class="note">'+sectionList(session.parts)+'</p><p>Чтобы сменить разделы, выключите Live-режим и включите его снова. Несохранённые изменения будут сброшены.</p>'+footer('Выключить и сбросить'))
   $('accept').onclick=()=>{close();leavePreview()}
   return
 }
 if(!device.info){
   await app.connect()
   if(modal.open&&$('firstFinish'))await new Promise(resolve=>modal.addEventListener('close',resolve,{once:true}))
   if(!device.info||modal.open)return
   if(pendingRecovery())return recover()
 }
 if(activeGame())return toast('Сначала завершите игру.')
 const base=app.saved(),info=device.info
 const fields=Object.entries(sectionNames).filter(([k])=>k!=='knobs'||hasKnob()&&info.fw>=63)
 show('Live-режим · '+model.name,'keyboard',
   '<p>После включения Studio сразу применит выбранные разделы ко всей клавиатуре. Затем изменения будут видны при каждом действии.</p>'+
   '<div class="note">'+fields.map(([k,label])=>'<label class="sectionCheck"><input data-section="'+k+'" type="checkbox" '+(['sense','light'].includes(k)?'checked':'')+'>'+label+'</label>').join('')+'</div>'+
   '<p>«Сбросить изменения» вернёт профиль Studio <b id="baseName"></b>. Настройки из памяти устройства не считываются. Сначала сделайте копию в Antler.</p>'+
   '<p class="smallnote">Прошивка может сохранить изменения сразу. Перед закрытием окна используйте «Сохранить» или «Сбросить изменения». При обрыве связи возврат доступен после повторного подключения. Автопереключение игр на время правок приостановлено.</p>'+
   '<p class="warn" id="wError"></p>'+footer('Включить Live-режим'))
 $('baseName').textContent=base.showname
 const checks=[...document.querySelectorAll('[data-section]')]
 const get=()=>Object.fromEntries(checks.map(c=>[c.dataset.section,c.checked]))
 function review(){
    try{
       if(device.info!==info)throw Error('Сведения об устройстве изменились. Подключитесь заново.')
       plan(base,info,get());plan(app.get(),info,get())
       $('wError').textContent='';$('accept').disabled=false
    }catch(e){$('wError').textContent=e.message;$('accept').disabled=true}
 }
 checks.forEach(c=>c.onchange=review);review()
 $('accept').onclick=()=>{
   review()
   if($('accept').disabled)return
   session={id:app.current(),base,parts:get(),last:null,sig:info.sig,fw:info.fw}
   close();flushPreview()
 }
}
export function initPreview(api){
 app=api
 const area=$('syncArea'),hint=$('syncHint')
 function positionHint(){
    if(hint.hidden)return
    const r=area.getBoundingClientRect()
    const left=Math.max(10,Math.min(innerWidth-hint.offsetWidth-10,(r.left+r.right-hint.offsetWidth)/2))
    hint.style.left=left+'px'
    hint.style.top=(r.top>=hint.offsetHeight+16?r.top-hint.offsetHeight-8:r.bottom+8)+'px'
 }
 const reveal=()=>{hint.hidden=false;positionHint()}
 const hide=()=>{hint.hidden=true}
 area.addEventListener('pointerenter',e=>{if(e.pointerType!=='touch')reveal()})
 area.addEventListener('pointerleave',hide)
 area.addEventListener('focusin',e=>{if(e.target.matches(':focus-visible'))reveal()})
 area.addEventListener('focusout',hide)
 area.addEventListener('click',hide)
 window.addEventListener('keydown',e=>{if(e.key==='Escape')hide()})
 window.addEventListener('resize',positionHint)
 window.addEventListener('scroll',positionHint,true)
 $('syncText').onclick=configure
 $('sync').onclick=()=>session?leavePreview():configure()
 document.addEventListener('studio-device',()=>{
   syncStatus()
   if(pendingRecovery()&&!modal.open)recover()
 })
 document.addEventListener('studio-disconnect',disconnected)
 window.addEventListener('beforeunload',event=>{
    if(savingHardware()||session&&(hasRecovery()||app.dirty())){
      event.preventDefault();event.returnValue=true
    }
 })
 syncStatus()
}
