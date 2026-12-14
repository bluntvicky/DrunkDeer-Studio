import {$,toast} from './ui.js'
import {icon} from './art.js'
import {t} from './language.js'
import {model,label} from './keyboard.js'
import {finishIndex} from './themes.js'
import {customColor,tones} from './profile.js'
import {pickRGB} from './picker.js'

const base=[
 ['#eb480b','#ffa600','#f0cd62','#25bf85','#6264ff','#f44385'],
 ['#2e36ff','#a001fa','#fc1260','#ff6f00','#01d09d','#00beff'],
 ['#00c7ff','#442aff','#aa55ff','#00ff70','#ff285e','#ffc919'],
 ['#0089f7','#007862','#86dc14','#f72832','#ff9100','#c450f7'],
 ['#e00061','#8524db','#3858ff','#00d5c6','#ff745d','#fada45'],
 ['#00ddf6','#0745ed','#00c55e','#8600ff','#fa1e95','#ff9c00'],
 ['#00ae50','#41e513','#24cace','#5652ff','#ff5212','#ffd623']
]
export const inks=(l,n=finishIndex())=>l.palettes?.[n]??base[n]
export function useInk(l,color){
 l.brush=color
 if(!l.fixed.includes('brush'))l.fixed.push('brush')
}
export function editSlot(l,n,i,color){
 const palette=inks(l,n).slice()
 palette[i]=color
 l.palettes={...l.palettes,[n]:palette}
 useInk(l,color)
}
export function resetPalette(l,n){
 if(!l.palettes)return
 delete l.palettes[n]
 if(!Object.keys(l.palettes).length)delete l.palettes
}
export function applyStroke(l,keys,color){
 for(const id of keys){
    if(color==null)delete l.paint[id]
    else l.paint[id]=color
 }
}
let app,tool='pointer',stroke=null,slot=0,context=''
export const painting=()=>!!stroke
const tools={
 pointer:t('Выделить','Select'),brush:t('Кисть','Brush'),
 eraser:t('Ластик','Eraser'),dropper:t('Пипетка','Eyedropper')
}
const hints={
 pointer:t('Нажми на клавишу. Удерживай Ctrl для выбора нескольких.','Click a key. Hold Ctrl to select several.'),
 brush:t('Веди по клавишам, чтобы рисовать. Ctrl+Z отменит мазок.','Drag across keys to paint. Ctrl+Z undoes a stroke.'),
 eraser:t('Проведи по клавишам, чтобы вернуть цвет сцены.','Drag across keys to reveal the scene underneath.'),
 dropper:t('Нажми на клавишу, чтобы взять цвет для кисти.','Click a key to sample its color for the brush.')
}
const light=()=>tones(app.get().studio.light)
function choose(name){
 tool=name
 $('keyboard').dataset.paint=tool
 for(const b of $('paintBar').querySelectorAll('[data-tool]'))b.setAttribute('aria-pressed',b.dataset.tool===name)
 $('paintHint').textContent=hints[name]
 $('keyboard').setAttribute('aria-describedby',name==='pointer'?'multiHint':'paintHint')
}
export function resetPainting(){
 stroke=null;tool='pointer';slot=0;context=''
}
function setColor(fn){
 app.change(o=>fn(o.light))
 choose('brush')
}
function picker(l,i){
 const n=finishIndex(),edit=i!==null,color=edit?inks(l,n)[i]:l.brush
 const ids=app.selection()
 pickRGB({light:l,ids,initial:color,
   caption:edit?t('Цвет палитры №','Palette color #')+(i+1):t('Цвет кисти','Brush color'),
   context:ids.length?t('Пример на выделенных клавишах','Preview on selected keys'):t('Цвет кисти','Brush color'),
   action:edit?t('Сохранить цвет','Save color'):t('Выбрать цвет','Choose color'),
   update:(v,c)=>applyStroke(v,ids,c),
   accept:c=>setColor(v=>edit?editSlot(v,n,i,c):useInk(v,c))
 })
}
export function paintBar(l){
 const bar=$('paintBar'),board=$('keyboard')
 bar.hidden=!l
 if(!l){
    resetPainting()
    delete board.dataset.paint
    board.setAttribute('aria-describedby','multiHint')
    return
 }
 const next=[model.id,app.current(),finishIndex()].join('.')
 if(context!==next){resetPainting();context=next}
 const colors=inks(l),active=colors.indexOf(l.brush)
 if(active>=0&&colors[slot]!==l.brush)slot=active
 const edit=t('Изменить цвет №','Edit color #')+(slot+1)
 const rgb=t('Выбрать цвет кисти','Choose brush color')
 bar.innerHTML='<div class="paintRow"><div class="toolSet" role="group" aria-label="'+t('Инструменты','Tools')+'">'+
    Object.entries(tools).map(([id,title])=>'<button data-tool="'+id+'" title="'+hints[id]+'">'+icon(id)+title+'</button>').join('')+
    '</div><div class="inkSet"><button id="brushColor" title="'+rgb+'" aria-label="'+rgb+'"><i style="background:'+l.brush+'"></i>'+l.brush.toUpperCase()+'</button>'+
    '<div class="inkSlots">'+colors.map((c,i)=>'<button data-ink="'+c+'" title="'+c.toUpperCase()+'" aria-label="'+t('Цвет ','Color ')+(i+1)+' · '+c.toUpperCase()+'" aria-pressed="'+(slot===i&&l.brush===c)+'" style="background:'+c+'"></button>').join('')+'</div>'+
    '<button id="editInk" title="'+edit+'" aria-label="'+edit+'">'+icon('edit')+edit+'</button></div></div>'+
    '<div class="paintCaption"><span id="paintHint" role="status"></span><button class="textLink" id="resetPalette">'+icon('undo')+t('Вернуть базовые цвета','Reset palette')+'</button></div>'
 for(const b of bar.querySelectorAll('[data-tool]'))b.onclick=()=>choose(b.dataset.tool)
 bar.querySelectorAll('[data-ink]').forEach((b,i)=>b.onclick=()=>{
    slot=i
    setColor(v=>useInk(v,colors[i]))
 })
 $('brushColor').onclick=()=>picker(l,null)
 $('editInk').onclick=()=>picker(l,slot)
 $('resetPalette').disabled=!l.palettes?.[finishIndex()]
 $('resetPalette').onclick=()=>{
    app.change(o=>resetPalette(o.light,finishIndex()))
    toast(t('Палитра восстановлена. Рисунок сохранён.','Palette restored. Your painting is unchanged.'))
 }
 choose(tool)
}
function sample(id){
 const color=customColor(light(),id)
 setColor(v=>useInk(v,color))
 toast(label(id)+' · '+color.toUpperCase())
}
function mark(ids,active,combine){
 const changed=ids.filter(id=>(active.data.studio.light.paint[id]??null)!==active.color)
 if(!changed.length)return
 app.change(o=>{applyStroke(o.light,changed,active.color);o.light.enabled=true},combine)
}
function activeTool(){
 return !$('paintBar').hidden&&tool!=='pointer'
}
function start(){
 return {data:app.get(),color:tool==='eraser'?null:light().brush}
}
// Capture on the board so releasing in a gap or outside the last key ends the stroke.
export function initPainting(api){
 app=api
 const board=$('keyboard')
 const keyAt=e=>e.target.closest?.('.key')
 function end(e){
    if(!stroke||e.pointerId!=null&&e.pointerId!==stroke.pointer)return
    const id=stroke.pointer
    stroke=null
    if(board.hasPointerCapture(id))board.releasePointerCapture(id)
    app.end()
    app.render()
 }
 function move(e){
    if(!stroke||e.pointerId!==stroke.pointer)return
    if(stroke.data!==app.get()||!activeTool())return end(e)
    const keys=new Set()
    const {x,y}=stroke,dx=e.clientX-x,dy=e.clientY-y
    // Interpolate coalesced pointer events, including fast swipes over narrow keys.
    const steps=Math.min(256,Math.max(1,Math.ceil(Math.hypot(dx,dy)/7)))
    for(let i=1;i<=steps;i++){
       const b=document.elementFromPoint(x+dx*i/steps,y+dy*i/steps)?.closest('.key')
       if(b&&board.contains(b))keys.add(+b.dataset.id)
    }
    stroke.x=e.clientX;stroke.y=e.clientY
    mark([...keys],stroke,true)
 }
 board.addEventListener('pointerdown',e=>{
    if(!activeTool()||e.button!==0||!e.isPrimary||stroke||!keyAt(e))return
    e.preventDefault()
    const id=+keyAt(e).dataset.id
    if(tool==='dropper')return sample(id)
    app.end()
    stroke={...start(),pointer:e.pointerId,x:e.clientX,y:e.clientY}
    board.setPointerCapture(e.pointerId)
    mark([id],stroke,true)
 })
 board.addEventListener('pointermove',move)
 board.addEventListener('pointerup',e=>{move(e);end(e)})
 for(const name of ['pointercancel','lostpointercapture'])board.addEventListener(name,end)
 window.addEventListener('blur',end)
 board.addEventListener('click',e=>{
    if(!activeTool()||!keyAt(e))return
    e.stopPropagation()
    if(e.detail!==0)return
    const id=+keyAt(e).dataset.id
    if(tool==='dropper')sample(id)
    else mark([id],start(),false)
 },true)
}
