// Feed the Rust parity test with the editor's actual saved profile -> USB
// plan, without a browser or physical keyboard.
const node={classList:{toggle(){}},addEventListener(){},querySelector(){return node}}
globalThis.document={getElementById:()=>node,querySelector:()=>node}
globalThis.window=node
let variant
globalThis.localStorage={getItem:k=>k.endsWith('current_iso')?String(variant):null,setItem(){}}
const {catalog}=await import('../site/js/catalog.js')
const kb=await import('../site/js/keyboard.js')
const {optionsFor,modes}=await import('../site/js/profile.js')
const {trayPlan}=await import('../site/js/tray.js')
const {plan}=await import('../site/js/usb.js')
const {tuneTemplates}=await import('../site/js/themes.js')
for(const m of catalog){
 variant=m.id
 kb.configure(m.id)
 tuneTemplates()
 const entry=kb.factory.find(e=>e.id==='b4')
 const p=entry.profile
 p.studio=optionsFor(4)
 p.caseIndex=1
 const app={saved:()=>p,entries:()=>[entry],current:()=>entry.id}
 const rules=[{name:'dota2.exe',profile:entry.id}]
 const config={hold:true,restore:true,rules}
 for(const fw of new Set([m.minimum,Math.max(35,m.minimum)])){
   const info={sig:m.sig,model:m.id,fw,firmware:[fw%10,Math.floor(fw/10)],product:9091,
     modern:m.modern,iso:m.sig==='11.4.2',high:fw>=m.high,rt:false}
   for(const effect of modes()){
      Object.assign(p.studio.light,{mode:effect.num,pattern:'solid',color:3})
      const native=trayPlan(app,config,{info},-1,null)
      const reports=plan(p,info,{sense:true,light:true}).packets.map(p=>Array.from(p))
      console.log(JSON.stringify({native,reports}))
   }
 }
}
