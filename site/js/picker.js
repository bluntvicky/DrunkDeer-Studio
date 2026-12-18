import {storage as localStorage} from './storage.js'
import {$,show,close,copy,safeSave,clamp} from './ui.js'
import {icon} from './art.js'
import {t} from './language.js'
import {buildBoard,model,fullName,label} from './keyboard.js'
import {finish} from './themes.js'
import {customColor} from './profile.js'
import {previewLight,syncStatus} from './live.js'
import {hsv,fromHSV,rgb,hex,isHex} from './spectrum.js'

const storeKey=name=>'studio.rgb.'+name
function read(name){
 try{return JSON.parse(localStorage.getItem(storeKey(name))||'[]').filter(isHex).slice(0,12)}catch{return []}
}
function save(name,colors){
 return safeSave(storeKey(name),JSON.stringify(colors.slice(0,12)))
}
export function remember(color){
 save('recent',[color,...read('recent').filter(c=>c!==color)])
}
const range=(id,title,max)=>'<label for="'+id+'">'+title+'<input id="'+id+'" type="range" min="0" max="'+max+'"><output></output></label>'
const channel=(name,max)=>'<label>'+name+'<input autocomplete="off" type="text" spellcheck="false" id="rgb'+name+'" maxlength="'+max+'" '+(max===3?'inputmode="numeric"':'')+'></label>'

// Dragging updates only a temporary RGB map. Closing, including Escape, discards
// that map. The caller commits the final value in a single undoable edit.
export function pickRGB({light,ids,caption,initial,update,accept,context,action}){
 let color=initial.toLowerCase(),[h,s,v]=hsv(color)
 let frame=0,activePointer=null,dirty=false
 const old=Object.fromEntries([...$('keyboard').querySelectorAll('.key')].map(k=>[k.dataset.id,k.style.getPropertyValue('--led')]))
 const mixed=ids.some(id=>old[id]!==initial)
 const before=t('Было','Before')+(mixed?' · '+label(ids[0]):''),after=t('Сейчас','Now')
 show(caption,'sun',
  '<div id="rgbEditor">'+
  '<div class="pickerPreview"><div id="rgbBoard" class="keyboard personal glow" role="group"></div></div>'+
  '<div class="pipetteHint">'+icon('dropper')+t('Нажми на клавишу на схеме, чтобы взять её цвет.','Click any key above to sample its color.')+'<span id="rgbStatus"></span></div>'+
  '<div class="rgbControls"><div class="rgbLeft">'+
   '<div id="rgbPlane" role="group" aria-label="'+t('Насыщенность и яркость','Saturation and value')+'"><i></i></div>'+
   '<div class="rgbRanges">'+range('rgbHue',t('Оттенок','Hue'),360)+range('rgbSat',t('Насыщенность','Saturation'),100)+range('rgbVal',t('Яркость','Value'),100)+'</div></div>'+
   '<div class="rgbRight"><div class="compareRGB"><button id="rgbBefore"><i></i>'+before+'</button><span><i id="rgbNow"></i>'+after+'</span><button class="icon" id="rgbStar">'+icon('star')+'</button></div>'+
   '<div class="rgbFields">'+channel('HEX',7)+['R','G','B'].map(k=>channel(k,3)).join('')+'</div>'+
   '<div id="rgbError" class="warn" role="alert" hidden>'+t('Введи 6 цифр HEX или RGB от 0 до 255.','Use six hex digits or RGB values from 0 to 255.')+'</div>'+
   '<div class="rgbHistory">'+t('Избранное','Favorites')+'<div id="favorites"></div></div>'+
   '<div class="rgbHistory">'+t('Недавние','Recent')+'<div id="recent"></div></div></div></div>'+
  '<div class="modalfoot"><span class="rgbContext"></span><button class="btn secondary" data-close>'+t('Отмена','Cancel')+'</button>'+
  '<button class="btn primary" id="rgbApply">'+(action||t('Применить цвет','Apply color'))+'</button></div></div>',
  ()=>{
    cancelAnimationFrame(frame)
    if(dirty){
      previewLight(null)
      for(const key of $('keyboard').querySelectorAll('.key'))key.style.setProperty('--led',old[key.dataset.id])
    }
    $('rgbEditor')?.remove()
  })
 const root=$('rgbEditor'),plane=$('rgbPlane'),board=$('rgbBoard')
 board.style.setProperty('--case',finish()[1])
 board.setAttribute('aria-label',fullName(model))
 const keySet=new Set(ids)
 root.querySelector('.rgbContext').textContent=context||(ids.length?
    t('Выбрано ','Selected ')+ids.length+' · '+ids.slice(0,5).map(label).join(' ')+(ids.length>5?' …':''):
    t('Цвета стиля','Style colors'))
 let shown=light
 const paint=buildBoard(id=>choose(customColor(shown,id)),board)
 paint(keySet)
 const keys=[...board.querySelectorAll('.key')],main=[...$('keyboard').querySelectorAll('.key')]
 function render(light){
   shown=light
   keys.forEach((key,i)=>{
     const value=customColor(light,+key.dataset.id)
     key.style.setProperty('--led',value)
     key.style.setProperty('--power',Math.round(100*light.brightness/9)+'%')
     main[i].style.setProperty('--led',value)
   })
 }
 function preview(){
   frame=0
   const draft=copy(light)
   update(draft,color)
   render(draft)
   previewLight(draft)
 }
 const fields=['HEX','R','G','B'].map(name=>$('rgb'+name))
 const ranges=[$('rgbHue'),$('rgbSat'),$('rgbVal')]
 const validate=ok=>{
    $('rgbApply').disabled=!ok
    $('rgbError').hidden=ok
 }
 function star(){
   const on=read('favorites').includes(color)
   $('rgbStar').setAttribute('aria-pressed',String(on))
   $('rgbStar').title=on?t('Убрать из избранного','Remove from favorites'):t('В избранное','Add to favorites')
   $('rgbStar').setAttribute('aria-label',$('rgbStar').title)
 }
 function history(name){
   const list=$(name)
   list.replaceChildren()
   for(const c of read(name)){
     const b=document.createElement('button')
     b.title=c.toUpperCase()
     b.setAttribute('aria-label',b.title)
     b.style.background=c
     b.onclick=()=>choose(c)
     list.append(b)
   }
   if(!list.children.length)list.textContent=name==='favorites'?t('Нажми звезду для добавления','Use the star to add a color'):t('Пока пусто','No recent colors')
 }
 function sync(skip=null,changed=true){
   validate(true)
   root.style.setProperty('--pure',fromHSV(h,1,1))
   root.style.setProperty('--shade',fromHSV(h,s,1))
   plane.firstChild.style.left=(100*s)+'%'
   plane.firstChild.style.top=(100-100*v)+'%'
   $('rgbNow').style.background=color
   const values=[color.toUpperCase(),...rgb(color)]
   fields.forEach((el,i)=>{if(el!==skip)el.value=values[i]})
   const sliders=[h,s*100,v*100]
   ranges.forEach((el,i)=>{
     el.value=Math.round(sliders[i])
     el.nextElementSibling.textContent=el.value+(i?'%':'°')
   })
   star()
   if(changed){
      dirty=true
      if(!frame)frame=requestAnimationFrame(preview)
   }
 }
 function choose(c,skip){
   color=c.toLowerCase()
   const vec=hsv(color,h)
   h=vec[0];s=vec[1];v=vec[2]
   sync(skip)
 }
 function slide(){
   color=fromHSV(h,s,v)
   sync()
 }
 ranges.forEach((el,i)=>el.oninput=()=>{
    if(i===0)h=+el.value
    if(i===1)s=+el.value/100
    if(i===2)v=+el.value/100
    slide()
 })
 function point(e){
   const rect=plane.getBoundingClientRect()
   s=clamp((e.clientX-rect.left)/rect.width,0,1)
   v=1-clamp((e.clientY-rect.top)/rect.height,0,1)
   slide()
 }
 plane.onpointerdown=e=>{
    if(e.button!==0||activePointer!==null)return
    activePointer=e.pointerId
    plane.setPointerCapture(activePointer)
    point(e)
 }
 plane.onpointermove=e=>{if(activePointer===e.pointerId)point(e)}
 plane.onlostpointercapture=()=>{activePointer=null}
 fields.forEach((el,i)=>{
    el.onfocus=()=>el.select()
    el.oninput=()=>{
       const value=el.value.trim()
       if(!i){
          const c=value.startsWith('#')?value:'#'+value
          if(!isHex(c))return validate(false)
          choose(c,el)
       }else{
          const values=fields.slice(1).map(f=>f.value)
          if(values.some(x=>!/^\d{1,3}$/.test(x)||+x>255))return validate(false)
          choose(hex(values.map(Number)),el)
       }
    }
    el.onkeydown=e=>{if(e.key==='Enter')$('rgbApply').click()}
 })
 $('rgbBefore').firstChild.style.background=initial
 $('rgbBefore').onclick=()=>choose(initial)
 $('rgbStar').onclick=()=>{
    const favorites=read('favorites')
    if(!save('favorites',favorites.includes(color)?favorites.filter(c=>c!==color):[color,...favorites]))return
    history('favorites');star()
 }
 $('rgbApply').onclick=()=>{
    close()
    remember(color)
    accept(color)
 }
 history('recent');history('favorites')
 sync(null,false)
 render(light)
 syncStatus()
}
