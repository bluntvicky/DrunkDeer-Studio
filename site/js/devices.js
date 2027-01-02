import {filters as deer} from './protocol.js'
import {zet,cidoo,darkproject} from './filters.js'

// An adapter is selected only when exactly one vendor collection qualifies.
// The adapter must independently verify model, firmware and report format.
export const adapters=[
 {brand:'DrunkDeer',filters:deer,editor:true},
 {brand:'ZET / ARDOR',filters:zet,detect:async (d,onFailure)=>(await import('./zet.js')).detect(d,onFailure)},
 {brand:'CIDOO',filters:cidoo,detect:async d=>(await import('./cidoo.js')).detect(d)},
 {brand:'Dark Project',filters:darkproject,detect:async d=>(await import('./darkproject.js')).detect(d)}
]
export const filters=adapters.flatMap(adapter=>adapter.filters)
const pair=(f,d)=>f.vendorId===d.vendorId&&f.productId===d.productId
export function match(d){
 const matches=adapters.filter(a=>a.filters.some(f=>pair(f,d)&&d.collections?.some(c=>
   c.usagePage===f.usagePage&&(f.usage===undefined||f.usage===c.usage))))
 return matches.length===1?matches[0]:null
}
export function identifyNative(list){
 const brands=new Set()
 for(const [vendorId,productId] of list){
   for(const a of adapters)if(a.filters.some(f=>pair(f,{vendorId,productId})))brands.add(a.brand)
 }
 return brands.size===1?[...brands][0]:''
}
const hex=n=>'0x'+(Number(n)&65535).toString(16).padStart(4,'0').toUpperCase()
export function report(d){
 // No raw device descriptors, names, report bytes, serials or computer details.
 return {vendor:hex(d.vendorId),product:hex(d.productId),collections:(d.collections||[]).slice(0,16).map(c=>{
   const info=list=>list?.slice(0,16).map(r=>[r.reportId,r.items?.reduce((s,i)=>s+i.reportSize*i.reportCount,0)??0])||[]
   return {page:hex(c.usagePage),usage:hex(c.usage),input:info(c.inputReports),output:info(c.outputReports),feature:info(c.featureReports)}
 })}
}
export async function acquire(){
 if(!navigator.locks)return ()=>{}
 return new Promise((ok,fail)=>{
   navigator.locks.request('drunkdeer-studio-device',{ifAvailable:true},lock=>{
     if(!lock){ok(null);return}
     return new Promise(release=>ok(release))
   }).catch(fail)
 })
}
