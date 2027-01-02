import {storage as localStorage} from './storage.js'
import {initHelp,tip} from './help.js'
import {t,translatedLabel} from './language.js'
import {builtInProfiles} from './builtins.js'
import {lockProfiles,mergeProfile} from './profile-store.js'
import {initSettings,snapshot,beforeUpgrade} from './settings.js'
import {tuneTemplates,visibleGroups,initialSelection,useFinish,storedFinish} from './themes.js'
import {initSession,isMeasuring,endStats,loadRules} from './session.js'
import {icon,switchArt} from './art.js'
import {configure,factory,model,fullName} from './keyboard.js'
import {optionsFor,tones,readOptions,keyForStore,importedMappings} from './profile.js'
import {initEditor,refresh,resetEditor,chooseModel,askFinish} from './editor.js'
import {label,buildBoard} from './keyboard.js'
import {$,mm,copy,clamp,round,toast,show,modal,close,finishDialog,footer,message,safeSave} from './ui.js'
import {device,connect,autoConnect} from './usb.js'
import {initPreview,queuePreview,previewBase,previewing,pendingRecovery,savingHardware,saveToKeyboard,commitPreview,refreshPreviewBase,flushPreview,restore,leavePreview,syncStatus} from './live.js'
import {startWizard} from './wizard.js'

let storeKey,base,paint,builtIns,sharedMap=null,storing=false
const selectionKey=()=> 'studio.selected.'+model.id
const rememberSelection=selected=>safeSave(selectionKey(),selected)
function readCollection(){
 const value=JSON.parse(localStorage.getItem(storeKey)??'{}')
 if(!value||typeof value!=='object'||Array.isArray(value))throw Error('Invalid profile collection')
 return value
}
const fields=['action_point','downstroke','upstroke']
const keyRT=k=>k.upstroke>0||k.downstroke>0
const valid=(n,min)=>typeof n==='number'&&Number.isFinite(n)&&n>=min&&n<=2&&round(n)===n
function validate(p,template=base){
 if(!p||!(new RegExp('^'+model.prefix+'[0-9]+$')).test(p.storagename)||!Array.isArray(p.keys_array)||p.keys_array.length!==126||typeof p.showname!=='string')throw Error('Нужен JSON для выбранной модели. Для импорта профиля другой модели сначала выберите её вверху.')
 const out=copy(template)
 out.showname=p.showname.trim().slice(0,40)||'Импорт'
 out.keys_array.forEach((v,i)=>{
   const k=p.keys_array[i]
   if(!k||k.keyname!==v.keyname)throw Error('Раскладка файла не совпадает с выбранной моделью.')
   if(!valid(k.action_point,.2)||!valid(k.downstroke,0)||!valid(k.upstroke,0)||k.upstroke>1.8||round(k.action_point+k.downstroke)>2)
     throw Error('Для этой версии редактора нужны пороги 0,2–2,0 мм и шаг 0,1 мм. Проверьте сумму порога и хода вниз. Исходный профиль можно открыть в Antler.')
   fields.forEach(f=>v[f]=k[f])
 })
 out.studio=readOptions(p.studio)
 return out
}
let caseKnown=false,pickedCase=null,setupPending=false
let saved={},user=[],savedCase=0,id='b2',data,selected=new Set(),past=[],future=[],adjusting=false
function boot(n){
 if(data&&model.id!==+n&&editing())return false
 endStats(true)
 configure(n);tuneTemplates();loadRules()
 storeKey=keyForStore()
 safeSave('studio.model',model.id)
 saved={};id='b2'
 try{saved=readCollection()}catch{toast('Не удалось восстановить часть локальных профилей. Проверьте сохранённые копии.')}
 const preference=storedFinish(localStorage.getItem('finish.'+model.id),saved.caseIndex)
 caseKnown=preference!==null
 savedCase=preference??0
 useFinish(savedCase)
 factory.forEach(v=>v.profile.studio=optionsFor(+v.id[1]))
 base=factory.find(p=>p.id==='b0').profile
 loadProfiles(saved)
 const selectedId=localStorage.getItem(selectionKey())??saved.id
 if(entries().some(entry=>entry.id===selectedId))id=selectedId
 $('device').querySelector('strong').textContent='DrunkDeer '+model.name
 $('device').querySelector('.tag').textContent=model.layout
 $('device').title=fullName(model)+' · Выбрать модель'
 $('keyboard').setAttribute('aria-label','Клавиши '+fullName(model))
 const appWindow=new URLSearchParams(location.search).get('studio')==='app'||matchMedia('(display-mode: standalone)').matches
 document.title=(appWindow?'Keyboard Studio — ':'Keyboard Studio · ')+fullName(model)
 initBoard()
 resetEditor()
 choose(id,false)
}
function loadProfiles(collection){
 saved=collection
 user=[]
 const invalid=()=>toast('Не удалось восстановить часть локальных профилей. Проверьте сохранённые копии.')
 builtIns=builtInProfiles(factory,saved.builtIns,validate,invalid)
 sharedMap=null
 if(saved.sharedMap){
    try{sharedMap=readOptions({...optionsFor(),map:saved.sharedMap}).map}catch{invalid()}
 }
 try{
    for(const v of saved.user||[])if(/^u[0-9a-f-]+$/.test(v.id))user.push({id:v.id,profile:validate(v.profile),art:'folder'})
    if(!saved.drafts)return
    for(const entry of entries()){
       if(!saved.drafts[entry.id])continue
       const profile=validate(saved.drafts[entry.id])
       profile.showname=uniqueName(profile.showname.slice(0,27)+' · 3.1.0')
       user.push({id:'u'+crypto.randomUUID(),profile,art:'folder'})
    }
    migrateDrafts()
 }catch{invalid()}
}
const entries=()=>builtIns.entries().concat(user)
const entry=()=>entries().find(v=>v.id===id)
const builtIn=()=>id.startsWith('b')
const storageError=()=>toast('Браузер не смог сохранить изменения. Экспортируйте профиль в файл.',6500)
async function migrateDrafts(){
 const source=saved,converted={...saved,user},key=storeKey
 delete converted.drafts
 const ok=await lockProfiles(key,()=>{
    if(saved!==source||JSON.stringify(source)!==JSON.stringify(readCollection()))return
    return snapshot('migration')&&safeSave(key,JSON.stringify(converted))
 }).catch(storageError)
 if(ok&&saved===source)saved=converted
}

// A stale tab must never advance its baseline for profiles that it hasn't
// reloaded. In particular a later edit must still detect a concurrent delete.
async function persist(change,{reason,prepare,selected,background=false}={}){
 if(storing)return false
 const source=saved,chosen=id,key=storeKey
 const unchanged=()=>source===saved&&chosen===id&&key===storeKey
 let stored=false
 if(previewing()&&!background&&!Object.hasOwn(change,'sharedMap'))change.sharedMap=sharedMap
 storing=true
 document.body.inert=true
 try{
    const check=prepare&&(()=>{
       if(!unchanged())return false
       if(!mergeProfile(source,readCollection(),change)){conflict();return false}
       return prepare()
    })
    let local
    const ok=await lockProfiles(key,()=>{
       if(!unchanged())return false
       const current=readCollection()
       if(change.creating)change.profile.showname=uniqueName(change.profile.showname,current.user)
       const next=mergeProfile(source,current,change)
       local=background?mergeProfile(source,source,change):next
       if(!next||!local){conflict(!!prepare&&!!device.info);return false}
       if(reason)snapshot(reason)
       stored=safeSave(key,JSON.stringify(next))
       return stored
    },check)
    if(!ok||!unchanged())return false
    if(selected)rememberSelection(selected)
    loadProfiles(local)
    return true
 }catch{
    if(stored)toast(t('Профиль записан на ПК. Не удалось подтвердить синхронизацию вкладок. Проверь сохранённые данные.','Profile saved on this PC. Tab synchronization could not be confirmed. Check the saved data.'),6500)
    else storageError()
    return false
 }
 finally{storing=false;document.body.inert=false}
}
function effective(p){
 if(!sharedMap)return p
 return {...p,studio:{...p.studio,map:{...sharedMap,shared:true}}}
}
const effectiveEntries=()=>entries().map(v=>({...v,profile:effective(v.profile)}))
const original=()=>({...effective(entry().profile),caseIndex:savedCase})
const dirty=()=>!!data&&(previewBase()&&id!==previewBase()||JSON.stringify(data)!==JSON.stringify(original()))
const editing=()=>!!(storing||dirty()||previewing()||pendingRecovery()||savingHardware())
function changed(){
 useFinish(data.caseIndex)
 render();queuePreview()
}
function edit(fn,coalesce=false){
 const prev=copy(data)
 fn(data.keys_array)
 if(JSON.stringify(data)===JSON.stringify(prev))return
 if(!coalesce||!adjusting){past.push(prev);if(past.length>60)past.shift()}
 adjusting=coalesce
 future=[]
 changed()
}
function swap(src,dst){
 if(!src.length)return
 dst.push(data);data=src.pop();adjusting=false;changed()
}
function choose(next,remember=true){
 pickedCase=null
 id=next
 useFinish(savedCase)
 data=copy(original())
 selected=new Set(initialSelection(data.studio))
 past=[];future=[];adjusting=false
 if(remember)rememberSelection(previewBase()||id)
 document.body.classList.remove('drawer')
 renderNav();render();queuePreview()
}
// Only manual navigation can ask what to do with a draft. Restore and game
// switching use their own saved profile and must never confirm a draft.
function requestProfile(next,after){
 if(next===id){
    document.body.classList.remove('drawer')
    return after?.()
 }
 if(storing||savingHardware()||previewing()||pendingRecovery()){
    return toast(t('Перед сменой профиля заверши запись, Live-режим или возврат настроек.','Finish saving, live mode or recovery before switching profiles.'))
 }
 const open=()=>{
    // Saving can refresh the collection after another tab deleted the target.
    if(!entries().some(v=>v.id===next))return toast(t('В другой вкладке удалили этот профиль.','Another tab deleted this profile.'))
    choose(next)
    after?.()
 }
 if(!dirty())return open()
 show(t('Сохранить черновик?','Save draft?'),'edit',
   '<p>'+t('В профиле «','You have unsaved changes in “')+'<strong id="draftName" translate="no"></strong>'+t('» остались несохранённые изменения.','”.')+'</p>'+
   '<p class="note">'+t('Сохранение на ПК обновит профиль в этом браузере. Настройки на клавиатуре останутся прежними.','Saving on this PC updates the profile in this browser and leaves the keyboard unchanged.')+'</p>'+
   '<div class="modalfoot"><button class="btn secondary" data-close id="draftStay">'+t('Остаться','Stay')+'</button>'+
   '<button class="btn secondary" id="draftDiscard">'+t('Отбросить','Discard')+'</button>'+
   '<button class="btn primary" id="draftSave">'+t('Сохранить на ПК','Save on this PC')+'</button></div>')
 $('draftName').textContent=builtIn()?translatedLabel(data.showname):data.showname
 $('draftDiscard').onclick=()=>{close();open()}
 $('draftSave').onclick=()=>finishDialog(async()=>{
    if(await saveProfile())open()
 })
}
function renderNav(){
 $('templates').replaceChildren();$('custom').replaceChildren()
 for(const v of entries()){
   const custom=v.id[0]==='u',row=document.createElement('div')
   row.dataset.profile=v.id
   row.className='prof'+(v.id===id?' current':'')
   const b=document.createElement('button')
   b.innerHTML=icon(v.art)+'<span></span>'+(!custom&&id===v.id?icon('check'):'')
   b.setAttribute('aria-pressed',v.id===id)
   b.querySelector('span').textContent=v.profile.showname
   b.title=v.profile.showname
   if(!custom&&v.id===id)b.lastChild.classList.add('tick')
   if(builtIns.modified(v.id)){
     const dot=document.createElement('i')
     dot.className='modifiedProfile'
     dot.title=t('Сохранены свои настройки','Custom settings saved')
     b.querySelector('span').after(dot)
     b.title+=' · '+dot.title
     b.setAttribute('aria-label',b.title)
   }
   b.onclick=()=>requestProfile(v.id)
   row.append(b)
   const m=document.createElement('button')
   m.className='icon'
   m.innerHTML=icon('dots')
   m.setAttribute('aria-haspopup','dialog')
   if(custom){
     m.title='Изменить профиль'
     m.onclick=()=>requestProfile(v.id,()=>saveAs(true))
   }else{
     m.dataset.profileMenu=v.id
     m.title=t('Меню профиля «','Profile menu “')+translatedLabel(v.profile.showname)+t('»','”')
     m.onclick=()=>profileMenu(v)
   }
   m.setAttribute('aria-label',m.title)
   row.append(m)
   $(custom?'custom':'templates').append(row)
 }
 $('mobileProfile').textContent=data.showname
 $('mobileProfile').insertAdjacentHTML('beforeend',icon('chevron'))
}
function profileMenu(v){
 const active=v.id===id
 const source=active?data:effective(v.profile)
 const draft=active&&JSON.stringify(localProfile(data))!==JSON.stringify(localProfile(effective(v.profile)))
 const status=builtIns.modified(v.id)?t('Свои настройки','Customized'):t('Исходные настройки','Original settings')
 const action=(key,art,title)=>'<button class="ddLink" id="'+key+'">'+icon(art)+title+icon('right')+'</button>'
 show(translatedLabel(v.profile.showname),v.art,
    '<div id="profileMenu"><div class="profileStatus">'+t('Встроенный профиль','Built-in profile')+' · '+status+'</div>'+
    action('copyProfile','plus',t('Сохранить как копию','Save as a copy'))+
    action('exportProfile','export',t('Экспортировать','Export'))+
    (draft?'<p class="smallnote">'+t('В копию и файл JSON войдут текущие изменения.','Copies and JSON exports include your unsaved changes.')+'</p>':'')+
    action('resetProfile','undo',t('Восстановить исходные настройки','Restore original settings'))+
    '</div>')
 $('copyProfile').onclick=()=>saveAs(false,null,active?null:source)
 $('exportProfile').onclick=()=>{exportProfile(source);close()}
 $('resetProfile').disabled=!draft&&!builtIns.modified(v.id)
 $('resetProfile').onclick=()=>confirmReset(v)
}
function confirmReset(v){
 const key=v.id,store=builtIns,active=key===id
 const name=translatedLabel(v.profile.showname)
 const notice=active&&previewing()?t('В Live-режиме выбранные разделы также изменятся на клавиатуре.','Live mode will also update the enabled sections on your keyboard.'):''
 show(t('Восстановить профиль?','Restore profile?'),'undo',
   '<p>'+t('Профиль «','The profile “')+'<strong id="resetName"></strong>'+t('» вернётся к исходным настройкам Studio. Сохранённые правки и черновик этого профиля будут удалены.','” will return to its original Studio settings. This removes its saved changes and draft.')+'</p>'+
   '<p class="note">'+t('Сбросятся чувствительность, подсветка, группы, назначения и режимы. Другие профили, отдельные сцены и привязки игр сохранятся.','This resets sensitivity, lighting, groups, remaps and modes. Other profiles, saved scenes and game rules are kept.')+'</p>'+
   (sharedMap?'<p>'+t('Общие назначения останутся во всех профилях.','Shared bindings will stay in use across profiles.')+'</p>':'')+
   (notice?'<p class="warn">'+notice+'</p>':'')+footer(t('Восстановить','Restore')))
 $('resetName').textContent=name
 $('accept').onclick=()=>finishDialog(async()=>{
    if(store!==builtIns||active!==(key===id))return
    const defaults={...copy(effective(store.original(key))),caseIndex:savedCase}
    const previous=data
    // A live reset uses the same USB transaction as Save. If it fails,
    // the previously saved version and the open draft remain available.
    if(active){
       data=defaults
       useFinish(savedCase)
       render()
    }
    const revert=()=>{
       if(active&&data===defaults){data=previous;changed()}
    }
    const ok=await persist({id:key,profile:null},{reason:'reset',selected:active?key:null,
       prepare:active&&previewing()?()=>readyToSave():null,background:!active})
    if(!ok){revert();return}
    if(active){
       choose(key,false)
       commitPreview()
    }else{
       refreshPreviewBase(key,defaults)
       renderNav()
    }
    toast(t('Восстановлены исходные настройки профиля «','Restored original settings for “')+name+t('»','”'))
 })
}
function conflict(sent=false){
 const reload=!previewing()&&!pendingRecovery()&&!savingHardware()
 const action=(key,art,title)=>'<button class="ddLink" id="'+key+'">'+icon(art)+'<span>'+title+'</span>'+icon('right')+'</button>'
 show(t('Конфликт профилей','Profile conflict'),'layers',
    '<p>'+t('В другой вкладке изменились профили или общие настройки. Черновик остался здесь.','Profiles or shared settings changed in another tab. Your draft is still open here.')+'</p>'+
    (sent?'<p class="warn">'+t('Проверь клавиатуру. Настройки могли уже примениться.','Check your keyboard. Settings may already have been applied.')+'</p>':'')+
    action('conflictCopy','plus',t('Сохранить черновик как копию на ПК','Save draft as a copy on this PC'))+
    (reload?action('conflictReload','undo',t('Отбросить черновик и загрузить с ПК','Discard draft and reload from this PC')):'')+
    action('conflictExport','export',t('Экспортировать','Export'))+
    '<div class="modalfoot"><button class="btn secondary" data-close>'+t('Остаться','Stay')+'</button></div>')
 $('conflictExport').onclick=()=>exportProfile(data)
 $('conflictCopy').onclick=()=>finishDialog(async()=>{
    const profile=localProfile(data)
    profile.showname=profile.showname.slice(0,30)+t(' · копия',' · copy')
    const key='u'+crypto.randomUUID()
    const background=previewing()||pendingRecovery()
    if(!await persist({id:key,profile,creating:true},{background,selected:background?null:key}))return
    if(background)renderNav()
    else choose(key,false)
    toast(t('Копия добавлена в «Мои профили»','Copy added to My profiles'))
 })
 if(reload)$('conflictReload').onclick=()=>{
    if(previewing()||pendingRecovery()||savingHardware())return
    try{
       const current=readCollection()
       const finish=storedFinish(localStorage.getItem('finish.'+model.id),current.caseIndex)
       savedCase=finish??0
       caseKnown=finish!==null
       useFinish(savedCase)
       loadProfiles(current)
       close()
       choose(entry()?id:'b2')
    }catch{storageError()}
 }
}
function uniqueName(n,others=[]){
 const names=entries().concat(others).map(o=>o.profile.showname.toLowerCase())
 let name=n.slice(0,40)
 for(let i=2;names.includes(name.toLowerCase());i++)name=n.slice(0,35)+' '+i
 return name
}
function localProfile(profile){
 const p=copy(profile)
 delete p.caseIndex
 delete p.studio.map.shared
 return p
}
async function readyToSave(write=false){
 const revision=JSON.stringify(data),chosen=id
 if(!await (write?saveToKeyboard():flushPreview())||chosen!==id||revision!==JSON.stringify(data))return false
 return true
}
function savedSuccessfully(saveColor=pickedCase===data.caseIndex||savedCase!==data.caseIndex,written=false){
 savedCase=data.caseIndex
 data=copy(original())
 if(saveColor&&safeSave('finish.'+model.id,savedCase))caseKnown=true
 pickedCase=null
 commitPreview()
 renderNav();render()
 toast(written?'Профиль сохранён и применён на клавиатуре':device.info?'Изменения сохранены в профиле':'Профиль сохранён на компьютере')
}
async function add(profile,imported,background=false){
 const v={id:'u'+crypto.randomUUID(),profile:localProfile(profile),creating:true}
 if(background||imported&&editing()){
    if(!await persist(v,{background:true,reason:imported?'import':null}))return
    renderNav()
    toast(t('Копия добавлена в «Мои профили»','Copy added to My profiles'))
    return
 }
 const next=imported?savedCase:data.caseIndex
 const saveColor=pickedCase===next||next!==savedCase
 if(!await persist({...v,caseIndex:next},{selected:v.id,reason:imported?'import':null}))return
 savedCase=next
 choose(v.id,false)
 if(!imported)savedSuccessfully(saveColor)
 else toast('Профиль сохранён в этом браузере')
}
function saveAs(manage=false,imported=null,background=null){
 if(!manage&&!imported&&!background&&(sharedMap||data.studio.map.shared)&&JSON.stringify(data.studio.map)!==JSON.stringify(original().studio.map)){
   return toast(t('Сначала сохрани или отмени изменение общих назначений.','Save or discard the change to shared bindings first.'))
 }
 const source=imported||background||data
 const sharedNote=sharedMap&&!manage?'<p class="smallnote">'+t('Сейчас действуют общие назначения. Чтобы увидеть собственные назначения профиля, выключи «Во всех профилях».','Shared bindings are active. Turn off “All profiles” to see the profile’s own bindings.')+'</p>':''
 show(manage?'Изменить профиль':imported?'Импорт профиля':'Новый профиль',manage?'edit':'folder',
 '<p>'+(manage?'Измените имя или создайте копию с текущими настройками.':imported?'Импортируются параметры профиля для выбранной модели. Перед записью проверьте все вкладки.':background?t('В копию войдут сохранённые настройки профиля. Открытый черновик останется на месте.','The copy uses the saved settings. Your open draft will stay in place.'):'В профиль войдут настройки всех клавиш из текущего черновика.')+'</p><label>Название<input id="name" type="text" maxlength="40"></label><p class="warn" id="err"></p>'+
 sharedNote+(manage?'<div class="modalfoot"><button class="icon" title="Удалить профиль" aria-label="Удалить профиль" id="delete">'+icon('trash')+'</button><button class="btn secondary" id="clone">Создать копию</button><button class="btn primary" id="accept">Переименовать</button></div>':footer(imported?'Импортировать':'Создать')))
 const input=$('name')
 const title=background||builtIn()?translatedLabel(source.showname):source.showname
 input.value=manage?source.showname:uniqueName(imported?source.showname:title+t(' · копия',' · copy'))
 input.focus();input.select()
 if(manage){
   $('clone').onclick=()=>saveAs()
   $('delete').onclick=()=>{
      if(previewing())return toast('Перед удалением выключите Live-режим.')
      show('Удалить профиль?','trash','<p>Профиль и его черновик исчезнут из этого браузера.</p>'+footer('Удалить'))
      $('accept').onclick=()=>finishDialog(async()=>{
         if(await persist({id,profile:null},{reason:'delete',selected:'b2'}))choose('b2',false)
      })
   }
 }
 input.onkeydown=e=>{if(e.key==='Enter')$('accept').click()}
 $('accept').onclick=async()=>{
    const n=input.value.trim()
    if(!n||entries().some(v=>(!manage||v.id!==id)&&v.profile.showname.toLowerCase()===n.toLowerCase())){$('err').textContent='Выберите свободное название.';return}
    if(!manage&&!imported&&!background&&!await readyToSave())return
    close()
    if(manage){
      if(!await persist({id,profile:{...entry().profile,showname:n}},{background:true}))return
      data.showname=n
      for(const h of past.concat(future))h.showname=n
      changed();renderNav()
    }else{
      const p=copy(source);p.showname=n;await add(p,!!imported,!!background)
    }
 }
}
async function saveProfile(writeToKeyboard=false){
 const profile=localProfile(data)
 const nextMap=data.studio.map.shared?profile.studio.map:null
 if(nextMap)profile.studio.map=copy(entry().profile.studio.map)
 const change={id,profile:builtIn()?builtIns.override(id,profile):profile,caseIndex:data.caseIndex,sharedMap:nextMap}
 if(!await persist(change,{selected:id,reason:'save',prepare:writeToKeyboard?()=>readyToSave(true):null}))return false
 savedSuccessfully(undefined,writeToKeyboard)
 return true
}
$('save').onclick=()=>saveProfile(!!device.info)
$('new').onclick=$('create').onclick=()=>saveAs()
$('import').onclick=()=>$('file').click()
$('file').onchange=async e=>{
 const file=e.target.files[0];e.target.value=''
 if(!file)return
 try{
    if(file.size>500000)throw Error('Размер файла превышает 500 КБ.')
    const p=JSON.parse((await file.text()).replace(/^\uFEFF/,''))
    if(p.keyCodeDefault){
       if(!new RegExp('^'+model.prefix.replace(/Profile$/,'KeyProfile')+'[0-9]+$','i').test(String(p.storageName)))throw Error('Проверьте модель профиля назначений.')
       const merged=copy(data)
       merged.studio.map=importedMappings(p).map
       merged.showname=typeof p.showName==='string'&&p.showName.trim()?p.showName.trim().slice(0,40):'Назначения'
       saveAs(false,merged)
    }else saveAs(false,validate(p))
 }catch(err){message('Не удалось открыть файл',err instanceof SyntaxError?'Проверьте синтаксис JSON.':err.message)}
}
$('export').onclick=()=>exportProfile(data)
function exportProfile(source){
 const link=document.createElement('a'),profile=localProfile(source)
 profile.studio.light=tones(profile.studio.light,source.caseIndex??savedCase)
 link.href=URL.createObjectURL(new Blob([JSON.stringify(profile,null,2)],{type:'application/json'}))
 link.download=fullName(model).replace(' · ','-')+'-'+profile.showname.replace(/[^\p{L}\p{N}_. -]/gu,'_')+'.json'
 link.click();setTimeout(()=>URL.revokeObjectURL(link.href),4000)
}
document.querySelectorAll('[data-i]').forEach(n=>n.innerHTML=icon(n.dataset.i))
function theme(){
 const dark=document.documentElement.classList.contains('dark')
 $('theme').innerHTML=icon(dark?'sun':'moon')
 $('theme').title=dark?'Кремовая тема':'Тёмная тема'
 $('theme').setAttribute('aria-label',$('theme').title)
}
theme()
$('theme').onclick=()=>{document.documentElement.classList.toggle('dark');theme();document.dispatchEvent(new Event('studio-theme'));safeSave('dd.theme',document.documentElement.classList.contains('dark')?'dark':'light')}
$('menu').onclick=$('mobileProfile').onclick=()=>document.body.classList.add('drawer')
$('shade').onclick=()=>document.body.classList.remove('drawer')
function initBoard(){
delete $('groups').dataset.role
paint=buildBoard((key,e)=>{
 if(e.ctrlKey||e.metaKey||e.shiftKey||e.pointerType==='touch'){
    if(selected.has(key))selected.delete(key);else selected.add(key)
 }else if(selected.size===1&&selected.has(key))selected.clear()
 else selected=new Set([key])
 render()
})
}
function quickGroups(){
 const {light,hiddenGroups,groupEdits}=data.studio,root=$('groups')
 const sig=JSON.stringify([model.id,light.role,hiddenGroups,groupEdits])
 if(root.dataset.role===sig)return
 root.dataset.role=sig
 root.replaceChildren()
 for(const {quick:name,keys:arr,id,renamed} of visibleGroups(data.studio)){
   if(!name)continue
   const b=document.createElement('button');b.textContent=name;b.keys=arr
   b.dataset.group=id
   if(renamed)b.translate=false
   b.title=arr.length<=10?name+' · '+arr.map(label).join(' · '):name
   b.onclick=()=>{selected=new Set(arr);render()}
   root.append(b)
 }
 root.hidden=!root.children.length
}
$('numbers').onclick=()=>{$('numbers').setAttribute('aria-pressed',$('keyboard').classList.toggle('values'))}
$('deselect').onclick=()=>{selected.clear();render()}
$('undo').onclick=()=>swap(past,future)
$('redo').onclick=()=>swap(future,past)
window.addEventListener('keydown',e=>{
 if(modal.open||e.target.matches?.('input[type=text],input[type=search]'))return
 if(e.key==='Escape')document.body.classList.remove('drawer')
 if((e.ctrlKey||e.metaKey)&&['KeyZ','KeyY'].includes(e.code)){
    e.preventDefault();$(e.code==='KeyZ'&&!e.shiftKey?'undo':'redo').click()
 }
})
initHelp()
$('switchArt').innerHTML=switchArt()
function applyField(f,value,combine){
 edit(keys=>{
   for(const i of selected){
      const k=keys[i]
      k[f]=value
      if(f==='action_point'&&keyRT(k)&&round(value+k.downstroke)>2){
         k.downstroke=round(2-value)
         if(!k.downstroke)k.upstroke=0
      }
   }
 },combine)
}
const boxes=['act','down','up']
const labels=['Точка срабатывания','Нажатие','Отпускание']
for(const [j,key] of boxes.entries()){
 const s='<div class="track"><input type="range" id="'+key+'Range" step="0.1" aria-label="'+labels[j]+'"></div>'
 const v='<div class="value"><button aria-label="Уменьшить — '+labels[j]+'">'+icon('minus')+'</button><output></output><button aria-label="Увеличить — '+labels[j]+'">'+icon('plus')+'</button></div>'
 $(key).innerHTML=j?'<div class="control"><span class="tipLabel"><label for="'+key+'Range">'+icon(key)+labels[j]+'</label>'+tip(key)+'</span>'+s+v+'</div>':v+s+'<div class="ticks"><span>0,2 мм</span><span>2,0 мм</span></div>'
 const slider=$(key+'Range')
 slider.oninput=()=>applyField(fields[j],Number(slider.value),true)
 slider.onchange=slider.onpointerup=slider.onblur=()=>adjusting=false
 $(key).querySelectorAll('.value button').forEach((btn,idx)=>btn.onclick=()=>applyField(fields[j],clamp(round(+slider.value+(idx?.1:-.1)),+slider.min,+slider.max),false))
}
$('rapid').onclick=()=>{
 const enable=$('rapid').getAttribute('aria-checked')!=='true'
 edit(keys=>{for(const i of selected){
   const k=keys[i]
   if(enable&&k.action_point===2)k.action_point=1.9
   k.downstroke=enable?Math.min(k.downstroke||.3,round(2-k.action_point)):0
   k.upstroke=enable?k.upstroke||.3:0
 }})
}
function render(){
 paint(selected,data)
 const arr=[...selected],keys=arr.map(i=>data.keys_array[i]),count=keys.length
 quickGroups()
 for(const btn of $('groups').children){
    const group=btn.keys
    btn.setAttribute('aria-pressed',group.length===count&&group.every(i=>selected.has(i)))
 }
 $('selection').innerHTML='<b>'+(count?'Выбрано '+count:'Выберите клавиши')+'</b>'
 for(const i of arr.slice(0,5)){const k=document.createElement('kbd');k.textContent=label(i);$('selection').append(k)}
 if(count>5)$('selection').insertAdjacentHTML('beforeend','<kbd>+'+(count-5)+'</kbd>')
 $('deselect').hidden=!count
 $('undo').disabled=!past.length;$('redo').disabled=!future.length
 const rt=count>0&&keys.every(keyRT),mixed=!rt&&keys.some(keyRT)
 $('rapid').disabled=!count
 $('rapid').classList.toggle('mixed',mixed)
 $('rapid').setAttribute('aria-checked',String(rt))
 $('rapid').title=mixed?'Разные настройки. Включить для всей группы':rt?'Отключить на выбранных клавишах':'Включить на выбранных клавишах'
 document.querySelector('.rtbody').classList.toggle('off',!rt)
 document.querySelector('.apbody').classList.toggle('off',!count)
 boxes.forEach((key,j)=>{
   const slider=$(key+'Range'),disabled=!count||j>0&&!rt
   const values=keys.map(k=>k[fields[j]]),same=values.every(v=>v===values[0])
   const val=count?values[0]:0
   slider.min=j?.1:.2
   slider.max=j===0?2:j===1&&rt?round(2-Math.max(...keys.map(k=>k.action_point))):1.8
   slider.value=val||slider.min;slider.disabled=disabled
   slider.style.setProperty('--pct',(Number(slider.value)-slider.min)/Math.max(.1,slider.max-slider.min)*100+'%')
   slider.setAttribute('aria-valuetext',!same?'Разные значения':mm(val)+' мм')
   const out=$(key).querySelector('output')
   const range=!same&&count&&j===0
   out.classList.toggle('range',!!range)
   out.innerHTML=(range?mm(Math.min(...values))+'–'+mm(Math.max(...values)):same&&count?mm(val):'—')+' <small>мм</small>'
   out.title=range?'Диапазон выделенных клавиш. Ползунок задаст всем одинаковое значение.':''
   $(key).querySelectorAll('.value button').forEach((btn,i)=>btn.disabled=disabled||same&&(i?val>=+slider.max:val<=+slider.min))
 })
 $('mark').setAttribute('transform','translate(0 '+(36+27*Number($('actRange').value))+')')
 const modified=dirty()
 $('state').innerHTML=icon(modified?'edit':builtIn()?'layers':'ok')+'<span></span>'
 const name=document.createElement('span')
 name.translate=false
 name.textContent=builtIn()?translatedLabel(data.showname):data.showname
 $('state').querySelector('span').append(name,(modified?' · Черновик':builtIns.modified(id)?t(' · Свои настройки',' · Customized'):builtIn()?' · Встроенный':' · Сохранён'))
 if(modified){
   const b=document.createElement('button');b.className='restore';b.textContent=t('Сбросить изменения','Discard changes');b.title=t('Вернуть последние сохранённые настройки','Restore last saved settings')
   b.onclick=restore
   $('state').append(b)
 }
 refresh(data,selected)
 syncStatus()
}
async function connection(){
 if(device.info&&previewing()&&!await leavePreview())return
 if(device.info)endStats()
 return connect(boot)
}
// The first choice is a device preference. Do not commit unrelated edits,
// create a profile copy or send USB reports when the user chooses a case.
function rememberFinish(i){
 if(!device.info||model.id!==device.info.model||!safeSave('finish.'+model.id,i))return false
 caseKnown=true;pickedCase=null
 savedCase=data.caseIndex=i
 for(const step of [...past,...future])step.caseIndex=i
 useFinish(i);render()
 return true
}
function offerFinish(){
 if(!setupPending||!device.info||modal.open||pendingRecovery()||savingHardware())return
 if(device.info.iso&&Number(localStorage.getItem('current_iso'))!==model.id)return
 setupPending=false
 if(!caseKnown)askFinish(rememberFinish)
}
const context={dirty,editing,offerFinish,connect:connection,validate,saved:()=>copy(original()),reset:n=>choose(n,false),setFinish:i=>{pickedCase=i;edit(()=>{data.caseIndex=i})},entries:effectiveEntries,privateMap:()=>copy(entry().profile.studio.map),current:()=>id,choose,requestProfile,history:()=>past,replace:p=>edit(()=>{data=copy(p)}),get:()=>data,selection:()=>[...selected],change:(fn,drag=false)=>edit(()=>fn(data.studio),drag),end:()=>adjusting=false,pick:ids=>{selected=new Set(ids);render()},boot,render}
initEditor(context);initSession(context);initPreview(context)
// Let ISO layout selection and recovery take priority over the first color prompt.
document.addEventListener('studio-device',()=>{setupPending=true;offerFinish()})
modal.addEventListener('close',offerFinish)
document.addEventListener('studio-disconnect',()=>{
 setupPending=false
 if(modal.open&&$('firstFinish'))close()
})
beforeUpgrade()
boot(model.id)
initSettings(context)
export async function activate(device){
 if(device)await connect(boot,device)
 if(localStorage.getItem("studio.reconnect")!=="off")autoConnect(boot,!!device)
}
const home=document.querySelector('header .brand')
home.onclick=async()=>{
 if(device.info){await connection();if(device.info)return}
 if(dirty()&&!confirm(t('Выйти без сохранения изменений?','Leave without saving changes?')))return
 const url=new URL(location.href)
 url.searchParams.delete('editor')
 url.searchParams.set('home','1')
 location.assign(url)
}
$('smart').onclick=()=>isMeasuring()?toast('Завершите замер на вкладке «Диагностика».'):startWizard(device,data,selected,(ids,values)=>{
 selected=new Set(ids)
 edit(keys=>ids.forEach((i,j)=>{
    const k=keys[i]
    k.action_point=values[j]
    k.downstroke=Math.min(k.downstroke,round(2-k.action_point))
 }))
 render()
})
$('connect').onclick=connection
$('device').onclick=()=>chooseModel()
$('help').onclick=()=>show('Как пользоваться студией','help',
 '<p><strong>1. Выберите профиль.</strong> Модель можно выбрать вверху. При подключении по USB раскладка меняется по ответу устройства. Для A75 ISO уточните страну. Студия открывает локальный профиль. Текущие пороги из памяти клавиатуры не считываются.</p>'+
 '<p><strong>2. Настройте клавиши.</strong> Щёлкните клавишу, выберите группу или удерживайте Ctrl, Shift или ⌘ для добавления и удаления отдельных клавиш. На сенсорном экране касание меняет выделение одной клавиши. «Значения» покажут пороги на схеме. Диапазон или прочерк означает разные значения в группе. Ползунок меняет параметр сразу на всех выделенных клавишах.</p>'+
 '<p><strong>3. Пройдите тест.</strong> Для проверки привычного усилия выберите до 16 клавиш и откройте «Умную настройку». Без USB доступна оценка по времени удержания и ошибкам.</p>'+
 '<p><strong>4. Сохраните результат.</strong> «Сохранить» обновляет профиль и отправляет настройки на подключённую клавиатуру. Если клавиатура отключена, профиль останется на компьютере. «Сбросить изменения» отменяет несохранённые правки. В меню «⋯» встроенного профиля можно создать копию, экспортировать JSON или восстановить исходные настройки.</p>'+
 '<p><strong>5. Подключите клавиатуру.</strong> Используйте Chrome или Edge на компьютере с клавиатурой. Сохраните прежние настройки в Antler. Чтобы видеть изменения сразу, включите «Live-режим» и выберите разделы для предпросмотра. Перед закрытием нажмите «Сохранить» или «Сбросить изменения».</p>'+
 '<p class="note">Независимый локальный редактор. Команды проверены на имитации USB. Ссылка на сайт Antler есть в настройках.</p>'+
 '<div class="modalfoot"><button class="btn dark" data-close>Понятно</button></div>')
