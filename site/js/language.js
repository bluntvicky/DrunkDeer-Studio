import {storage as localStorage} from './storage.js'
import english from './english.js'
import chinese from './chinese.js'
const preferred=localStorage.getItem('dd31.lang')
export const lang=['zh','en'].includes(preferred)?preferred:'ru'
export const en=lang==='en'
const translations=lang==='zh'?chinese:english
export const t=(ru,eng)=>lang==='ru'?ru:en?eng:chinese[ru]??eng
export const translatedLabel=s=>lang==='ru'?s:translations[s]??s
// Translate visible strings without changing stored names, input values or API data.
if(lang!=='ru'){
 document.documentElement.lang=en?'en':'zh-CN'
 const dictionary=Object.keys(translations).filter(s=>s!==',').sort((a,b)=>b.length-a.length)
 const regex=new RegExp(dictionary.map(s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).join('|'),'gu')
 function render(s){
   if(!/[а-яё]/i.test(s))return s
   return s.replace(regex,match=>translations[match]).replace(/(\d),(\d)/g,'$1.$2')
 }
 function visit(node){
   if(node.nodeType===3){
      if(node.parentElement?.closest('#changeNotes,#custom,[translate=no],script,style,input,textarea'))return
      const next=render(node.data)
      if(next!==node.data)node.data=next
   }else if(node.nodeType===1){
      if(node.closest('[translate=no]'))return
      for(const name of ['title','placeholder','aria-label']){
        const old=node.getAttribute(name)
        if(old&&render(old)!==old)node.setAttribute(name,render(old))
      }
      for(const child of node.childNodes)visit(child)
   }
 }
 visit(document.documentElement)
 new MutationObserver(records=>{
   for(const r of records){
     if(r.type==='childList')r.addedNodes.forEach(visit)
     else visit(r.target)
   }
 }).observe(document.documentElement,{childList:true,subtree:true,characterData:true,attributes:true,attributeFilter:['title','aria-label','placeholder']})
}
