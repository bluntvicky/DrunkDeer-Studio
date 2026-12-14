import {$,show,close,footer,toast} from './ui.js'
import {t,translatedLabel} from './language.js'
import {model,physical,indices,coords,groups as shortcuts} from './keyboard.js'
import {fieldLabel} from './help.js'
import {icon} from './art.js'
import {finish,finishIndex,visibleGroups,builtInGroups} from './themes.js'
import {customColor,colorStops,tones} from './profile.js'
import {stylesFor,directions,harmony,interpolate} from './spectrum.js'
import {pickRGB,remember} from './picker.js'

import {library,applyScene,presetFor,linkScene,usePreset,storeScene,overrideFor} from './scenes.js'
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
// Each band follows one physical row, including wide keys and the ISO variants.
function thumbnail(light){
 const sample=tones(light)
 return model.rows.map((row,i)=>{
    const colors=row.map(([id])=>customColor(sample,id)+' '+(coords[id][0]*100).toFixed(1)+'%')
    return 'linear-gradient(90deg,'+colors.join(',')+') 0 '+i*100/(model.rows.length-1)+'%/100% '+(100/model.rows.length+1.5)+'% no-repeat'
 }).join(',')
}
function styleButtons(l,custom){
 const list=library()
 return stylesFor(finishIndex()).map(({ru,en,pattern,colors},i)=>{
   const name=t(ru,en)
   const saved=overrideFor(list,i)
   const colorsList=(pattern==='split'?[...colors.slice(1).reverse(),...colors]:colors).join(',')
   const background=saved?thumbnail(saved.light):pattern==='radial'?'radial-gradient(ellipse,'+colorsList+')':'linear-gradient('+
     (pattern==='vertical'?180:pattern==='diagonal'?125:90)+'deg,'+colorsList+')'
   const active=custom&&presetFor(l)===i
   const badge=saved?'<b title="'+t('Изменено','Edited')+'">'+icon('edit')+'</b>':''
   return '<button class="sceneBtn" data-scene="'+i+'" title="'+name+'" aria-pressed="'+active+'"><i style="background:'+background+'">'+badge+'</i><span>'+name+'</span></button>'
 }).join('')
}
export function stylesPanel(l,custom){
 const stops=colorStops(l),solid=l.pattern==='solid',grouped=l.pattern==='roles'
 const directionsList=['roles',...directions,'zone','solid',...(l.pattern==='wave'?['wave']:[])]
 return '<section class="panel card colorsPanel"><div class="title sceneHead">'+icon('spark')+'<h2>'+t('Сцены','Scenes')+'</h2>'+
   '<div class="spacer"></div><button class="textLink" id="myStyles">'+icon('folder')+t('Мои сцены','My scenes')+'</button>'+
   (custom?'<button class="textLink" id="saveStyle">'+icon('plus')+t('Сохранить как новую','Save as new')+'</button>':'')+'</div>'+
   (custom?'<div id="sceneActions" hidden></div>':'')+
   '<div class="scenes">'+styleButtons(l,custom)+'</div>'+
   '<div class="styleTools"><button class="textLink" id="generate">'+icon('refresh')+t('Подобрать цвета','Generate colors')+'</button></div>'+
   (custom?'<div class="paintLine"><select id="pattern" aria-label="'+t('Рисунок','Pattern')+'">'+directionsList.map(k=>'<option value="'+k+'" '+(l.pattern===k?'selected':'')+'>'+names[k]+'</option>').join('')+'</select>'+
    (grouped?'<button class="rolepalette" id="palette" title="'+paletteTitle()+'">'+finish()[3].map(c=>'<i style="background:'+c+'"></i>').join('')+'</button>':
    '<div class="stopRow">'+(solid?stops.slice(0,1):stops).map(chip).join('')+
    (l.pattern==='zone'?'<button class="paintChip" id="accent" style="--paint:'+l.accent+'" title="'+t('Цвет WASD','WASD color')+'"></button>':'')+
    (solid?'':'<button class="icon" id="removeStop" title="'+t('Убрать последний цвет','Remove last stop')+'" '+(stops.length===2?'disabled':'')+'>'+icon('minus')+'</button>'+
     '<button class="icon" id="addStop" title="'+t('Добавить цвет','Add stop')+'" '+(stops.length===5?'disabled':'')+'>'+icon('plus')+'</button>')+'</div>')+'</div>':
    '<p class="hint">'+t('Выбери стиль для поклавишной подсветки.','Choose a style for per-key lighting.')+'</p>')+'</section>'
}
export function paintTools(l,count){
 const title=t('Цвет выделения','Selection color')
 return '<div class="lightRange">'+fieldLabel('saturation',t('Насыщенность','Saturation'))+
   '<input type="range" min="0" max="150" value="'+l.saturation+'" id="saturation" style="--pct:'+l.saturation/1.5+'%"><output>'+l.saturation+'%</output></div>'+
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
 if(l.style!=null&&l.customScene==null)l.preset=l.style
 l.style=null
 l.stops=colors
}
function assignKeys(l,ids,c){
 pin(l,'brush',c)
 for(const id of ids)l.paint[id]=c
}
function chooseStyle(l,style,colors,pattern){
 delete l.preset
 delete l.customScene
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
    usePreset(v,+b.dataset.scene)
 }))
 if(l.mode!==21)return
 if(physical.every(i=>l.paint[i])){
    const hint=document.createElement('p')
    hint.className='hint'
    hint.textContent=t('Все клавиши окрашены вручную. Чтобы увидеть стиль, нажми «Сбросить цвета» → «Убрать окраску».','All keys are hand-painted. Choose Reset colors → Remove paint to see the style.')
    document.querySelector('.colorsPanel').append(hint)
 }
 $('saveStyle').onclick=()=>saveStyle(l,change)
 sceneActions(l,change,app.render)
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
 $('unpaint').disabled=!ids.some(i=>l.paint[i])
 $('unpaint').onclick=()=>change(v=>ids.forEach(i=>delete v.paint[i]))
 $('clearPaint').onclick=()=>{
    show(t('Сбросить цвета?','Reset colors?'),'undo',
     '<p>'+t('Убери ручную окраску, чтобы увидеть стиль на всех клавишах, или верни исходные цвета игровых групп.','Remove manual colors to reveal the style on all keys, or restore the original game group colors.')+'</p>'+
     '<div class="modalfoot"><button class="btn secondary" id="removePaint">'+t('Убрать окраску','Remove paint')+'</button><button class="btn primary" id="backRoles">'+t('По группам','By group')+'</button></div>')
    $('removePaint').disabled=!Object.keys(l.paint).length
    $('removePaint').onclick=()=>{close();change(v=>v.paint={})}
    $('backRoles').onclick=()=>{close();change(v=>{
       v.paint={};v.pattern='roles';v.saturation=100;v.style=null;v.stops=null
       delete v.customScene;delete v.preset
    })}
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


function sceneActions(l,change,render){
 const preset=presetFor(l),isBase=preset!=null
 const list=library()
 if(!isBase&&!list.some(item=>item.title&&item.title===l.customScene))return
 const item=isBase?{preset,finish:finishIndex()}:{title:l.customScene}
 const style=isBase?stylesFor(finishIndex())[preset]:null
 const name=isBase?t(style.ru,style.en):l.customScene
 const row=$('sceneActions')
 row.hidden=false
 row.innerHTML='<strong translate="no"></strong>'+
    '<button class="textLink" id="updateScene">'+icon('save')+t('Обновить сцену','Update scene')+'</button>'+
    (isBase?'<button class="textLink" id="resetScene">'+icon('undo')+t('К оригиналу','Restore original')+'</button>':'')
 row.firstChild.textContent=name
 row.firstChild.title=name
 const confirm=restore=>{
    const title=restore?t('Вернуть исходную сцену?','Restore the original scene?'):t('Обновить сцену?','Update scene?')
    const note=restore?
       t('Вернутся исходный градиент и яркость. Ручная окраска в этой сцене исчезнет. Свои сцены и сохранённые профили останутся без изменений.',
         'Restore the gradient and brightness and remove manual paint for this scene. Saved profiles and your other scenes stay unchanged.'):
       t('Новые цвета и рисунок заменят эту сцену в библиотеке. Сохранённые профили останутся без изменений.',
         'Replace this scene in your library with the current colors and painting. Saved profiles stay unchanged.')
    show(title,restore?'undo':'save','<p id="sceneLabel" translate="no"></p><p>'+note+'</p>'+
       (isBase?'<p>'+t('Только для этой модели и цвета корпуса.','Only for this model and case color.')+'</p>':'')+
       footer(restore?t('Восстановить','Restore'):t('Обновить','Update')))
    $('sceneLabel').textContent=name
    $('accept').onclick=()=>{
       if(!storeScene(item,restore?null:l))return
       close()
       if(restore)change(v=>usePreset(v,preset,true))
       render()
       toast(restore?t('Возвращена исходная сцена','Original scene restored'):t('Сцена обновлена','Scene updated'))
    }
 }
 $('updateScene').onclick=()=>confirm(false)
 if(isBase)$('resetScene').onclick=()=>confirm(true)
}
const personal=()=>library().filter(item=>item.title)
function saveStyle(l,change){
 show(t('Сохранить сцену','Save scene'),'save',
   '<label>'+t('Название сцены','Scene name')+'<input type="text" id="styleName" maxlength="36" autocomplete="off"></label>'+
   '<p>'+t('Сцена будет доступна в других профилях этой модели в текущем браузере.','The scene is available in other profiles of this model in this browser.')+'</p>'+
   '<p class="warn" id="styleError" role="alert"></p>'+footer(t('Сохранить сцену','Save scene')))
 const input=$('styleName')
 input.focus()
 input.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing)$('accept').click()}
 $('accept').onclick=()=>{
    const title=input.value.trim()
    if(!title||personal().some(item=>item.title.toLowerCase()===title.toLowerCase())){
       $('styleError').textContent=t('Введи новое название.','Enter a new name.');return
    }
    if(!storeScene({title},l))return
    close()
    change(v=>linkScene(v,{title}))
    toast(t('Сцена сохранена','Scene saved'))
 }
}
function openLibrary(change){
 const list=personal()
 show(t('Мои сцены','My scenes'),'folder','<div id="styleList"></div><p>'+
  t('Выбери сцену, измени цвета и нажми «Обновить сцену». Группы клавиш останутся от открытого профиля.','Choose a scene, edit the colors and click Update scene. Key groups stay with the current profile.')+'</p>')
 if(!list.length)$('styleList').textContent=t('Раскрась клавиши и нажми «Сохранить как новую».','Paint some keys and click Save as new.')
 for(const item of list){
    const row=document.createElement('div')
    row.className='row'
    const b=document.createElement('button')
    b.className='pickGroup'
    b.translate=false
    b.textContent=item.title
    const stripe=document.createElement('i')
    stripe.style.background=thumbnail(item.light)
    b.append(stripe)
    b.onclick=()=>{
       close()
       change(v=>applyScene(v,item))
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
          if(!storeScene({title:item.title},null))return
          if($('sceneActions')?.querySelector('strong')?.textContent===item.title&&!$('resetScene'))$('sceneActions').hidden=true
          openLibrary(change)
       }
    }
    row.append(b,x)
    $('styleList').append(row)
 }
}
