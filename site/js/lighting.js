import {$,copy,show,close,footer,safeSave,toast} from './ui.js'
import {t,translatedLabel} from './language.js'
import {model,physical,indices,groups as shortcuts} from './keyboard.js'
import {icon} from './art.js'
import {finish,finishIndex,visibleGroups,builtInGroups} from './themes.js'
import {customColor,colorStops,optionsFor,readOptions,tones} from './profile.js'
import {stylesFor,directions,harmony,interpolate} from './spectrum.js'
import {pickRGB,remember} from './picker.js'

// The old finish palettes remain in themes.js for the original role maps.
// These brighter samples are shortcuts for painting individual keys.
const swatches=[
 ['#eb480b','#ffa600','#f0cd62','#25bf85','#6264ff','#f44385'],
 ['#2e36ff','#a001fa','#fc1260','#ff6f00','#01d09d','#00beff'],
 ['#00c7ff','#442aff','#aa55ff','#00ff70','#ff285e','#ffc919'],
 ['#0089f7','#007862','#86dc14','#f72832','#ff9100','#c450f7'],
 ['#e00061','#8524db','#3858ff','#00d5c6','#ff745d','#fada45'],
 ['#00ddf6','#0745ed','#00c55e','#8600ff','#fa1e95','#ff9c00'],
 ['#00ae50','#41e513','#24cace','#5652ff','#ff5212','#ffd623']
]
const labels=[
 ['Кремового','cream'],['Белого','white'],['Чёрного','black'],['Серого','gray'],
 ['Розового','pink'],['Синего','blue'],['Зелёного','green']
]
function paletteTitle(){
 const [ru,en]=labels[finishIndex()]
 return t('Палитра для '+ru.toLowerCase()+' корпуса','Palette for a '+en+' case')
}
const names={
 roles:t('Подсветка игровых групп','Game group lighting'),horizontal:t('По горизонтали','Horizontal'),
 vertical:t('По вертикали','Vertical'),diagonal:t('По диагонали','Diagonal'),split:t('От центра','From center'),
 radial:t('Ореол','Halo'),zone:t('Зона WASD','WASD zone'),solid:t('Один цвет','Solid'),
 wave:t('Градиент 3.1','3.1 gradient')
}
function chip(color,index){
 const label=t('Цвет ','Color ')+(index+1)+' · '+color.toUpperCase()
 return '<button class="paintChip" data-stop="'+index+'" title="'+label+'" aria-label="'+label+'" style="--paint:'+color+'"></button>'
}
function styleButtons(l,custom){
 return stylesFor(finishIndex()).map(({ru,en,pattern,colors},i)=>{
   const name=t(ru,en)
   const colorsList=(pattern==='split'?[...colors.slice(1).reverse(),...colors]:colors).join(',')
   const background=pattern==='radial'?'radial-gradient(ellipse,'+colorsList+')':'linear-gradient('+
     (pattern==='vertical'?180:pattern==='diagonal'?125:90)+'deg,'+colorsList+')'
   const active=custom&&l.style===i&&l.pattern!=='roles'&&l.pattern!=='solid'
   return '<button class="sceneBtn" data-scene="'+i+'" title="'+name+'" aria-pressed="'+active+'"><i style="background:'+background+'"></i><span>'+name+'</span></button>'
 }).join('')
}
export function stylesPanel(l,custom){
 const stops=colorStops(l),solid=l.pattern==='solid',grouped=l.pattern==='roles'
 const directionsList=['roles',...directions,'zone','solid',...(l.pattern==='wave'?['wave']:[])]
 return '<section class="panel card colorsPanel"><div class="title">'+icon('spark')+'<h2>'+t('Стиль подсветки','Lighting style')+'</h2>'+
   '<div class="spacer"></div><button class="textLink" id="myStyles">'+icon('folder')+t('Мои сцены','My scenes')+'</button></div>'+
   '<div class="scenes">'+styleButtons(l,custom)+'</div>'+
   '<div class="styleTools"><button class="textLink" id="generate">'+icon('refresh')+t('Подобрать цвета','Generate colors')+'</button>'+
   (custom?'<button class="textLink" id="saveStyle">'+icon('save')+t('Сохранить сцену','Save scene')+'</button>':'')+'</div>'+
   (custom?'<div class="paintLine"><select id="pattern" aria-label="'+t('Рисунок','Pattern')+'">'+directionsList.map(k=>'<option value="'+k+'" '+(l.pattern===k?'selected':'')+'>'+names[k]+'</option>').join('')+'</select>'+
    (grouped?'<button class="rolepalette" id="palette" title="'+paletteTitle()+'">'+finish()[3].map(c=>'<i style="background:'+c+'"></i>').join('')+'</button>':
    '<div class="stopRow">'+(solid?stops.slice(0,1):stops).map(chip).join('')+
    (l.pattern==='zone'?'<button class="paintChip" id="accent" style="--paint:'+l.accent+'" title="'+t('Цвет WASD','WASD color')+'"></button>':'')+
    (solid?'':'<button class="icon" id="removeStop" title="'+t('Убрать последний цвет','Remove last stop')+'" '+(stops.length===2?'disabled':'')+'>'+icon('minus')+'</button>'+
     '<button class="icon" id="addStop" title="'+t('Добавить цвет','Add stop')+'" '+(stops.length===5?'disabled':'')+'>'+icon('plus')+'</button>')+'</div>')+'</div>':
    '<p class="hint">'+t('Выбери стиль для поклавишной подсветки.','Choose a style for per-key lighting.')+'</p>')+'</section>'
}
export function paintTools(l,count){
 const title=t('Цвет кисти','Brush color')
 return '<label class="lightRange" for="saturation" title="'+t('Ручные цвета клавиш сохраняются','Keeps hand-painted colors intact')+'">'+t('Насыщенность','Saturation')+
   '<input type="range" min="0" max="150" value="'+l.saturation+'" id="saturation" style="--pct:'+l.saturation/1.5+'%"><output>'+l.saturation+'%</output></label>'+
   '<div class="caseTones"><span>'+paletteTitle()+'</span><div class="swatches">'+swatches[finishIndex()].map(c=>'<button data-ink="'+c+'" title="'+c+'" style="--paint:'+c+'" aria-pressed="'+(l.brush===c)+'"></button>').join('')+'</div></div>'+
   '<label class="formline">'+t('Клавиши','Keys')+'<select id="paintTarget"></select></label>'+
   '<div class="brushTools"><button id="brush" title="'+title+'" aria-label="'+title+'"><i style="background:'+l.brush+'"></i>'+title+' · RGB</button>'+
   '<button class="mini" id="paint">'+t('Применить цвет','Apply color')+'</button></div>'+
   (count?'':'<p class="hint">'+t('Выдели клавиши на схеме или выбери группу.','Select keys on the layout or choose a group.')+'</p>')+
   '<div class="paintActions"><button class="textLink" id="unpaint">'+t('Убрать цвет с выделенных','Clear selected paint')+'</button>'+
   '<button class="textLink" id="clearPaint">'+t('Сбросить цвета','Reset colors')+'</button></div>'
}
function pin(l,key,c){
 l[key]=c
 l.fixed=['a','b','accent','brush'].filter(k=>k===key||l.fixed.includes(k))
}
function setStops(l,colors){
 l.style=null
 l.stops=colors
}
function assignKeys(l,ids,c){
 pin(l,'brush',c)
 for(const id of ids)l.paint[id]=c
}
function chooseStyle(l,style,colors,pattern){
 l.mode=21;l.color=0;l.pattern=pattern;l.style=style;l.stops=style==null?colors:null
 l.saturation=100
 pin(l,'accent',colors[1])
 pin(l,'brush',colors.at(-1))
}
export function wireStyles(app,l,edit,appearance){
 const change=fn=>edit('light',fn)
 const editColor=(caption,initial,update,ids=[])=>pickRGB({
    light:l,caption,initial,ids,update,accept:color=>change(v=>update(v,color))
 })
 $('myStyles').onclick=()=>openLibrary(change)
 $('generate').onclick=()=>change(v=>{
    const pattern=directions.includes(v.pattern)?v.pattern:'horizontal'
    chooseStyle(v,null,harmony(finishIndex()),pattern)
 })
 document.querySelectorAll('[data-scene]').forEach(b=>b.onclick=()=>change(v=>{
    const i=+b.dataset.scene,style=stylesFor(finishIndex())[i]
    chooseStyle(v,i,style.colors,style.pattern)
 }))
 if(l.mode!==21)return
 if(physical.every(i=>l.paint[i])){
    const hint=document.createElement('p')
    hint.className='hint'
    hint.textContent=t('Все клавиши окрашены вручную. Чтобы увидеть стиль, нажми «Сбросить цвета» → «Убрать окраску».','All keys are hand-painted. Choose Reset colors → Remove paint to see the style.')
    document.querySelector('.colorsPanel').append(hint)
 }
 $('saveStyle').onclick=()=>saveStyle(l)
 const ids=app.selection(),target=$('paintTarget')
 const studio=app.get().studio
 const base=builtInGroups(l.role)
 // Add digits and arrows only when the current template doesn't offer them.
 const extra=shortcuts.filter(g=>['digits','arrows'].includes(g.id)&&!base.some(b=>b.id===g.id))
 const groups=[...visibleGroups(studio),...extra,...studio.groups]
 const matches=keys=>keys.length===ids.length&&keys.every(id=>ids.includes(id))
 target.translate=false
 target.add(new Option(t('Выделено ','Selected ')+ids.length,''))
 let current=''
 groups.forEach((g,i)=>{
    if(!g.keys.length)return
    const name=g.id&&!g.renamed?translatedLabel(g.quick||g.title):g.title
    target.add(new Option(name+' · '+g.keys.length,String(i)))
    if(matches(g.keys))current=String(i)
 })
 target.value=current
 target.onchange=()=>{if(target.value!=='')app.pick(groups[+target.value].keys)}
 $('brush').disabled=$('paint').disabled=!ids.length
 $('brush').onclick=()=>{
    const initial=customColor(l,ids[0])
    editColor(t('Цвет клавиш','Key color'),initial,(v,c)=>assignKeys(v,ids,c),ids)
 }
 const paint=color=>{remember(color);change(v=>assignKeys(v,ids,color))}
 $('paint').onclick=()=>paint(l.brush)
 document.querySelectorAll('[data-ink]').forEach(b=>b.onclick=()=>paint(b.dataset.ink))
 $('unpaint').disabled=!ids.some(i=>l.paint[i])
 $('unpaint').onclick=()=>change(v=>ids.forEach(i=>delete v.paint[i]))
 $('clearPaint').onclick=()=>{
    show(t('Сбросить цвета?','Reset colors?'),'undo',
     '<p>'+t('Убери ручную окраску, чтобы увидеть стиль на всех клавишах, или верни исходные цвета игровых групп.','Remove manual colors to reveal the style on all keys, or restore the original game group colors.')+'</p>'+
     '<div class="modalfoot"><button class="btn secondary" id="removePaint">'+t('Убрать окраску','Remove paint')+'</button><button class="btn primary" id="backRoles">'+t('По группам','By group')+'</button></div>')
    $('removePaint').disabled=!Object.keys(l.paint).length
    $('removePaint').onclick=()=>{close();change(v=>v.paint={})}
    $('backRoles').onclick=()=>{close();change(v=>{v.paint={};v.pattern='roles';v.saturation=100})}
 }
 $('pattern').onchange=e=>change(v=>v.pattern=e.target.value)
 if($('palette'))$('palette').onclick=appearance
 if($('accent'))$('accent').onclick=()=>editColor(t('Цвет WASD','WASD color'),l.accent,(v,c)=>pin(v,'accent',c),indices('WASD'))
 const colors=colorStops(l)
 document.querySelectorAll('[data-stop]').forEach(b=>b.onclick=()=>{
    const i=+b.dataset.stop
    editColor(l.pattern==='solid'?t('Один цвет','Solid color'):t('Цвет градиента ','Gradient stop ')+(i+1),colors[i],(v,c)=>{
       const arr=colors.slice()
       arr[i]=c
       setStops(v,arr)
    })
 })
 if($('addStop')){
   $('addStop').onclick=()=>change(v=>{
      const arr=colors.slice(),i=Math.ceil(arr.length/2)
      arr.splice(i,0,interpolate(arr,(i-.5)/(arr.length-1)))
      setStops(v,arr)
   })
   $('removeStop').onclick=()=>change(v=>setStops(v,colors.slice(0,-1)))
 }
}

// Custom scenes belong to the layout, not to an individual profile. Never
// import another profile's automation switches, gaming role or X60 strip.
const libraryKey=()=>'studio.rgb.scenes.'+model.id
function library(){
 let entries=[]
 try{
   const raw=JSON.parse(localStorage.getItem(libraryKey())||'[]')
   if(!Array.isArray(raw))return []
   for(const item of raw){
     if(typeof item?.title!=='string'||!item.title.trim()||item.title.length>36||item.light?.mode!==21)continue
     try{
       const light=readOptions({...optionsFor(),light:item.light}).light
       entries.push({title:item.title,light})
     }catch{continue}
   }
 }catch{return []}
 return entries
}
function saveStyle(l){
 const list=library()
 show(t('Сохранить сцену','Save scene'),'save',
   '<label>'+t('Название сцены','Scene name')+'<input type="text" id="styleName" maxlength="36" autocomplete="off"></label>'+
   '<p>'+t('Сцена будет доступна в других профилях этой модели в текущем браузере.','The scene is available in other profiles of this model in this browser.')+'</p>'+
   '<p class="warn" id="styleError" role="alert"></p>'+footer(t('Сохранить сцену','Save scene')))
 const input=$('styleName')
 input.focus()
 input.onkeydown=e=>{if(e.key==='Enter')$('accept').click()}
 $('accept').onclick=()=>{
    const title=input.value.trim()
    if(!title||list.some(item=>item.title.toLowerCase()===title.toLowerCase())){
       $('styleError').textContent=t('Введи новое название.','Enter a new name.');return
    }
    const light=copy(l)
    if(!safeSave(libraryKey(),JSON.stringify([{title,light},...list])))return
    close()
    toast(t('Сцена сохранена','Scene saved'))
 }
}
function openLibrary(change){
 const list=library()
 show(t('Мои сцены','My scenes'),'folder','<div id="styleList"></div><p>'+
  t('Выбор сцены заменит текущую подсветку и ручные цвета. Группы останутся от открытого профиля.','A scene replaces the current lighting and painted colors. The active profile keeps its own groups.')+'</p>')
 if(!list.length)$('styleList').textContent=t('Выбери стиль и нажми «Сохранить сцену».','Choose a style and click Save scene.')
 for(const [index,item] of list.entries()){
    const row=document.createElement('div')
    row.className='row'
    const b=document.createElement('button')
    b.className='pickGroup'
    b.translate=false
    b.textContent=item.title
    const stripe=document.createElement('i')
    const sample=tones(item.light)
    const stops=physical.map(id=>customColor(sample,id))
    stripe.style.background='linear-gradient(90deg,'+stops.join(',')+')'
    b.append(stripe)
    b.onclick=()=>{
       close()
       change(v=>{
          const {role,strip}=v
          Object.assign(v,copy(item.light),{role,strip,enabled:true})
       })
    }
    const x=document.createElement('button')
    x.className='icon'
    x.title=t('Удалить сцену','Delete scene')
    x.setAttribute('aria-label',x.title)
    x.innerHTML=icon('trash')
    x.onclick=()=>{
       show(t('Удалить сцену?','Delete scene?'),'trash','<p id="removeStyleName" translate="no"></p>'+footer(t('Удалить','Delete')))
       $('removeStyleName').textContent=item.title
       $('accept').onclick=()=>{
          if(safeSave(libraryKey(),JSON.stringify(list.filter((_,i)=>i!==index))))openLibrary(change)
       }
    }
    row.append(b,x)
    $('styleList').append(row)
 }
}
