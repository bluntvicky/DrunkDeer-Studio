import {finish,finishes,zones} from './themes.js'
import {statsPanel} from './session.js'
import {$,show,close,footer,message,toast,modal,safeSave,clamp} from './ui.js'
import {icon} from './art.js'
import {device} from './usb.js'
import {catalog,actions} from './catalog.js'
import {model,fullName,physical,coords,label,eventCode,letters} from './keyboard.js'
import {palette,scenes,customColor,mix,command,groupsNames,knobLabels,protectedKey,titleFor,effect,modes,customAllowed,hasKnob,optionsFor} from './profile.js'
let app,tab='sense',layer=0,knob=0,category=1,query='',preview=true,frameId,lastTick=0,dragging=null,buttons=[]
const keys=()=>[...document.querySelectorAll('.key')]
const get=()=>app.get().studio
const edit=(section,fn,drag=false)=>app.change(o=>{fn(o[section]);o[section].enabled=true},drag)
const on=(id,fn)=>{if($(id))$(id).onclick=fn}
const switcher=(id,active,text)=>'<button role="switch" class="toggle" aria-checked="'+!!active+'" id="'+id+'" aria-label="'+text+'"></button>'
function heading(section,text,art){
 return '<div class="title">'+icon(art)+'<h2>'+text+'</h2><div class="spacer"></div><span class="include">В запись</span>'+switcher('include',get()[section].enabled,'Включить по умолчанию при записи')+'</div>'
}
function options(items,current){
 return items.map(([i,s])=>'<option value="'+i+'" '+(String(i)===String(current)?'selected':'')+'>'+s+'</option>').join('')
}
function slider(id,title,val){
 return '<label class="lightRange" for="'+id+'">'+title+'<input type="range" min="0" max="9" value="'+val+'" id="'+id+'" style="--pct:'+val/9*100+'%"><output>'+val+'</output></label>'
}
function color(id,value,name){
 return '<label class="paintChip" title="'+name+'" style="--paint:'+value+'"><input aria-label="'+name+'" type="color" value="'+value+'" id="'+id+'"></label>'
}
function drag(id,fn){
 const input=$(id)
 if(!input)return
 input.oninput=()=>{
    dragging=input
    if(input.type==='range'){
      input.style.setProperty('--pct',input.value/9*100+'%')
      input.nextSibling.textContent=input.value
    }else input.parentElement.style.setProperty('--paint',input.value)
    fn(input.type==='range'?+input.value:input.value,true)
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
    if(connected)connected.model=n
    if(n>=751&&n<=753)safeSave('current_iso',n)
    app.boot(n)
 })
}
function switchTab(name){
 tab=name;dragging=null;app.end();app.render()
}
export function initEditor(api){
 app=api
 document.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>switchTab(b.dataset.tab))
 document.addEventListener('studio-device',e=>{
    app.render()
    if(e.detail.iso&&!modal.open&&Number(localStorage.getItem('current_iso'))!==model.id)chooseModel()
 })
}
export function resetEditor(){
 layer=0;knob=0;category=1;query='';dragging=null
 buttons=keys()
}
export function refresh(data,selection){
 const l=data.studio.light
 const light=tab==='light',mapping=tab==='map',sense=tab==='sense'
 document.body.dataset.view=tab
 document.querySelectorAll('[data-tab]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.tab===tab))
 $('smart').hidden=!sense
 $('numbers').hidden=!sense
 document.querySelector('.panels').hidden=!sense
 $('editor').hidden=sense
 $('aux').hidden=sense
 $('keyboard').classList.toggle('values',sense&&$('numbers').getAttribute('aria-pressed')==='true')
 $('keyboard').classList.toggle('glow',light)
 $('keyboard').classList.toggle('mapping',mapping&&layer!==3)
 cancelAnimationFrame(frameId)
 if(light)updatePreview(performance.now())
 if(mapping&&layer!==3){
   for(const b of buttons){
     const id=+b.dataset.id,action=data.studio.map.layers[layer][id],text=titleFor(id,layer,data.studio.map)
     b.classList.toggle('changed',!!action)
     b.querySelector('small').textContent=action||layer?text:''
     b.title=label(id)+' → '+text
   }
 }
 if(dragging)return
 $('userGroups').innerHTML='<button id="groupPickerBtn">'+icon('layers')+'<span>Группы</span></button>'
 on('groupPickerBtn',groupPicker)
 $('keyboard').style.setProperty('--case',finish()[1])
 $('keyboard').classList.toggle('personal',!!localStorage.getItem('finish.'+model.id))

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
let alive={}
function updatePreview(now){
 if(tab!=='light')return
 const l=get().light,mode=effect(l.mode),animate=preview&&mode.speed&&l.speed>0&&l.brightness>0
 if(!animate||now-lastTick>=48||!lastTick){
    lastTick=now
    const t=animate?now/1000*(.13+l.speed*.065):.27
    const a=palette[l.color-1]||'#ff6940'
    for(const k of buttons){
      const id=+k.dataset.id,[x,y]=coords[id]
      let val=1,base=l.color&&mode.color?a:null
      const phase=t*Math.PI*2,dist=Math.hypot(x-.5,(y-.5)*.51),idx=physical.indexOf(id)
      let hue=(x*.82+y*.18-t)*360
      switch(l.mode){
       case 1: val=0;break
       case 2: val=.13+.87*Math.pow((1+Math.cos(2*Math.atan2(y-.5,x-.5)+phase))/2,4);break
       case 3:break
       case 4: val=.12+.88*Math.pow(.5+.5*Math.cos(x*7-phase),4);break
       case 5: val=.12+.88*(.5+.5*Math.sin(phase));hue=360*t;break
       case 6: val=.12+.88*Math.pow(.5+.5*Math.cos(Math.abs(x-.5)*16+phase),3);break
       case 7: hue=t*360;break
       case 8: val=.15+.85*((1+Math.cos(dist*28-phase*2))/2)**6;break
       case 10: val=Math.max(.08,1-(now-(alive[id]||-5000))/750);break
       case 11: val=.15+.85*Math.max(0,Math.sin(Math.abs(idx-physical.length/2)*.36+phase));break
       case 12: hue=(dist-t)*360;val=.2+.8*Math.abs(Math.sin(y*4+x*12-phase));break
       case 13: val=.08+.92*Math.max(0,Math.cos(x*9-phase*2))**8;break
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
      k.style.setProperty('--led',base||'hsl('+hue+' 100% 58%)')
      k.style.setProperty('--power',Math.round(100*val*l.brightness/9)+'%')
    }
 }
 if(animate||l.mode===10&&preview)frameId=requestAnimationFrame(updatePreview)
}
$('keyboard').addEventListener('pointerdown',e=>{const b=e.target.closest('.key');if(tab==='light'&&b)alive[b.dataset.id]=performance.now()})
function lights(l){
 const mode=effect(l.mode),custom=l.mode===21
 $('aux').innerHTML=icon('sun')+'Корпус · '+finish()[0]
 on('aux',appearance)
 $('tool').innerHTML=mode.speed?'<button id="pause">'+icon('eye')+(preview?'Пауза':'Продолжить')+'</button>':'<span>'+icon('sun')+(custom?'Карта RGB':'Предпросмотр')+'</span>'
 on('pause',()=>{preview=!preview;app.render()})
 $('editor').innerHTML='<div class="twocol"><section class="panel card lightPanel">'+heading('light','Подсветка','sun')+
 '<label class="formline"><span>Эффект</span><select id="effect">'+options(modes().map(e=>[e.num,e.name]),l.mode)+'</select></label>'+
 (l.mode!==1?slider('brightness','Яркость',l.brightness):'')+
 (mode.speed?slider('speed','Скорость',l.speed):'')+
 (mode.color&&!custom?'<div class="swatches">'+(mode.multi?'<button data-color="0" title="Спектр" class="rainbow" aria-pressed="'+(l.color===0)+'"></button>':'')+palette.map((c,j)=>'<button title="'+c+'" style="--paint:'+c+'" aria-pressed="'+(l.color===j+1)+'" data-color="'+(j+1)+'"></button>').join('')+'</div>':'')+
 (model.id===603?'<button class="textLink" id="strip">Световая полоса X60 '+icon('external')+'</button>':'')+'</section>'+
 '<section class="panel card colorsPanel"><div class="title">'+icon('spark')+'<h2>'+(customAllowed()?'Сцены Studio':'Эффекты G65 Lite')+'</h2><div class="spacer"></div>'+(custom?'<button class="textLink" id="clearPaint">Сбросить цвета</button>':'')+'</div>'+
 (customAllowed()?'<div class="scenes">'+scenes.map(([name,a,b,c],j)=>'<button title="'+name+'" aria-label="'+name+'" class="sceneBtn" data-scene="'+j+'" aria-pressed="'+(custom&&l.pattern!=='roles'&&l.scene===j)+'" style="--s1:'+a+';--s2:'+b+';--s3:'+c+'"><i></i><span>'+name+'</span></button>').join('')+'</div>'+
 (custom?'<div class="paintLine"><select id="pattern" aria-label="Рисунок">'+options([['roles','По группам'],['wave','Градиент'],['zone','Зона WASD'],['split','От центра'],['radial','Ореол'],['solid','Один цвет']],l.pattern)+'</select>'+ (l.pattern==='roles'?'<button class="rolepalette" id="palette">'+finish()[3].map(c=>'<i style="background:'+c+'"></i>').join('')+'</button>':color('a',l.a,'Основной цвет'))+(['solid','roles'].includes(l.pattern)?'':color('b',l.b,'Второй цвет'))+(l.pattern==='zone'?color('accent',l.accent,'Цвет WASD'):'')+'<div class="spacer"></div>'+color('brush',l.brush,'Цвет кисти')+'<button class="mini" id="paint">Окрасить</button></div>':'<p class="hint">Выберите сцену, чтобы перейти к поклавишной окраске.</p>'):
 '<p class="hint">Для этой модели доступны штатные эффекты. Поклавишная карта RGB в драйвере отсутствует.</p>')+'</section></div>'
 $('effect').onchange=e=>edit('light',v=>{v.mode=+e.target.value;if(effect(v.mode).color&&!effect(v.mode).multi&&!v.color)v.color=1;if(v.mode===21)v.color=0})
 for(const k of ['brightness','speed','a','b','accent','brush'])drag(k,(val,combine)=>edit('light',v=>v[k]=val,combine))
 document.querySelectorAll('[data-color]').forEach(b=>b.onclick=()=>edit('light',v=>v.color=+b.dataset.color))
 document.querySelectorAll('[data-scene]').forEach(b=>b.onclick=()=>edit('light',v=>{
    const j=+b.dataset.scene
    v.scene=j;v.mode=21;v.a=scenes[j][1];v.b=scenes[j][2];v.accent=scenes[j][3];v.brush=v.accent
    v.pattern=['wave','radial','split','wave','zone','radial'][j]
 }))
 if(custom){
   on('palette',appearance)
   $('pattern').onchange=e=>edit('light',v=>v.pattern=e.target.value)
   const sample=document.createElement('button')
   sample.className='icon';sample.title='Взять цвет первой выделенной клавиши'
   sample.setAttribute('aria-label',sample.title);sample.innerHTML=icon('target')
   sample.disabled=!app.selection().length
   sample.onclick=()=>edit('light',v=>v.brush=customColor(v,app.selection()[0]))
   $('brush').parentElement.before(sample)
   $('paint').disabled=!app.selection().length
   on('paint',()=>edit('light',v=>app.selection().forEach(i=>v.paint[i]=v.brush)))
   on('clearPaint',()=>{if(!Object.keys(l.paint).length){edit('light',v=>v.pattern='roles');return}
     show('Сбросить цвета','sun','<p>Можно очистить ручную окраску или восстановить палитру по назначению клавиш.</p><div class="modalfoot"><button class="btn secondary" id="removePaint">Убрать окраску</button><button class="btn primary" id="backRoles">По группам</button></div>')
     on('removePaint',()=>{close();edit('light',v=>v.paint={})})
     on('backRoles',()=>{close();edit('light',v=>{v.paint={};v.pattern='roles'})})
   })
 }
 on('strip',()=>{
    const t=l.strip||{mode:0,brightness:9,speed:5,color:0}
    show('Световая полоса X60','sun','<label>Эффект<select id="stripMode">'+options(['Отключена','Бегущие огни','Неон','Статика','Дыхание'].map((a,i)=>[i,a]),t.mode)+'</select></label>'+
    '<label>Цвет<select id="stripColor">'+options(['Красный','Зелёный','Синий','Жёлтый','Фиолетовый','Голубой','Белый'].map((a,i)=>[i,a]),t.color)+'</select></label>'+
    slider('stripB','Яркость',t.brightness)+slider('stripS','Скорость',t.speed)+footer('Привязать к профилю'))
    for(const id of ['stripB','stripS'])$(id).oninput=e=>{e.target.nextSibling.textContent=e.target.value;e.target.style.setProperty('--pct',e.target.value/9*100+'%')}
    on('accept',()=>{edit('light',v=>v.strip={mode:+$('stripMode').value,color:+$('stripColor').value,brightness:+$('stripB').value,speed:+$('stripS').value});close()})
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
 $('editor').innerHTML='<section class="panel card keyMap">'+heading('map','Назначения','keyboard')+
 '<div class="mapBar">'+(dial?'<select id="knob" aria-label="Регулятор">'+options(knobLabels.map((s,i)=>[i,s]),knob)+'</select>':'')+
 '<select id="category" aria-label="Категория действий">'+options(groupsNames.map((s,i)=>[i,s]),category)+'</select><input id="searchCmd" type="search" placeholder="Поиск действия"><button class="mini" id="restoreKey">Вернуть исходное</button></div><div id="targetKeys" class="hint"></div><div id="cmdList"></div></section>'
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
 $('aux').innerHTML=icon('info')+'О режимах'
 on('aux',()=>message('Режимы клавиатуры','Turbo ограничивает подсветку и отключает датчики. Last Win отдаёт приоритет последней клавише из пары. RDT связывает нажатие и отпускание с разными действиями. RT Plus может быть запрещён правилами игры, в том числе в CS2. По умолчанию функции выключены.'))
 const modeOpts=[['off','Выключен'],['lw','Last Win · SOCD'],['rdt','Двойное действие · RDT']]
 $('editor').innerHTML='<div class="twocol"><section class="card panel">'+heading('plus','Режимы','zap')+
 '<div class="formline"><span>Турборежим</span>'+switcher('turbo',p.turbo,'Турборежим')+'</div>'+
 (available?'<label class="formline">RT Plus<select id="kind">'+options(modeOpts,p.kind)+'</select></label>':'<p class="hint">RT Plus недоступен с этой прошивкой.</p>')+
 (modern&&(!device.info||model.id===603||device.info.fw>=37)?'<label class="formline">RT Match<select id="match">'+options([[255,'Вручную'],[0,'Стандартный'],[1,'Соревновательный'],[2,'Хардкор']],p.match)+'</select></label>':'')+
 (p.turbo?'<p class="hint">Turbo отключает монитор датчиков и ограничивает подсветку.</p>':'')+'</section>'+
 '<section class="card panel"><div class="title">'+icon('layers')+'<h2>Пары клавиш</h2><div class="spacer"></div><button class="mini" id="pair">Добавить</button></div>'+
 '<div id="pairs"></div><p class="hint">'+(p.kind==='off'?'Для назначения пар выберите режим RT Plus.':'Выделите две клавиши с Ctrl. Некоторые игры запрещают RT Plus.')+'</p>'+
 (modern&&p.kind==='lw'?'<div class="formline">Замена Last Win'+switcher('replace',p.replace,'Замена Last Win')+'</div>':'')+'</section></div>'
 on('turbo',()=>edit('plus',v=>{v.turbo=!p.turbo;if(v.turbo){v.kind='off';v.match=255}}))
 if($('kind'))$('kind').onchange=e=>edit('plus',v=>{v.kind=e.target.value;if(v.kind!=='off')v.turbo=false})
 if($('match'))$('match').onchange=e=>edit('plus',v=>{v.match=+e.target.value;if(v.match!==255)v.turbo=false})
 on('replace',()=>edit('plus',v=>v.replace=!v.replace))
 function pair(j){
    const old=p.pairs[j],picked=app.selection()
    const ids=physical.filter(i=>!p.pairs.some((g,n)=>j!==n&&(g.a===i||g.b===i)))
    const opts=ids.map(i=>[i,label(i)+' · '+i])
    show(old?'Изменить пару':'Добавить пару','plus','<label>Первая клавиша<select id="first">'+options(opts,old?.a??picked[0])+'</select></label><label>Вторая клавиша<select id="second">'+options(opts,old?.b??picked[1])+'</select></label>'+
      (modern&&p.kind==='rdt'?'<label>Нажатие, мм<select id="press">'+options(Array.from({length:21},(_,i)=>[i+5,((i+5)/100).toFixed(2)]),old?.press??5)+'</select></label><label>Отпускание, мм<select id="release">'+options(Array.from({length:21},(_,i)=>[150+i*5,((150+5*i)/100).toFixed(2)]),old?.release??150)+'</select></label>':'')+'<p class="warn" id="pairError"></p>'+footer('Применить'))
    on('accept',()=>{
       const a=+$('first').value,b=+$('second').value
       if(a===b){$('pairError').textContent='Выберите две разные клавиши.';return}
       edit('plus',v=>v.pairs[j]={a,b,press:+$('press')?.value||5,release:+$('release')?.value||150})
       close()
    })
 }
 $('pair').disabled=p.pairs.length>=5||p.kind==='off'
 on('pair',()=>pair(p.pairs.length))
 for(const [i,t] of p.pairs.entries()){
    const item=document.createElement('div')
    item.className='formline'
    const b=document.createElement('button');b.textContent=label(t.a)+' → '+label(t.b);b.onclick=()=>pair(i)
    const x=document.createElement('button');x.innerHTML=icon('x');x.title='Удалить';x.onclick=()=>edit('plus',v=>v.pairs.splice(i,1))
    item.append(b,x);$('pairs').append(item)
 }
}
function appearance(){
 const current=finish()
 show('Цвет клавиатуры','sun','<p>Выберите цвет корпуса. Studio запомнит его для '+model.name+' и подберёт палитру для профилей с рисунком «По группам». Ручная окраска сохранится.</p><div id="finishes"></div><p class="hint">Новая палитра появится на устройстве после записи подсветки.</p>')
 finishes.forEach((f,i)=>{
   const b=document.createElement('button');b.className='finish'
   b.setAttribute('aria-pressed',f===current)
   b.innerHTML='<i style="background:'+f[1]+'"></i><strong>'+f[0]+'</strong><span>'+f[2]+'</span><div>'+f[3].map(c=>'<i style="background:'+c+'"></i>').join('')+'</div>'
   b.onclick=()=>{safeSave('finish.'+model.id,i);close();app.render()}
   $('finishes').append(b)
 })
}
function groupPicker(){
 const gs=get().groups,role=get().light.role
 show('Группы клавиш','layers','<p>Выбор группы выделит её на схеме. Чтобы создать свою, сначала выделите нужные клавиши с Ctrl или Shift.</p><div id="groupPicker"></div><label>Название новой группы<input id="groupName" type="text" maxlength="28" placeholder="Например, инвентарь"></label><p class="warn" id="groupError"></p>'+footer('Создать из выделения'))
 const defaults=zones(role)
 for(const [i,g] of [...defaults,...gs].entries()){
   const row=document.createElement('div');row.className='row'
   const b=document.createElement('button');b.className='pickGroup'
   const title=document.createElement('strong');title.textContent=g.title
   const detail=document.createElement('span');detail.textContent=g.keys.slice(0,8).map(label).join('  ')+(g.keys.length>8?' …':'')
   b.append(title,detail)
   b.onclick=()=>{close();app.pick(g.keys)}
   row.append(b)
   if(i>=defaults.length){
     const x=document.createElement('button');x.className='icon';x.innerHTML=icon('trash');x.onclick=()=>{app.change(o=>o.groups.splice(i-defaults.length,1));groupPicker()}
     row.append(x)
   }
   $('groupPicker').append(row)
 }
 on('accept',()=>{
    const title=$('groupName').value.trim(),keys=app.selection()
    if(!title||!keys.length||gs.length>=20){$('groupError').textContent='Нужно название, выделение и свободное место. Лимит — 20 групп.';return}
    app.change(s=>s.groups.push({title,keys}));close();toast('Группа добавлена в профиль')
 })
}

