import {lang} from './language.js'
import {icon} from './art.js'
import {$,toast,safeSave} from './ui.js'
import {storage} from './storage.js'

const hidNames=['—','…','…','…',...'ABCDEFGHIJKLMNOPQRSTUVWXYZ',...'1234567890',
 'Enter','Esc','Backspace','Tab','Space','-','=','[',']','\\','#',';',"'","\u0060",',','.','/','Caps',
 ...Array.from({length:12},(_,i)=>'F'+(i+1)),'PrtSc','ScrLk','Pause','Ins','Home','PgUp','Del','End','PgDn',
 '→','←','↓','↑','Num','Num /','Num *','Num -','Num +','Num Enter',...'1234567890.'.split('').map(v=>'Num '+v),'ISO','Menu']
;['Ctrl','Shift','Alt','Win','R Ctrl','R Shift','R Alt','R Win'].forEach((value,i)=>hidNames[i+224]=value)
const allowed=k=>Number.isInteger(k)&&(k>=4&&k<=101||k>=224&&k<=231)
const describe=k=>typeof k==='number'?(hidNames[k]??'0x'+k.toString(16).toUpperCase()):k
const valid=c=>typeof c==='string'&&/^#[a-f\d]{6}$/i.test(c)
const fallback=['#ff7138','#ffca28','#59dd8b','#09c6da','#397aff','#9540fa','#ff277a','#ffffff','#000000']
const button=(id,label,symbol='',style='secondary')=>'<button id="'+id+'" class="btn '+style+'">'+(symbol?icon(symbol):'')+label+'</button>'
const options=(id,label)=>'<label>'+label+'<select id="'+id+'"></select></label>'
const slider=(id,label)=>'<label>'+label+' <output id="'+id+'Value"></output><input type="range" min="0" max="100" step="1" id="'+id+'"></label>'
const noChange=()=>{}
export function openPanel(root,board,{tr,disconnect,request,test}){
 let disposed=false,busy=false,dirty=false,layer=0,picked=0,staged=null,map=null
 const hasLight=!!board.effects?.length&&typeof board.applyLighting==='function'
 const hasMap=!!board.layers&&typeof board.readMap==='function'
 const profileKey='devices.'+board.id+'.scenes'
 const sceneName=tr('Название сцены','Scene name','场景名称')
 let scenes=[]
 try{scenes=JSON.parse(storage.getItem(profileKey)||'[]').filter(s=>typeof s.name==='string'&&s.name.trim()&&s.data&&board.effects.some(e=>e.id===s.data.effect)).slice(0,40)}catch{}
 const defaults={effect:board.effects?.[0]?.id,brightness:80,speed:50,color:'#ff692d',colors:{},slot:1,multicolor:false}
 let light={...defaults,...board.initialLight},tool='brush',ink='#00bcec',tab=hasLight?'light':hasMap?'map':'summary'
 let undo=[],drag=null
 const effect=()=>board.effects.find(e=>e.id===light.effect)
 const editing=()=>busy||dirty||!!staged
 const discard=()=>!busy&&(!editing()||confirm(tr('Отменить несохранённые изменения?','Discard unsaved changes?','放弃未保存的更改？')))
 const ask=()=>confirm(tr('Записать изменения в память клавиатуры? Это заменит текущую настройку.','Write to the keyboard? This replaces the current setting.','写入键盘并替换当前设置？'))
 const saved=()=>toast(tr('Сохранено на клавиатуре','Saved to keyboard','已保存到键盘'))
 async function run(task){
   if(busy||disposed)return
   busy=true
   root.inert=true
   $('ksProgress').hidden=false
   try{await task()}catch{
     if(!disposed)toast(tr('Клавиатура не подтвердила операцию. Проверь настройки и подключи её заново.','Operation unconfirmed. Verify settings and reconnect.','操作未确认。请检查设置并重新连接。'),6000)
   }finally{
     busy=false
     if(!disposed){root.inert=false;$('ksProgress').hidden=true}
   }
 }
 root.innerHTML='<div class="ksHeading"><div><div class="ksOnline">USB · '+tr('Подключена','Connected','已连接')+'</div><h1 id="ksName"></h1></div>'+button('ksDisconnect',tr('Отключить','Disconnect','断开'),'plug')+'</div>'+
 '<div class="ksTabs">'+(hasLight?button('ksLight',tr('Подсветка','Lighting','灯光'),'spark'):'')+
 (hasMap?button('ksMap',tr('Назначения','Key mapping','按键映射'),'layers'):'')+
 button('ksTest',tr('Тест клавиш','Key test','按键测试'),'keyboard')+'</div>'+
 '<div class="ksWorkspace"><div class="ksBoardWrap"><div class="ksOverflow"><div id="ksBoard"></div></div><div id="ksTools"></div></div><div id="ksInspector"></div></div>'+
 '<div class="ksLower"><span id="ksProgress" role="status" hidden>'+tr('Идёт обмен с клавиатурой…','Communicating with keyboard…','正在与键盘通信…')+'</span><button class="ksLink" id="ksReportLink">'+tr('Сообщить о модели','Report this model','反馈型号')+'</button></div>'
 $('ksName').textContent=board.brand+' '+board.model
 $('ksDisconnect').onclick=()=>{if(discard())disconnect()}
 $('ksReportLink').onclick=request
 if(board.officialUrl){
   const link=document.createElement('a')
   link.target='_blank';link.href=board.officialUrl;link.rel='noopener noreferrer'
   link.className='ksLink'
   link.textContent=tr('Другие функции в Web Lab','More in Web Lab','更多 Web Lab 功能')
   link.onclick=e=>{
     e.preventDefault()
     if(!discard())return
     const tab=window.open('about:blank','_blank')
     if(tab)tab.opener=null
     disconnect().then(()=>{if(tab)tab.location=link.href;else location.assign(link.href)})
   }
   $('ksReportLink').before(link)
 }
 $('ksTest').onclick=test
 const keys=[],labels=[],inspector=$('ksInspector'),tools=$('ksTools')
 const widest=Math.max(...board.rows.map(row=>row.reduce((s,[,width=1])=>s+width,0)))
 $('ksBoard').style.setProperty('--units',widest)
 for(const line of board.rows){
   const el=document.createElement('div')
   for(const [name,width=1] of line){
     const key=document.createElement(name===null?'i':'button')
     key.style.setProperty('--size',width)
     if(name!==null){
       const i=keys.length
       key.dataset.ksKey=String(i)
       labels.push(board.keys?describe(board.keys[i]):name)
       key.textContent=labels[i]
       key.onclick=event=>{
         if(tab==='map'&&map){picked=i;staged=null;renderMap()}
         else if(!event.detail&&tab==='light'&&effect().perKey){remember();stroke(i)}
       }
       keys.push(key)
     }
     el.append(key)
   }
   $('ksBoard').append(el)
 }
 function focusTab(next){
   tab=next
   for(const [name,id] of [['light','ksLight'],['map','ksMap']])$(id)?.setAttribute('aria-pressed',String(tab===name))
 }
 function draw(){
   const painting=tab==='light'&&effect()?.perKey
   $('ksBoard').classList.toggle('ksPaint',!!painting)
   keys.forEach((key,i)=>{
     const color=painting?(light.colors[i]??light.color):tab==='light'&&effect()?.color&&!light.multicolor?light.color:null
     key.style.setProperty('--glint',valid(color)?color:'transparent')
     key.classList.toggle('ksPicked',tab==='map'&&!!map&&picked===i)
     key.disabled=!(painting||tab==='map'&&map)
     key.textContent=tab==='map'&&map?describe(map[i]):labels[i]
     key.title=String(labels[i])+((valid(color))?' · '+color:'')
   })
 }
 function remember(){
   undo.push({...light.colors})
   if(undo.length>48)undo.shift()
 }
 function change(){dirty=true;$('ksWrite').disabled=false;draw()}
 function stroke(i){
   if(!keys[i])return
   if(tool==='dropper'){
     ink=light.colors[i]??light.color
     tool='brush';paintTools();return
   }
   if(tool==='eraser')delete light.colors[i]
   else light.colors[i]=ink
   change()
   $('ksUndo').disabled=!undo.length
 }
 const boardEl=$('ksBoard')
 boardEl.onpointerdown=e=>{
   const hit=e.target.closest('[data-ks-key]')
   if(!hit||!e.isPrimary||e.button!==0||tab!=='light'||!effect().perKey)return
   e.preventDefault()
   if(tool!=='dropper'){
     remember()
     drag=e.pointerId
     boardEl.setPointerCapture(drag)
   }
   stroke(+hit.dataset.ksKey)
 }
 boardEl.onpointermove=e=>{
   if(e.pointerId!==drag)return
   const target=document.elementFromPoint(e.clientX,e.clientY)?.closest('[data-ks-key]')
   if(target)stroke(+target.dataset.ksKey)
 }
 boardEl.onlostpointercapture=()=>{drag=null}
 function paintTools(){
   tools.innerHTML=button('ksBrush',tr('Кисть','Brush','画笔'),'brush')+button('ksErase',tr('Ластик','Eraser','橡皮擦'),'eraser')+
    button('ksDrop',tr('Пипетка','Pick','吸管'),'dropper')+'<input type="color" id="ksInk" aria-label="RGB">'+
    '<div class="ksPalette"></div>'+button('ksUndo',tr('Отменить','Undo','撤销'),'undo')
   const brush=value=>{ink=value;tool='brush';$('ksInk').value=ink;state()}
   $('ksInk').value=ink
   $('ksInk').oninput=e=>brush(e.target.value)
   function state(){
     for(const [id,name] of [['ksBrush','brush'],['ksErase','eraser'],['ksDrop','dropper']]){
       $(id).setAttribute('aria-pressed',String(tool===name))
       $(id).onclick=()=>{tool=name;state()}
     }
   }
   state()
   for(const value of fallback){
     const swatch=document.createElement('button')
     swatch.style.background=value;swatch.title=value;swatch.setAttribute('aria-label',value)
     swatch.onclick=()=>brush(value)
     tools.querySelector('.ksPalette').append(swatch)
   }
   $('ksUndo').disabled=!undo.length
   $('ksUndo').onclick=()=>{if(undo.length){light.colors=undo.pop();change();$('ksUndo').disabled=!undo.length}}
 }
 function keyboard(e){
   if((e.ctrlKey||e.metaKey)&&e.code==='KeyZ'&&$('ksUndo')&&!e.target.matches('input,textarea')){
     e.preventDefault();$('ksUndo').click()
   }
 }
 window.addEventListener('keydown',keyboard)
 function loadLighting(slot){
   if(!discard())return
   run(async()=>{
     const result=await board.readLighting(slot)
     if(disposed)return
     if(!board.effects.some(e=>e.id===result.effect))throw Error()
     light={...defaults,colors:{},...result}
     dirty=false;undo=[];renderLight()
   })
 }
 function renderLight(){
   focusTab('light')
   const spec=effect()
   if(spec.palette&&!spec.palette.includes(light.color))light.color=spec.palette[0]
   if(!spec.multicolor)light.multicolor=false
   tools.replaceChildren()
   if(spec.perKey)paintTools()
   else if(!spec.color||light.multicolor)tools.textContent=tr('Эффект будет виден на клавиатуре после сохранения.','Save to see this effect on your keyboard.','保存后可在键盘上看到效果。')
   else tools.textContent=tr('На схеме виден основной цвет. Сам эффект запускается на клавиатуре после сохранения.','The layout shows the base color. Save to see the effect on the keyboard.','布局显示主色。保存后可在键盘上看到效果。')
   inspector.innerHTML='<div class="ksInspectTitle"><h2>'+tr('Подсветка','Lighting','灯光')+'</h2>'+
    (board.readLighting?button('ksRead',tr('Считать','Read','读取'),'refresh'):'')+'</div>'+
    (light.profile?'<small>'+tr('Профиль клавиатуры','Keyboard profile','键盘配置')+' '+Number(light.profile)+'</small>':'')+
    options('ksEffect',tr('Эффект','Effect','效果'))+
    (spec.perKey&&board.slots?options('ksSlot',tr('Слот рисунка','Pattern slot','图案槽位'))+button('ksReadSlot',tr('Загрузить из слота','Read slot','读取槽位')):'')+
    (spec.multicolor?'<label><input id="ksMulti" type="checkbox"> '+tr('Многоцветный','Multicolor','多色')+'</label>':'')+
    (spec.color&&!light.multicolor?'<label class="ksColor">'+(spec.perKey?tr('Фон','Background','背景'):tr('Цвет','Color','颜色'))+'<output id="ksHex"></output><input type="color" id="ksBase"></label>':'')+
    (spec.brightness?slider('ksLevel',tr('Яркость','Brightness','亮度')):'')+
    (spec.speed?slider('ksSpeed',tr('Скорость','Speed','速度')):'')+
    button('ksWrite',tr('Сохранить на клавиатуре','Save to keyboard','保存到键盘'),'save','primary')+
    '<div class="ksScenes">'+options('ksScene',tr('Мои сцены','My scenes','我的场景'))+'<div>'+button('ksStore',tr('Сохранить сцену','Save scene','保存场景'),'plus')+button('ksRemove',tr('Удалить','Delete','删除'))+'</div></div>'
   if($('ksRead'))$('ksRead').onclick=()=>loadLighting()
   if(!board.readLighting){
     const hint=document.createElement('small')
     hint.textContent=tr('Клавиатура не сообщает текущие цвета. При сохранении эта сцена заменит подсветку на устройстве.','Current colors are unavailable. Saving replaces the lighting on this device.','无法读取当前颜色。保存将替换键盘灯光。')
     $('ksWrite').before(hint)
   }
   const modes=$('ksEffect')
   for(const s of board.effects)modes.add(new Option(s.name[lang]??s.name,s.id))
   modes.value=spec.id
   modes.onchange=()=>{light.effect=modes.value;dirty=true;renderLight()}
   if($('ksSlot')){
     for(let i=1;i<=board.slots;i++)$('ksSlot').add(new Option(String(i),String(i)))
     $('ksSlot').value=light.slot
     $('ksSlot').onchange=e=>{light.slot=+e.target.value;change()}
     $('ksReadSlot').onclick=()=>loadLighting(light.slot)
   }
   if($('ksMulti')){
     $('ksMulti').checked=!!light.multicolor
     $('ksMulti').onchange=e=>{light.multicolor=e.target.checked;dirty=true;renderLight()}
   }
   if($('ksBase')){
     $('ksBase').value=light.color
     $('ksHex').textContent=light.color.toUpperCase()
     $('ksBase').oninput=e=>{light.color=e.target.value;$('ksHex').textContent=light.color.toUpperCase();change()}
     if(spec.palette){
       const palette=document.createElement('div')
       palette.className='ksPalette'
       for(const color of spec.palette){
         const b=document.createElement('button')
         b.title=color;b.style.background=color;b.setAttribute('aria-label',color)
         b.onclick=()=>{light.color=color;dirty=true;renderLight()}
         palette.append(b)
       }
       $('ksBase').replaceWith(palette)
     }
   }
   for(const [id,prop] of [['ksLevel','brightness'],['ksSpeed','speed']]){
     if(!$(id))continue
     const limits=board.ranges?.[prop]
     if(limits){
       $(id).min=limits.min;$(id).step=limits.step
       light[prop]=Math.max(limits.min,Math.round(light[prop]/limits.step)*limits.step)
     }
     $(id).value=light[prop]
     $(id+'Value').textContent=light[prop]+' %'
     $(id).oninput=e=>{light[prop]=+e.target.value;$(id+'Value').textContent=light[prop]+' %';change()}
   }
   $('ksWrite').disabled=!!board.readLighting&&!dirty
   $('ksWrite').onclick=()=>{
     if(!ask())return
     run(async()=>{
       await board.applyLighting(structuredClone(light))
       if(disposed)return
       dirty=false;$('ksWrite').disabled=true
       if(board.readLighting)saved()
       else toast(tr('Настройки отправлены. Проверь подсветку на клавиатуре.','Settings sent. Check the keyboard lighting.','设置已发送，请检查键盘灯光。'))
     })
   }
   const select=$('ksScene')
   select.add(new Option(tr('Выбрать сцену','Choose scene','选择场景'),''))
   scenes.forEach((scene,i)=>select.add(new Option(scene.name,String(i))))
   $('ksRemove').disabled=true
   select.onchange=()=>{
     if(!select.value||!discard()){select.value='';return}
     const next=+select.value
     light={...defaults,...structuredClone(scenes[next].data),profile:light.profile}
     undo=[];dirty=true;renderLight();$('ksScene').value=next;$('ksRemove').disabled=false
   }
   $('ksStore').onclick=()=>{
     const name=prompt(sceneName,select.value?scenes[+select.value].name:'')?.trim().slice(0,48)
     if(!name)return
     if(scenes.some(s=>s.name===name)&&!confirm(tr('Заменить сцену?','Replace scene?','替换场景？')))return
     const {profile,...data}=structuredClone(light)
     const next=[{name,data},...scenes.filter(s=>s.name!==name)]
     if(next.length>40)return toast(tr('Сначала удали одну из 40 сцен.','Remove a scene first. Limit 40.','请先删除一个场景，最多 40 个。'))
     if(safeSave(profileKey,JSON.stringify(next))){scenes=next;renderLight();$('ksScene').value=0;$('ksRemove').disabled=false;toast(tr('Сцена сохранена на компьютере','Scene saved locally','场景已保存在本地'))}
   }
   $('ksRemove').onclick=()=>{
     if(select.value&&confirm(tr('Удалить сцену?','Delete scene?','删除场景？'))){
       const next=scenes.filter((_,i)=>i!==+select.value)
       if(safeSave(profileKey,JSON.stringify(next))){scenes=next;renderLight()}
     }
   }
   draw()
 }
 function renderMap(){
   focusTab('map')
   tools.textContent=tr('Выбери клавишу на схеме. Служебные команды защищены от перезаписи.','Pick a key. Special commands are protected.','选择一个按键。特殊命令受保护。')
   inspector.innerHTML='<h2>'+tr('Назначения','Key mapping','按键映射')+'</h2>'+
     options('ksLayer',tr('Слой','Layer','层'))+button('ksReadMap',tr('Считать назначения','Read keys','读取映射'),'refresh')+
     (map?'<h2 id="ksSelected"></h2>':'')
   for(let i=0;i<board.layers;i++)$('ksLayer').add(new Option(String(i+1),String(i)))
   $('ksLayer').value=layer
   $('ksLayer').onchange=e=>{layer=+e.target.value;map=null;staged=null;renderMap()}
   $('ksReadMap').onclick=()=>run(async()=>{
     const next=await board.readMap(layer)
     if(next.length!==keys.length)throw Error()
     if(!disposed){map=next;staged=null;renderMap()}
   })
   if(map){
     const previous=map[picked]
     $('ksSelected').textContent=labels[picked]+' → '+describe(previous)
     if(board.assign&&allowed(previous)){
       inspector.insertAdjacentHTML('beforeend',options('ksNewKey',tr('Назначить','Assign','改为'))+button('ksAssign',tr('Сохранить на клавиатуре','Save to keyboard','保存到键盘'),'save','primary'))
       hidNames.forEach((name,code)=>{if(allowed(code))$('ksNewKey').add(new Option(name,String(code)))})
       $('ksNewKey').value=previous
       $('ksAssign').disabled=true
       $('ksNewKey').onchange=e=>{
         staged=+e.target.value===previous?null:+e.target.value
         $('ksAssign').disabled=!staged
       }
       $('ksAssign').onclick=()=>{
         if(!staged||!ask())return
         run(async()=>{
           await board.assign(layer,picked,previous,staged)
           if(disposed)return
           map[picked]=staged;staged=null;renderMap();saved()
         })
       }
     }
   }
   draw()
 }
 if(hasLight)$('ksLight').onclick=()=>{if(tab!=='light'){staged=null;renderLight()}}
 if(hasMap)$('ksMap').onclick=()=>{if(tab!=='map')renderMap()}
 if(!hasLight&&board.readLighting){
   const info=document.createElement('p')
   info.className='ksNote'
   info.textContent=tr('Не удалось прочитать подсветку. Закрой другие программы настройки и подключи клавиатуру заново.','Lighting could not be read. Close other keyboard utilities and reconnect.','无法读取灯光设置。关闭其他配置程序并重新连接。')
   root.append(info)
 }
 if(hasLight)renderLight()
 else if(hasMap){map=board.keys?.slice()||null;renderMap()}
 else draw()
 return {editing,dispose(){disposed=true;root.inert=false;window.removeEventListener('keydown',keyboard);boardEl.onpointermove=noChange}}
}
