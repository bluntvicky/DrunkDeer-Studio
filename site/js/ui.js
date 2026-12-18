import {storage as localStorage} from './storage.js'
import {icon} from './art.js'
export const $=id=>document.getElementById(id)
export const mm=v=>document.documentElement.lang==='ru'?v.toFixed(1).replace('.',','):v.toFixed(1)
export const copy=obj=>JSON.parse(JSON.stringify(obj))
export const clamp=(n,lo,hi)=>Math.min(hi,Math.max(lo,n))
export const round=v=>Math.round(v*10)/10
export const modal=$('modal')
let timer,cleanup,locked=false
export function toast(text,ms=3600){
 document.dispatchEvent(new CustomEvent('studio-notice',{detail:text}))
 clearTimeout(timer)
 $('toast').textContent=text
 $('toast').classList.add('show')
 timer=setTimeout(()=>$('toast').classList.remove('show'),ms)
}
export function close(){
 if(locked)return
 if(cleanup){cleanup();cleanup=null}
 if(modal.open)modal.close()
}
// Keep a confirmed operation modal while it finishes writing to the device.
export async function finishDialog(action){
 const heading=$('modalHeading')
 locked=true
 modal.querySelectorAll('button').forEach(button=>button.disabled=true)
 try{await action()}finally{
   if(heading===$('modalHeading')){locked=false;close()}
 }
}
export function show(title,art,markup,onClose,lock=false){
 if(cleanup)cleanup()
 cleanup=onClose
 locked=lock
 $('modalBody').innerHTML='<div class="modalhead">'+icon(art)+'<h2 id="modalHeading"></h2>'+(lock?'':'<button class="icon" data-close aria-label="Закрыть">'+icon('x')+'</button>')+'</div>'+markup
 $('modalHeading').textContent=title
 document.querySelectorAll('[data-close]').forEach(b=>b.onclick=close)
 if(!modal.open)modal.showModal()
 modal.scrollTop=0
}
modal.addEventListener('cancel',e=>{e.preventDefault();close()})
modal.addEventListener('click',e=>{if(e.target===modal)close()})
export function footer(label,btn='accept'){
 return '<div class="modalfoot"><button class="btn secondary" data-close>Отмена</button><button class="btn primary" id="'+btn+'">'+label+'</button></div>'
}
export function message(title,txt){
 show(title,'info','<p id="msg"></p><div class="modalfoot"><button class="btn dark" data-close>Понятно</button></div>')
 $('msg').textContent=txt
}
export function safeSave(k,v){
 try{localStorage.setItem(k,v);return true}catch{
   toast('Браузер не смог сохранить изменения. Экспортируйте профиль в файл.',6500)
   return false
 }
}
