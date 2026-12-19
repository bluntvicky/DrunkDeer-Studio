import {storage as localStorage} from './storage.js'
import {tip,fieldLabel,dismissTip} from './help.js'
import {stylesPanel,paintTools,wireStyles} from './lighting.js'
import {initPainting,paintBar,painting,resetPainting} from './painting.js'
import {t,translatedLabel} from './language.js'
import {finish,finishes,visibleGroups,builtInGroups,setGroupEdit,resetBuiltInGroups} from './themes.js'
import {statsPanel,depthPanel} from './session.js'
import {$,show,close,footer,message,toast,modal,safeSave,clamp} from './ui.js'
import {icon} from './art.js'
import {device} from './usb.js'
import {catalog,actions} from './catalog.js'
import {model,fullName,physical,coords,label,eventCode,letters,buildBoard} from './keyboard.js'
import {palette,tones,customColor,command,groupsNames,knobLabels,protectedKey,titleFor,effect,modes,customAllowed,hasKnob} from './profile.js'
let app,tab='sense',layer=0,knob=0,category=1,query='',preview=true,frameId,delayId,lastTick=0,dragging=null,buttons=[]
const keys=()=>[...$('keyboard').querySelectorAll('.key')]
const get=()=>app.get().studio
const edit=(section,fn,drag=false)=>app.change(o=>{fn(o[section]);if(section!=='map')o[section].enabled=true},drag)
const on=(id,fn)=>{if($(id))$(id).onclick=fn}
const switcher=(id,active,text)=>'<button role="switch" class="toggle" aria-checked="'+!!active+'" id="'+id+'" aria-label="'+text+'"></button>'
function heading(section,text,art){
 if(section==='map'){
   const name=t('Во всех профилях','All profiles')
   return '<div class="title">'+icon(art)+'<h2>'+text+'</h2><div class="spacer"></div><span class="include tipLabel">'+name+tip('shared')+'</span>'+switcher('shareMap',get().map.shared===true,name)+'</div>'
 }
 return '<div class="title">'+icon(art)+'<h2>'+text+'</h2><div class="spacer"></div><span class="include tipLabel">Для игр'+tip('include')+'</span>'+switcher('include',get()[section].enabled,'Учитывать при автопереключении в играх')+'</div>'
}
function options(items,current){
 return items.map(([i,s])=>'<option value="'+i+'" '+(String(i)===String(current)?'selected':'')+'>'+s+'</option>').join('')
}
function slider(id,title,val){
 return '<div class="lightRange">'+fieldLabel(id,title,({stripB:'brightness',stripS:'speed'})[id]||id)+'<input type="range" min="0" max="9" value="'+val+'" id="'+id+'" style="--pct:'+val/9*100+'%"><output>'+val+'</output></div>'
}
function drag(id,fn){
 const input=$(id)
 if(!input)return
 input.oninput=()=>{
    dragging=input
    input.style.setProperty('--pct',input.value/input.max*100+'%')
    input.nextSibling.textContent=input.value+(id==='saturation'?'%':'')
    fn(+input.value,true)
 }
 input.onchange=input.onblur=()=>{
    if(dragging!==input)return
    dragging=null;app.end()
    setTimeout(()=>{if(!dragging&&document.activeElement?.type!=='range')app.render()},0)
 }
}
export function chooseModel(){
 const connected=device.info
 const models=connected?catalog.filter(m=>m.id===connected.model||connected.iso&&m.sig==='11.4.2'):catalog
 const groups=[['A75',models.filter(m=>m.name.startsWith('A'))],['G75',models.filter(m=>m.name==='G75')],['G65',models.filter(m=>m.name.startsWith('G65'))],['G60 и X60',models.filter(m=>m.name==='G60'||m.id===603)]]
 const note=connected?(connected.iso?'Клавиатура определяется как A75 ISO. Выберите надписи на клавишах.':'Модель определена по USB. Для просмотра другой клавиатуры отключите текущую кнопкой в шапке.'):'Выберите модель для просмотра. При подключении по USB Studio откроет профили распознанной клавиатуры.'
 show('Клавиатуры','keyboard','<p>'+note+'</p>'+groups.filter(a=>a[1].length).map(([name,list])=>'<div class="family">'+name+'</div><div class="devices">'+list.map(m=>'<button data-model="'+m.id+'" aria-pressed="'+(m.id===model.id)+'">'+icon('keyboard')+'<span>'+m.name+'<small>'+m.layout+' · '+m.rows.flat().length+' клав.</small></span></button>').join('')+'</div>').join(''))
 document.querySelectorAll('[data-model]').forEach(b=>b.onclick=()=>{
    const n=+b.dataset.model
    close()
    if(app.editing()&&!(connected?.iso&&n===model.id))return toast('Сохраните или сбросьте изменения и выключите Live-режим.')
    if(connected)connected.model=n
    if(n>=751&&n<=753)safeSave('current_iso',n)
    if(n===model.id)app.render()
    else app.boot(n)
 })
}
function switchTab(name){
 if(tab==='light'&&name!=='light')pulses=[]
 tab=name;dragging=null;app.end();app.render()
}
export function initEditor(api){
 app=api
 initPainting(app)
 window.addEventListener('focus',()=>{
   if(tab==='light'&&!document.hidden&&delayId!=null){
      cancelPreview();lastTick=0;updatePreview(performance.now())
   }
 })
 document.addEventListener('visibilitychange',()=>{
   cancelPreview()
   if(document.hidden){pulses=[];return}
   if(tab==='light'){lastTick=0;updatePreview(performance.now())}
 })
 document.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>switchTab(b.dataset.tab))
 document.addEventListener('studio-device',e=>{
    app.render()
    if(e.detail.iso&&!modal.open&&Number(localStorage.getItem('current_iso'))!==model.id)chooseModel()
 })
}
export function resetEditor(){
 resetPainting()
 layer=0;knob=0;category=1;query='';dragging=null;pulses=[]
 buttons=keys()
}
export function refresh(data,selection){
 const l=tones(data.studio.light)
 const light=tab==='light',mapping=tab==='map',sense=tab==='sense'
 document.body.dataset.view=tab
 document.querySelectorAll('[data-tab]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.tab===tab))
 depthPanel(sense)
 $('smart').hidden=!sense
 $('numbers').hidden=!sense
 document.querySelector('.panels').hidden=!sense
 $('editor').hidden=sense
 $('aux').hidden=sense||tab==='extra'
 $('keyboard').classList.toggle('values',sense&&$('numbers').getAttribute('aria-pressed')==='true')
 $('keyboard').classList.toggle('glow',light)
 $('keyboard').classList.toggle('mapping',mapping&&layer!==3)
 cancelPreview()
 if(light){lastTick=0;updatePreview(performance.now())}
 if(mapping&&layer!==3){
   for(const b of buttons){
     const id=+b.dataset.id,action=data.studio.map.layers[layer][id],text=titleFor(id,layer,data.studio.map)
     b.classList.toggle('changed',!!action)
     const shortcut={'6:0':'Vol +','6:1':'Vol −','6:2':'⏮','6:3':'⏭','6:4':'Mute','6:5':'▶‖','6:6':'■'}
     b.querySelector('small').textContent=shortcut[action]||(action||layer&&model.layers[layer][id][0]?text:'')
     b.title=label(id)+' → '+text
   }
 }
 if(dragging||painting())return
 paintBar(light&&l.mode===21&&customAllowed()?l:null)
 dismissTip()
 $('userGroups').innerHTML='<button id="groupPickerBtn">'+icon('layers')+'<span>Группы</span></button>'
 on('groupPickerBtn',groupPicker)
 $('keyboard').style.setProperty('--case',finish()[1])
 $('keyboard').classList.toggle('personal',true)

 $('tool').innerHTML='';$('editor').innerHTML=''
 if(light)lights(l)
 if(mapping)mappingPanel(data.studio.map)
 if(tab==='extra')advanced(data.studio.plus)
 if(tab==='stats')statsPanel(buttons)
 if(!sense&&tab!=='stats')on('include',()=>app.change(o=>{
    const f=o[tab==='extra'?'plus':tab]
    f.enabled=!f.enabled
    if(tab==='map'&&hasKnob())f.knobEnabled=f.enabled&&f.knobs.some(Boolean)
 }))
}
function cancelPreview(){
 cancelAnimationFrame(frameId)
 clearTimeout(delayId)
 delayId=null
}
let pulses=[]
const reactive=n=>[8,10,13].includes(n)
function updatePreview(now){
 if(tab!=='light'||document.hidden)return
 const raw=get().light,mode=effect(raw.mode),press=reactive(raw.mode)
 const l=raw.mode===21?tones(raw):raw
 const duration=l.mode===10?750:1550-l.speed*105
 pulses=pulses.filter(p=>preview&&p.mode===l.mode&&now-p.time<duration)
 // A single-colour rainbow has a constant hue and brightness.
 const fixed=l.mode===3&&mode.color&&l.color
 const animate=preview&&!fixed&&l.brightness>0&&(press?pulses.length>0:mode.speed&&l.speed>0)
 if(!animate||now-lastTick>=48||!lastTick){
    lastTick=now
    const t=animate?now/1000*(.13+l.speed*.065):.27
    const a=palette[l.color-1]||'#ff6940'
    const phase=t*Math.PI*2
    for(const [idx,k] of buttons.entries()){
      const id=+k.dataset.id,[x,y]=coords[id]
      let val=1,base=l.color&&mode.color?a:null
      const dist=(l.mode===12||l.mode===16)?Math.hypot(x-.5,(y-.5)*.51):0
      let hue=(x*.82+y*.18-t)*360
      switch(l.mode){
       case 1: val=0;break
       case 2: val=.13+.87*Math.pow((1+Math.cos(2*Math.atan2(y-.5,x-.5)+phase))/2,4);break
       case 3:break
       case 4: val=.12+.88*Math.pow(.5+.5*Math.cos(x*7-phase),4);break
       case 5: val=.12+.88*(.5+.5*Math.sin(phase));hue=360*t;break
       case 6: val=.12+.88*Math.pow(.5+.5*Math.cos(Math.abs(x-.5)*16+phase),3);break
       case 7: hue=t*360;break
       case 8: case 10: case 13:{
          val=0
          for(const p of pulses){
            const age=Math.max(0,(now-p.time)/duration)
            const [sx,sy]=coords[p.id]
            const radius=l.mode===8?Math.hypot(x-sx,(y-sy)*.47):Math.abs(x-sx)
            const glow=l.mode===10?(id===p.id?1-age:0):l.mode===13&&sy!==y?0:
              Math.max(0,1-Math.abs(radius-age*1.14)/.145)*(1-age**2)
            if(glow>val){val=glow;hue=(p.id*39+radius*280)%360}
          }
          break
       }
       case 11: val=.15+.85*Math.max(0,Math.sin(Math.abs(idx-physical.length/2)*.36+phase));break
       case 12: hue=(dist-t)*360;val=.2+.8*Math.abs(Math.sin(y*4+x*12-phase));break
       case 14: hue=180+60*Math.sin(x*5+phase);val=.2+.8*Math.max(0,Math.cos(y*4+x*5-phase));break
       case 15: val=.1+.9*Math.max(Math.cos(x*12-phase),Math.cos(y*8-phase),0);break
       case 16: val=.18+.82*(.5+.5*Math.cos(phase*2+dist*5))**3;break
       case 17: hue=(y-x+t)*360;break
       case 18: val=.1+.9*Math.max(0,Math.sin(idx*.15-phase*2))**3;break
       case 19: val=.12+.88*Math.max(0,Math.sin(y*5-phase*2+Math.floor(x*16)*9))**6;break
       case 21: base=customColor(l,id);break
       case 22: val=.07+.93*(.5+.5*Math.sin(phase+id*57))**8;break
       case 23: hue=(y*.8-t)*360;break
       case 24: hue=(Math.abs(x-.5)*2-t)*360;break
       case 25: val=.2+.8*Math.abs(Math.cos(idx*12+phase*.85));break
       case 26: hue=340+40*Math.sin(x*5+phase);val=.2+.8*Math.abs(Math.sin(phase+idx*.55));break
      }
      const color=base||'hsl('+hue+' 100% 58%)',power=Math.round(100*val*l.brightness/9)+'%'
      if(k.style.getPropertyValue('--led')!==color)k.style.setProperty('--led',color)
      if(k.style.getPropertyValue('--power')!==power)k.style.setProperty('--power',power)
    }
 }
 if(!animate)return
 // Don't run a callback on every screen refresh on the second monitor.
 if(!press&&!document.hasFocus()){
   delayId=setTimeout(()=>{delayId=null;frameId=requestAnimationFrame(updatePreview)},145)
 }else frameId=requestAnimationFrame(updatePreview)
}
function pulse(id){
 if(tab!=='light'||!preview||!coords[id]||!reactive(get().light.mode))return
 pulses.push({id,mode:get().light.mode,time:performance.now()})
 if(pulses.length>12)pulses.shift()
 cancelPreview();lastTick=0;updatePreview(performance.now())
}
$('keyboard').addEventListener('pointerdown',e=>{const b=e.target.closest('.key');if(b)pulse(+b.dataset.id)})
const extraCodes={0:'Escape',14:'Delete',21:'Backquote',32:'Minus',33:'Equal',34:'Backspace',36:'Home',
 53:'BracketLeft',54:'BracketRight',55:'Backslash',57:'PageUp',63:'CapsLock',74:'Quote',76:'Enter',78:'PageDown',
 85:'IntlBackslash',93:'Comma',94:'Period',95:'Slash',97:'ShiftRight',98:'ArrowUp',99:'End',106:'MetaLeft',115:'AltRight',
 117:'ContextMenu',119:'ArrowLeft',120:'ArrowDown',121:'ArrowRight'}
window.addEventListener('keydown',e=>{
 if(tab!=='light'||modal.open||e.repeat||e.target.matches?.('input,select,textarea,.tipBtn,#settingHelp *')||!reactive(get().light.mode))return
 pulse(physical.find(i=>(eventCode(i)||extraCodes[i]||(i>=2&&i<=13?'F'+(i-1):null))===e.code))
})
function lights(l){
 const mode=effect(l.mode),custom=l.mode===21
 const hint={8:'Волна расходится от нажатой клавиши.',13:'Луч проходит по ряду нажатой клавиши.',10:'Подсвечивается нажатая клавиша.'}[l.mode]
 $('aux').innerHTML=icon('sun')+'Корпус · '+finish()[0]
 on('aux',appearance)
 $('tool').innerHTML=mode.speed?'<button id="pause">'+icon('eye')+(preview?'Пауза':'Продолжить')+'</button>':'<span>'+icon('sun')+(custom?'Карта RGB':'Предпросмотр')+'</span>'
 on('pause',()=>{preview=!preview;app.render()})
 $('editor').innerHTML='<div class="twocol lightLayout"><section class="panel card lightPanel">'+heading('light','Подсветка','sun')+
 '<label class="formline"><span>Эффект</span><select id="effect">'+options(modes().map(e=>[e.num,e.name+([8,13].includes(e.num)?' · при нажатии':'')]),l.mode)+'</select></label>'+
 (hint?'<p class="reaction">'+hint+' Нажмите клавишу на схеме.</p>':'')+
 (l.mode!==1?slider('brightness','Яркость',l.brightness):'')+
 (mode.speed?slider('speed','Скорость',l.speed):'')+
 (mode.color&&!custom?'<div class="swatches">'+(mode.multi?'<button data-color="0" title="Спектр" class="rainbow" aria-pressed="'+(l.color===0)+'"></button>':'')+palette.map((c,j)=>'<button title="'+c+'" style="--paint:'+c+'" aria-pressed="'+(l.color===j+1)+'" data-color="'+(j+1)+'"></button>').join('')+'</div><p class="hint">Встроенный эффект использует цвета прошивки.</p>':'')+
 (custom?paintTools(l,app.selection().length):customAllowed()?'<button id="startPainting" class="btn secondary">'+icon('brush')+t('Раскрасить клавиши','Paint keys')+'</button>':'')+
 (model.id===603?'<button class="textLink" id="strip">Световая полоса X60 '+icon('external')+'</button>':'')+'</section>'+
 (customAllowed()?stylesPanel(l,custom):'<section class="panel card colorsPanel"><h2>Эффекты G65 Lite</h2><p class="hint">Для этой модели доступны штатные эффекты. Поклавишная карта RGB в драйвере отсутствует.</p></section>')+'</div>'
 $('effect').onchange=e=>edit('light',v=>{v.mode=+e.target.value;if(effect(v.mode).color&&!effect(v.mode).multi&&!v.color)v.color=1;if(v.mode===21)v.color=0})
 for(const k of ['brightness','speed','saturation'])drag(k,(val,combine)=>edit('light',v=>v[k]=val,combine))
 document.querySelectorAll('[data-color]').forEach(b=>b.onclick=()=>edit('light',v=>v.color=+b.dataset.color))
 if(customAllowed())wireStyles(app,l,edit,appearance)
 on('startPainting',()=>{
    edit('light',v=>{v.mode=21;v.color=0})
    $('paintBar').querySelector('[data-tool=brush]').click()
    $('paintBar').scrollIntoView({block:'nearest'})
 })
 on('strip',()=>{
    const t=l.strip||{mode:0,brightness:9,speed:5,color:0}
    show('Световая полоса X60','sun','<label>Эффект<select id="stripMode">'+options(['Отключена','Бегущие огни','Неон','Статика','Дыхание'].map((a,i)=>[i,a]),t.mode)+'</select></label>'+
    '<label>Цвет<select id="stripColor">'+options(['Красный','Зелёный','Синий','Жёлтый','Фиолетовый','Голубой','Белый'].map((a,i)=>[i,a]),t.color)+'</select></label>'+
    slider('stripB','Яркость',t.brightness)+slider('stripS','Скорость',t.speed)+footer('Привязать к профилю'))
    for(const id of ['stripB','stripS'])$(id).oninput=e=>{e.target.nextSibling.textContent=e.target.value;e.target.style.setProperty('--pct',e.target.value/9*100+'%')}
    on('accept',()=>{edit('light',v=>v.strip={mode:+$('stripMode').value,color:+$('stripColor').value,brightness:+$('stripB').value,speed:+$('stripS').value});close()})
 })
}

// The top row starts at different physical indices on different layouts.
// Only suggest keys printed with media icons on the A75 family.
function mediaBindings(){
 if(!model.name.startsWith('A75'))return []
 return [2,5,3,4,1,0].map((index,n)=>({
    id:physical.find(i=>label(i)==='F'+(n+7)),code:'6:'+index
 })).filter(x=>Number.isInteger(x.id))
}
function mediaDialog(bindings){
 const fn=get().map.layers[1]
 const available=bindings.filter(b=>!fn[b.id])
 const keep=t('Оставить как есть','Keep current')
 show(t('Мультимедиа с Fn','Fn media shortcuts'),'keyboard',
   '<p>'+t('Studio заполнит свободные сочетания в профиле. У клавиатуры могут быть свои назначения, которые Studio не видит.','Studio will fill unused shortcuts in the profile. The keyboard may have other bindings Studio cannot see.')+'</p>'+
   bindings.map(({id,code})=>'<div class="ddPair"><span>Fn + '+label(id)+'</span><b>'+(fn[id]?keep+' · ':'')+translatedLabel(command(fn[id]||code)[0])+'</b></div>').join('')+
   '<p class="smallnote">'+t('В Live-режиме с включёнными назначениями изменения сразу попадут на клавиатуру. Отменить можно через Ctrl + Z.','Live mode sends these changes immediately if bindings are included. Undo with Ctrl + Z.')+'</p>'+
   footer(t('Заполнить свободные','Fill unused shortcuts')))
 $('accept').disabled=!available.length
 on('accept',()=>{
    close();layer=1;category=6;query=''
    edit('map',v=>{for(const {id,code} of available)v.layers[1][id]=code})
    app.pick(bindings.map(b=>b.id))
 })
}
function mappingPanel(m){
 const dial=layer===3,items=app.selection().filter(i=>!protectedKey(i,layer))
 const names=['Основной','Fn','Fn2']
 if(hasKnob()&&(!device.info||device.info.fw>=63))names.push('Регулятор')
 if(layer>=names.length){layer=0;return mappingPanel(m)}
 $('aux').innerHTML=icon('undo')+'Сброс слоя'
 on('aux',()=>edit('map',v=>{if(dial){v.knobs.fill(null);v.knobEnabled=true}else v.layers[layer]={}}))
 $('tool').innerHTML='<select aria-label="Слой" id="layer">'+options(names.map((s,i)=>[i,s]),layer)+'</select>'
 $('layer').onchange=e=>{layer=+e.target.value;app.render()}
 const bindings=mediaBindings()
 const list=[]
 for(const [j,bindings] of m.layers.entries())for(const [i,code] of Object.entries(bindings))
    list.push([j,+i,(j?names[j]+' + ':'')+label(+i),command(code)[0]])
 if(names.length===4)m.knobs.forEach((code,i)=>{if(code)list.push([3,i,knobLabels[i],command(code)[0]])})
 const listTitle=m.shared?t('Общие назначения','Shared bindings'):t('Назначения профиля','Profile bindings')
 const automatic=t('При автосмене профиля','Apply on auto-switch')
 $('editor').innerHTML='<section class="panel card keyMap">'+heading('map','Назначения','keyboard')+
 '<div class="mapOptions"><span class="tipLabel">'+switcher('include',m.enabled,automatic)+automatic+tip('autoMap')+'</span>'+
 (bindings.length?'<button class="mini" id="mediaFn">'+icon('keyboard')+t('Настроить Fn','Set up Fn')+'</button>':'')+'</div>'+
 (list.length||m.shared?'<details id="bindingList" class="sharedHint"><summary>'+listTitle+' · '+list.length+'</summary></details>':'')+
 '<div class="mapBar">'+(dial?'<select id="knob" aria-label="Регулятор">'+options(knobLabels.map((s,i)=>[i,s]),knob)+'</select>':'')+
 '<select id="category" aria-label="Категория действий">'+options(groupsNames.map((s,i)=>[i,s]),category)+'</select><input id="searchCmd" type="search" placeholder="Поиск действия"><button class="mini" id="restoreKey">Вернуть исходное</button></div><div id="targetKeys" class="hint"></div><div id="cmdList"></div></section>'
 if($('bindingList')){
    if(m.shared){
       const hint=document.createElement('p')
       hint.textContent=t('После сохранения назначения станут общими для этой раскладки. Чтобы вернуть личные, выключи «Во всех профилях».','Save to share these bindings on this layout. Turn off “All profiles” to restore individual bindings.')
       $('bindingList').append(hint)
    }
    for(const [j,i,key,action] of list){
       const b=document.createElement('button')
       b.textContent=translatedLabel(key)+' → '+translatedLabel(action)
       b.onclick=()=>{
          layer=j
          if(j===3){knob=i;app.render()}
          else app.pick([i])
       }
       $('bindingList').append(b)
    }
 }
 on('mediaFn',()=>mediaDialog(bindings))
 on('shareMap',()=>app.change(o=>{
    const saved=app.saved().studio.map
    if(saved.shared)o.map=o.map.shared?app.privateMap():saved
    else if(o.map.shared)delete o.map.shared
    else o.map.shared=true
 }))
 const assign=value=>edit('map',v=>{
    if(dial){v.knobs[knob]=value;v.knobEnabled=true}
    else for(const i of items){if(value)v.layers[layer][i]=value;else delete v.layers[layer][i]}
 })
 if(dial)$('knob').onchange=e=>{knob=+e.target.value;app.render()}
 $('targetKeys').textContent=dial?knobLabels[knob]+' → '+(command(m.knobs[knob])?.[0]||'Штатное действие'):items.length?items.slice(0,6).map(i=>label(i)+' → '+titleFor(i,layer,m)).join('  ·  ')+(items.length>6?' …':''):'Выберите клавишу. Обязательные Fn на X60 защищены.'
 on('restoreKey',()=>assign(null))
 const update=()=>{
   $('cmdList').replaceChildren()
   for(const [g,list] of actions.entries())for(const [j,c] of list.entries()){
     if(query?!c[0].toLowerCase().includes(query.toLowerCase()):category!==g)continue
     const b=document.createElement('button')
     b.textContent=c[0];b.dataset.cmd=g+':'+j
     b.disabled=!dial&&!items.length
     b.setAttribute('aria-pressed',dial?m.knobs[knob]===b.dataset.cmd:items.length>0&&items.every(i=>m.layers[layer][i]===b.dataset.cmd))
     b.onclick=()=>assign(b.dataset.cmd)
     $('cmdList').append(b)
   }
   if(!$('cmdList').children.length)$('cmdList').textContent='Совпадений нет'
 }
 $('searchCmd').value=query
 $('searchCmd').oninput=e=>{query=e.target.value;update()}
 $('category').onchange=e=>{category=+e.target.value;query='';$('searchCmd').value='';update()}
 update()
}
function advanced(p){
 const modern=model.modern
 const available=!device.info||device.info.fw>=model.rtp
 const pairing=available&&p.kind!=='off',rdt=p.kind==='rdt'
 const match=modern&&(!device.info||model.id===603||device.info.fw>=37)
 const modeOpts=[['off','Выключен'],['lw','Last Win · SOCD'],['rdt','Двойное действие · RDT']]
 const matchOpts=[[255,'Вручную'],[0,'Стандартный'],[1,'Соревновательный'],[2,'Хардкор']]
 const row=(label,control,description='')=>'<div class="modeSetting"><div class="formline">'+label+control+'</div>'+
    (description?'<p>'+description+'</p>':'')+'</div>'
 const toggleRow=(id,text,active,description)=>row('<span class="tipLabel">'+text+tip(id)+'</span>',switcher(id,active,text),description)
 const selectRow=(id,text,key,items,val,description)=>row(fieldLabel(id,text,key),'<select id="'+id+'">'+options(items,val)+'</select>',description)
 const summary=!pairing?t('Объединяет две клавиши в пару.','Links two keys as a pair.'):
   rdt?t('Два действия на одной клавише.','Two actions on one key.'):t('Приоритет последней нажатой клавиши.','The last key pressed takes priority.')
 const turboLight=customAllowed()?t('Для подсветки доступна только статическая карта RGB.','Only a static RGB map is available for lighting.'):t('Перед записью выключите подсветку.','Turn off lighting before writing.')
 const warning=p.turbo?t('Turbo отключает монитор хода и сбор данных датчиков. ','Turbo disables travel monitoring and sensor collection. ')+turboLight:
    pairing?t('Некоторые игры, включая CS2, ограничивают автоматизацию ввода. Проверьте правила игры.','Some games, including CS2, restrict input automation. Check the game rules.'):''
 $('editor').innerHTML='<div class="modeLayout'+(pairing?' paired':'')+'"><section class="card panel modePanel">'+heading('plus','Режимы','zap')+
    '<div class="modeControls">'+
    toggleRow('turbo',t('Турборежим','Turbo mode'),p.turbo,t('Ограничивает подсветку и отключает RT Plus.','Limits lighting and disables RT Plus.'))+
    (available?selectRow('kind','RT Plus','plus',modeOpts,p.kind,summary):'<p class="hint">RT Plus недоступен с этой прошивкой.</p>')+
    (match?selectRow('match','RT Match','match',matchOpts,p.match,t('Настройки Rapid Trigger из прошивки.','Rapid Trigger presets from the firmware.')):'')+
    (modern&&pairing&&!rdt?toggleRow('replace',t('Замена Last Win','Last Win override'),p.replace):'')+'</div>'+
    (warning?'<p class="modeNotice">'+icon('info')+warning+'</p>':'')+'</section>'+
    (pairing?'<section class="card panel pairPanel"><div class="title">'+icon('layers')+'<h2>Пары клавиш</h2><span class="pairCount">'+p.pairs.length+' / 5</span><div class="spacer"></div><button class="mini" id="pair">Добавить</button></div>'+
    '<p class="hint">'+(rdt?t('Первая клавиша запускает своё действие при нажатии и действие второй при отпускании.','The first key sends its own action on press and the second action on release.'):
    t('При одновременном удержании двух клавиш сработает та, которую нажали последней.','When both keys are held, the last one pressed wins.'))+'</p>'+
    '<div id="pairs"></div><p class="pairHint">'+(p.pairs.length>=5?t('Достигнут лимит в пять пар.','Five-pair limit reached.'):
    t('Выберите две клавиши с Ctrl и нажмите «Добавить».','Hold Ctrl to select two keys, then click Add.'))+'</p></section>':'')+'</div>'
 on('turbo',()=>edit('plus',v=>{v.turbo=!p.turbo;if(v.turbo){v.kind='off';v.match=255}}))
 if($('kind'))$('kind').onchange=e=>edit('plus',v=>{v.kind=e.target.value;if(v.kind!=='off')v.turbo=false})
 if($('match'))$('match').onchange=e=>edit('plus',v=>{v.match=+e.target.value;if(v.match!==255)v.turbo=false})
 if(!pairing)return
 on('replace',()=>edit('plus',v=>v.replace=!v.replace))
 function pair(j){
    const old=p.pairs[j],picked=app.selection()
    const ids=physical.filter(i=>!p.pairs.some((g,n)=>j!==n&&(g.a===i||g.b===i)))
    const opts=ids.map(i=>[i,label(i)+' · '+i])
    const chosen=picked.filter(i=>ids.includes(i))
    const first=old?.a??chosen[0]??ids[0]
    const second=old?.b??chosen[1]??ids.find(i=>i!==first)
    const threshold=(id,title,values,current)=>'<div class="threshold">'+fieldLabel(id,title)+'<select id="'+id+'">'+
       options(values.map(n=>[n,(n/100).toFixed(2).replace('.',t(',','.'))]),current)+'</select></div>'
    show(old?'Изменить пару':'Добавить пару','plus','<label>'+t(rdt?'Клавиша для нажатия':'Первая клавиша',rdt?'Key on press':'First key')+'<select id="first">'+options(opts,first)+'</select></label>'+
      '<label>'+t(rdt?'Действие при отпускании':'Вторая клавиша',rdt?'Action on release':'Second key')+'<select id="second">'+options(opts,second)+'</select></label>'+
      (modern&&rdt?threshold('press',t('Нажатие, мм','Press, mm'),Array.from({length:21},(_,i)=>i+5),old?.press??5)+
       threshold('release',t('Отпускание, мм','Release, mm'),Array.from({length:21},(_,i)=>150+i*5),old?.release??150):'')+
      '<p class="warn" id="pairError"></p>'+footer('Применить'))
    on('accept',()=>{
       const a=+$('first').value,b=+$('second').value
       if(a===b){$('pairError').textContent='Выберите две разные клавиши.';return}
       edit('plus',v=>v.pairs[j]={a,b,press:+$('press')?.value||old?.press||5,release:+$('release')?.value||old?.release||150})
       close()
    })
 }
 $('pair').disabled=p.pairs.length>=5
 on('pair',()=>pair(p.pairs.length))
 for(const [i,pairData] of p.pairs.entries()){
    const item=document.createElement('div')
    item.className='formline'
    const b=document.createElement('button')
    b.className='pairKeys'
    for(const id of [pairData.a,pairData.b]){
       const cap=document.createElement('kbd')
       cap.textContent=label(id)
       if(b.children.length)b.insertAdjacentHTML('beforeend',icon(rdt?'right':'plus'))
       b.append(cap)
    }
    b.insertAdjacentHTML('beforeend',icon('edit'))
    b.setAttribute('aria-label',translatedLabel('Изменить пару')+' '+label(pairData.a)+' / '+label(pairData.b))
    b.onclick=()=>pair(i)
    const x=document.createElement('button');x.innerHTML=icon('x');x.title='Удалить';x.setAttribute('aria-label',translatedLabel('Удалить')+' '+label(pairData.a)+' / '+label(pairData.b));x.onclick=()=>edit('plus',v=>v.pairs.splice(i,1))
    item.append(b,x);$('pairs').append(item)
 }
}
export function askFinish(remember){
 const title=t('Какого цвета корпус ','What color is your ')+model.name+'?'
 const why=customAllowed()
   ?t('Studio подберёт палитры подсветки для сцен, групп клавиш и кисти в тон корпусу. Цвета, заданные вручную, сохранятся.','Studio will match scenes, key groups and brush colors to your case. Manually picked colors stay unchanged.')
   :t('Studio покажет выбранный цвет корпуса на схеме. Цвета встроенных эффектов задаёт прошивка.','Studio will show this case color on the layout. The firmware determines the built-in effect colors.')
 show(title,'sun','<div id="firstFinish"><p>'+why+'</p><div id="finishes"></div>'+
   '<p class="hint">'+t('Выбор сохранится в браузере отдельно для каждой модели. Изменить цвет можно в разделе «Подсветка → Корпус».','Studio will remember your choice for this model in this browser. You can change it under Lighting → Case.')+'</p>'+
   '<p class="warn" id="finishError" role="alert" hidden></p>'+
   '<button class="textLink" data-close>'+t('Спросить позже','Ask me later')+'</button></div>')
 finishButtons(null,i=>{
   if(remember(i)){
     close()
     toast(t('Цвет корпуса сохранён','Case color saved')+' · '+model.name)
   }else{
     $('finishError').hidden=false
     $('finishError').textContent=t('Не удалось сохранить выбор. Проверьте подключение и доступ к хранилищу браузера.','Could not save your choice. Check the connection and browser storage.')
   }
 })
}
function appearance(){
 show('Цвет клавиатуры','sun','<p>Выберите цвет корпуса. Сцены и группы клавиш подстроятся сразу. Вручную выбранные цвета сохранятся.</p><div id="finishes"></div><p class="hint">Нажмите «Сохранить», чтобы запомнить цвет корпуса для этой модели.</p>')
 finishButtons(finish(),i=>{close();app.setFinish(i)})
}
function finishButtons(current,select){
 finishes.forEach((f,i)=>{
   const b=document.createElement('button');b.className='finish'
   if(current)b.setAttribute('aria-pressed',f===current)
   b.innerHTML='<i style="background:'+f[1]+'"></i><strong>'+f[0]+'</strong><span>'+f[2]+'</span><div>'+f[3].map(c=>'<i style="background:'+c+'"></i>').join('')+'</div>'
   b.onclick=()=>select(i)
   $('finishes').append(b)
 })
}
const groupTitle=g=>!g.id||g.renamed?g.title:translatedLabel(g.quick||g.title)
function editGroup(group,index,back){
 const source=group.id?builtInGroups(get().light.role).find(g=>g.id===group.id):null
 const selected=new Set(group.keys)
 const matches=g=>g.keys.length===selected.size&&g.keys.every(id=>selected.has(id))
 show(t('Редактировать группу','Edit group'),'edit',
   '<div id="groupEditor">'+
   '<div class="groupFields"><label>'+t('Название группы','Group name')+'<input type="text" maxlength="28" id="editGroupName" autocomplete="off"></label>'+
   (source?'<button class="textLink" id="originalGroup">'+icon('undo')+t('Вернуть исходную группу','Restore original group')+'</button>':'')+'</div>'+
   '<p id="editGroupHint">'+t('Нажмите клавишу на схеме, чтобы добавить или убрать её. Удерживать Ctrl не нужно.','Click a key to add or remove it. You can do this without holding Ctrl.')+'</p>'+
   '<div class="groupViewport"><div id="groupBoard" class="keyboard personal" role="group" aria-describedby="editGroupHint"></div></div>'+
   '<div class="groupSelection"><strong id="groupCount" aria-live="polite"></strong><button class="textLink" id="groupAll">'+t('Выбрать все','Select all')+'</button>'+
   '<button class="textLink" id="groupClear">'+t('Снять выделение','Clear selection')+'</button></div>'+
   '<p id="editGroupError" class="warn" role="alert" hidden></p>'+
   '<div class="modalfoot"><span class="saveHint">'+t('После применения нажмите «Сохранить» в профиле.','After applying, choose Save in the profile.')+'</span>'+
   '<button class="btn secondary" id="cancelGroup">'+t('Отмена','Cancel')+'</button><button class="btn primary" id="applyGroup">'+t('Применить','Apply')+'</button></div></div>',
   ()=>$('groupEditor')?.remove())
 const name=$('editGroupName'),board=$('groupBoard')
 name.value=groupTitle(group)
 board.style.setProperty('--case',finish()[1])
 board.setAttribute('aria-label',fullName(model))
 const paint=buildBoard(id=>{
   if(selected.has(id))selected.delete(id)
   else selected.add(id)
   refreshGroup()
 },board)
 function validate(){
   const title=name.value.trim()
   const warn=!title?t('Введите название группы.','Enter a group name.'):
      !selected.size?t('Выберите хотя бы одну клавишу.','Select at least one key.'):''
   $('editGroupError').textContent=warn
   $('editGroupError').hidden=!warn
   $('applyGroup').disabled=!!warn||title===groupTitle(group)&&matches(group)
   if(source)$('originalGroup').disabled=name.value===groupTitle(source)&&matches(source)
 }
 function refreshGroup(){
   paint(selected)
   $('groupCount').textContent=t('Выбрано ','Selected ')+selected.size+t(' из ',' of ')+physical.length
   $('groupAll').disabled=selected.size===physical.length
   $('groupClear').disabled=!selected.size
   validate()
 }
 on('groupAll',()=>{physical.forEach(id=>selected.add(id));refreshGroup()})
 on('groupClear',()=>{selected.clear();refreshGroup()})
 on('originalGroup',()=>{
   name.value=groupTitle(source)
   selected.clear()
   source.keys.forEach(id=>selected.add(id))
   refreshGroup()
 })
 on('cancelGroup',back)
 on('applyGroup',()=>{
   validate()
   if($('applyGroup').disabled)return
   const title=name.value.trim(),members=matches(group)?group.keys.slice():physical.filter(id=>selected.has(id))
   close()
   app.change(s=>{
     if(source)setGroupEdit(s,group.id,title===groupTitle(source)?null:title,members)
     else s.groups[index]={title,keys:members}
   })
   app.pick(members)
   toast(t('Группа изменена. Нажмите «Сохранить» в профиле.','Group updated. Choose Save in the profile.'))
 })
 name.oninput=validate
 name.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing)$('applyGroup').click()}
 refreshGroup()
 if(matchMedia('(pointer:fine)').matches){name.focus({preventScroll:true});name.select()}
}
function groupPicker(){
 show('Группы клавиш','layers',
   '<p>'+t('Нажмите на карандаш, чтобы изменить название и состав группы. ','Use the pencil to change a group’s name and keys. ')+
   (matchMedia('(pointer:coarse)').matches?t('Для новой группы касайтесь клавиш на основной схеме по очереди.','To create a group, tap keys on the main layout one by one.'):t('Для новой группы выделите клавиши на основной схеме с зажатым Ctrl.','To create a group, hold Ctrl and click keys on the main layout.'))+'</p>'+
   '<div class="groupHeading"><strong>Встроенные</strong><button class="textLink" id="resetGroups">'+icon('undo')+t('Сбросить группы','Reset groups')+'</button></div>'+
   '<div id="groupPicker"></div><label>Название новой группы<input id="groupName" type="text" maxlength="28" placeholder="Например, инвентарь"></label><p class="warn" id="groupError"></p>'+footer('Создать из выделения'))
 const list=$('groupPicker')
 function drawGroups(){
   const studio=get(),defaults=visibleGroups(studio)
   list.replaceChildren()
   $('resetGroups').disabled=!studio.hiddenGroups.length&&!studio.groupEdits.length
   $('resetGroups').title=t('Вернуть встроенные группы, их исходные названия и клавиши. Ваши группы останутся.','Restore all built-in groups, names and keys. Keep your custom groups.')
   if(!defaults.length){
     const empty=document.createElement('p')
     empty.className='hint'
     empty.textContent=t('Все встроенные группы удалены. Вернуть их можно кнопкой «Сбросить группы».','All built-in groups have been removed. Use Reset groups to restore them.')
     list.append(empty)
   }
   function addRow(g,index){
     const builtIn=index===undefined
     const row=document.createElement('div');row.className='row'
     const b=document.createElement('button');b.className='pickGroup'
     const title=document.createElement('strong');title.textContent=groupTitle(g)
     title.translate=false
     const detail=document.createElement('span')
     detail.textContent=g.keys.slice(0,8).map(label).join('  ')+(g.keys.length>8?' …':'')
     if(!g.edited&&g.quick&&g.quick!==g.title&&['actions','gear','adjacent'].includes(g.id))detail.textContent=g.title
     b.title=g.keys.map(label).join(' · ')
     b.append(title,detail)
     b.onclick=()=>{close();app.pick(g.keys)}
     const pencil=document.createElement('button')
     pencil.className='icon';pencil.innerHTML=icon('edit')
     pencil.title=t('Редактировать группу','Edit group')+' «'+title.textContent+'»'
     pencil.setAttribute('aria-label',pencil.title)
     pencil.translate=false
     pencil.dataset.editGroup=builtIn?g.id:'custom-'+index
     pencil.onclick=()=>{
       const draft=$('groupName').value,scroll=modal.scrollTop
       editGroup(g,index,()=>{
         groupPicker()
         $('groupName').value=draft
         modal.scrollTop=scroll
         document.querySelector('[data-edit-group="'+pencil.dataset.editGroup+'"]')?.focus({preventScroll:true})
       })
     }
     const x=document.createElement('button');x.className='icon';x.innerHTML=icon('trash')
     x.translate=false
     x.title=t('Удалить группу','Delete group')+' «'+title.textContent+'»'
     x.setAttribute('aria-label',x.title)
     if(builtIn)x.dataset.removeGroup=g.id
     x.onclick=()=>{
       const pos=[...list.querySelectorAll('.pickGroup')].indexOf(b)
       app.change(s=>{
         if(builtIn){
            s.hiddenGroups=[...s.hiddenGroups,g.id].sort()
            s.groupEdits=s.groupEdits.filter(edit=>edit.id!==g.id)
         }else s.groups.splice(index,1)
       })
       drawGroups()
       const remaining=list.querySelectorAll('.pickGroup')
       const next=remaining[pos]||remaining[pos-1]||$('resetGroups')
       next.focus({preventScroll:true})
     }
     row.append(b,pencil,x)
     list.append(row)
   }
   for(const g of defaults)addRow(g)
   if(studio.groups.length){
     const head=document.createElement('strong')
     head.className='groupHeading'
     head.textContent=t('Мои группы','My groups')
     list.append(head)
     studio.groups.forEach(addRow)
   }
 }
 on('resetGroups',()=>{
   app.change(resetBuiltInGroups)
   drawGroups()
   list.querySelector('.pickGroup')?.focus({preventScroll:true})
 })
 drawGroups()
 on('accept',()=>{
    const title=$('groupName').value.trim(),keys=app.selection()
    if(!title||!keys.length||get().groups.length>=20){$('groupError').textContent='Нужно название, выделение и свободное место. Лимит — 20 групп.';return}
    app.change(s=>s.groups.push({title,keys}));close();toast('Группа добавлена в профиль')
 })
}

