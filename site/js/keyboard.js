import {storage as localStorage} from './storage.js'
import {icon} from './art.js'
import {catalog} from './catalog.js'
const names=['База 2 мм','Печать','Баланс','Шутеры','MOBA','Ритм DFJK']
export let model,physical,letters,groups,labels,factory,coords
export const label=id=>labels[id]||'—'
export const indices=str=>Array.from(str,l=>letters.find(i=>label(i)===l)).filter(Number.isInteger)
export const physicalLetter=i=>'QWERTYUIOP'[i-43]||'ASDFGHJKL'[i-64]||'ZXCVBNM'[i-86]||({73:'Semicolon'}[i])
export const eventCode=i=>({73:'Semicolon',111:'Space',84:'ShiftLeft',105:'ControlLeft',107:'AltLeft',42:'Tab'}[i]||(i>=22&&i<=31?'Digit'+(i-21)%10:letters.includes(i)?'Key'+physicalLetter(i):null))
const arrows={left:'←',right:'→',up:'↑',down:'↓'}
export const fullName=m=>m.name+' · '+m.layout
// Backup validation is synchronous. Run the existing model-specific decoders
// without switching the visible editor, rebuilding its DOM or touching USB.
export function checkLayout(id,check){
 if(!catalog.some(m=>m.id===id))throw Error('Unknown layout')
 const previous=[model,physical,letters,groups,labels,factory,coords]
 try{
    configure(id)
    check(factory.find(p=>p.id==='b0').profile)
 }finally{
    [model,physical,letters,groups,labels,factory,coords]=previous
 }
}
export function configure(id){
 model=catalog.find(x=>x.id===+id)||catalog[0]
 labels={};coords={}
 for(const row of model.rows)for(const [i,name,cls] of row){
    let text=arrows[cls]||name.split(' ')[0]
    if(i===111)text='Пробел'
    if(i===21&&text.startsWith('`'))text='`'
    if(i===32&&text==='ˉ')text='−'
    if(i===57&&model.layout.startsWith('ISO'))text='PgUp'
    if(i===78&&model.layout.startsWith('ISO'))text='PgDn'
    if(i===14&&text==='Supper')text='Suppr'
    if(i===63&&text==='⇩')text='Caps'
    if(i===22&&model.id===753)text='1'
    labels[i]=text
 }
 physical=model.rows.flat().map(k=>k[0])
 letters=physical.filter(i=>/^[A-Z]$/.test(label(i))&&((i>=43&&i<=52)||(i>=64&&i<=73)||(i>=86&&i<=92)))
 groups=[
   {id:'all',title:'Все',keys:physical},
   {id:'letters',title:'Буквы',keys:letters},
   {id:'digits',title:'Цифры',keys:physical.filter(i=>i>=22&&i<=31)},
   {id:'wasd',title:'WASD',keys:indices('WASD')}
 ]
 const arrowIds=model.rows.flat().filter(k=>arrows[k[2]]).map(k=>k[0])
 if(arrowIds.length)groups.push({id:'arrows',title:'Стрелки',keys:arrowIds})
 factory=[2,3,1,4,5,0].map(n=>{
    const profile={storagename:model.prefix+'1',showname:names[n],
      keys_array:model.keys.map(keyname=>({keyname,action_point:2,downstroke:0,upstroke:0}))}
    return {id:'b'+n,profile,art:['layers','keyboard','balance','target','swords','sound'][n]}
 })
}
export function identify(signature){
 const sig=({'11.1.1':'11.4.1','15.1.1':'11.2.1'})[signature]||signature
 return catalog.filter(m=>m.sig===sig)
}
export function buildBoard(select,board=document.getElementById('keyboard')){
 const buttons=new Map()
 board.replaceChildren()
 const rows=model.rows,iso=model.layout.startsWith('ISO'),jp=model.id===755,knob=rows.length===6&&model.name.startsWith('A')
 const wide=rows.length===6,mini=model.id===603,compact=rows.length===5&&rows[0].length===14
 const unit=wide?16.35:compact?15:16
 board.style.setProperty('--unit','calc(100cqw / '+unit+')')
 board.classList.toggle('compact',!wide)
 for(const [j,row] of rows.entries()){
   const line=document.createElement('div')
   const fn=wide&&j===0,last=j===rows.length-1
   line.className='keyrow row'+j
   const placements=row.map(([id,n,c],idx)=>{
     const sizes={backspace:jp?1:2,tab:1.5,key_line:1.5,caps:1.75,enter:iso||jp?1.25:2.25,l_shift:iso?1.25:2.25,r_shift:compact&&!mini?2.75:mini?1:jp?1:1.75,l_ctrl:1.25,l_alt:1.25,win:1.25,Spacer:6.25}
     let u=sizes[c]||1,gap=0
     if(id===111)u=mini?6.25:jp?4.75:6.25
     if(fn&&knob&&[1,5,9,13].includes(idx))gap=.25
     if(fn&&!knob&&[1,5,9,13].includes(idx))gap=.0875
     if(wide&&!fn&&!last&&idx===row.length-1)gap=.35
     if(wide&&c==='up'){gap=.16}
     if(wide&&c==='left')gap=.18
     if((iso||jp)&&id===57)gap+=1.5
     if(compact&&!mini&&last&&idx>3)u=1.25
     if(c==='key_line'&&(iso||jp))u=1
     if(c==='up'&&wide)u=1
     return {id,c,u,gap}
   })
   const target=unit-(knob&&fn?1.35:0)
   let spare=target-placements.reduce((n,k)=>n+k.u+k.gap,0)
   const pad=placements.find(k=>k.id===111)||placements.find(k=>k.c==='r_shift')||placements.find(k=>k.c==='enter')
   if(pad&&pad.u+spare>=.94&&Math.abs(spare)<2.5)pad.u+=spare
   const zoom=target/placements.reduce((n,k)=>n+k.u+k.gap,0)
   let position=0
   for(const {id,c,u,gap} of placements){
     const key=document.createElement('button')
     key.className='key';key.dataset.id=id
     key.style.setProperty('--u',u*zoom)
     if(gap)key.style.setProperty('--gap',gap*zoom)
     if(board.id==='keyboard')coords[id]=[(position+(gap+u/2)*zoom)/unit,j/(rows.length-1)]
     position+=(gap+u)*zoom
     if(c==='enter'||id===0)key.classList.add('espresso')
     else if((fn&&['F5','F6','F7','F8'].includes(label(id)))||(!fn&&c&&c!=='Spacer'&&c!=='key_line'&&c!=='key-line2')||label(id).length>2&&id!==111&&!/^F\d+$/.test(label(id)))key.classList.add('sand')
     if((iso||jp)&&c==='enter')key.classList.add('tallEnter')
     if(label(id).length>1)key.classList.add('small')
     const span=document.createElement('span')
     const sym=arrows[c]?c:c==='backspace'?'backspace':id===106?'win':label(id)==='Menu'?'menu':null
     if(sym)span.innerHTML=icon(sym)
     else if(id===111)span.innerHTML='<i class="spaceLine"></i>'
     else span.textContent=label(id)
     key.append(span,document.createElement('em'),document.createElement('small'))
     key.onclick=e=>select(id,e)
     line.append(key);buttons.set(id,key)
   }
   if(fn&&knob)line.insertAdjacentHTML('beforeend','<div class="knob" title="Регулятор"><div></div></div>')
   board.append(line)
 }
 return (selected,profile)=>{
   for(const [id,key] of buttons){
     key.setAttribute('aria-pressed',selected.has(id))
     if(!profile){
       key.setAttribute('aria-label',label(id))
       key.title=label(id)
       continue
     }
     const ap=profile.keys_array[id].action_point.toFixed(1).replace('.',',')
     key.setAttribute('aria-label',label(id)+', '+ap+' мм')
     key.title=label(id)+' · '+ap+' мм'
     key.querySelector('em').textContent=ap
     key.querySelector('small').textContent=''
   }
 }
}
configure(localStorage.getItem('studio.model')||75)
