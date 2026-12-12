import test from 'node:test'
import assert from 'node:assert/strict'
import {codec,legacyPairs} from '../site/js/protocol.js'
import {catalog} from '../site/js/catalog.js'
import {trigger} from '../site/js/trigger.js'

test('all supported matrices have unique physical keys and three layers',()=>{
 assert.equal(catalog.length,19)
 for(const m of catalog){
   const positions=m.rows.flat().map(k=>k[0])
   assert.equal(new Set(positions).size,positions.length)
   assert(positions.includes(111)&&Math.max(...positions)<126)
   assert.equal(m.layers.length,3)
   assert(m.layers.every(a=>a.length===126))
 }
})
test('identity and sensor start/stop frames',()=>{
 for(const modern of [false,true]){
   const c=codec({modern})
   assert.deepEqual([...c.sendIdentityData().slice(0,3)],[160,2,0])
   for(const [f,v] of [[c.sendTrackingStartData,1],[c.sendTrackingStopData,0]]){
      const packet=f()
      assert.equal(packet.length,63)
      assert.deepEqual([...packet.slice(0,3)],[modern?253:182,3,v])
   }
 }
})
test('full travel map encodes the final slot without truncation',()=>{
 const keys=Array.from({length:126},()=>({action_point:.8,downstroke:.3,upstroke:.2}))
 keys[125].action_point=2
 for(const [modern,high,scale] of [[false,false,10],[false,true,100],[true,true,200]]){
   const c=codec({modern,high})
   const packet=c.sendActionPointData(keys,modern?4:2)
   assert.equal(packet.length,63)
   assert.equal(modern?new DataView(packet.buffer).getUint16(13,true):packet[11],scale*2)
   assert.equal(c.sendDownStokeData(keys,0)[modern?3:4],.3*scale)
 }
})
test('per-key color and legacy pair slots',()=>{
 const c=codec({})
 const rgb=c.sendTurboLedModeData(0,19,[239,'ff','80','0a'],7)
 assert.deepEqual([...rgb.slice(8,13)],[239,255,128,10,255])
 const map=Array.from({length:126},(_,id)=>({keyCmd:1,keyCode:id,keyType:1}))
 const out=legacyPairs([{mainKey:{value:40},triggerKey:{value:50},isRdtEnabled:true}],map)
 assert.equal(out.rtpSettings[0].keyCode,50)
 assert.equal(out.firstStepParams[40].keyType,4)
 assert.equal(map[40].keyType,1)
 assert.deepEqual([...c.sendRTPAuthorityDownloadData(1,12).slice(37,44)],[2,12,1,0,109,3,12])
 assert.equal(c.sendRemapKeyData(map,14,2)[60],165)
})


test('actuation follows AP and Rapid Trigger reversal distances',()=>{
 const k={action_point:.8,downstroke:.2,upstroke:.3}
 let sample
 for(const [depth,expected] of [[0,false],[.7,false],[.8,true],[1.6,true],[1.4,true],[1.3,false],[1.1,false],[1.2,false],[1.3,true],[.7,false],[.8,true]]){
   sample=trigger(sample,depth,k)
   assert.equal(sample.active,expected,'travel '+depth)
 }
 assert.equal(sample.peak,1.6)
 const changed=trigger(sample,1,{...k,action_point:1.2})
 assert.equal(changed.active,false)
 assert.equal(changed.peak,1)
})

test('normal actuation releases below AP and has no RT marker',()=>{
 const k={action_point:1.2,downstroke:0,upstroke:0}
 const down=trigger(null,1.2,k)
 assert.equal(down.active,true)
 assert.equal(down.limit,null)
 assert.equal(trigger(down,1.199,k).active,false)
})

test('each of the six scenes uses distinct colors across seven cases',async()=>{
 globalThis.localStorage={getItem:()=>null}
 try{
   const {finishes,sceneSet}=await import('../site/js/themes.js')
   assert.equal(finishes.length,7)
   for(let j=0;j<6;j++){
     const combinations=finishes.map((f,i)=>{
       const scene=sceneSet(i)[j].slice(1)
       assert.equal(scene.length,3)
       assert(scene.every(c=>f[3].includes(c)))
       return scene.join()
     })
     assert.equal(new Set(combinations).size,7)
   }
 }finally{delete globalThis.localStorage}
})

test('only saved finish preferences skip first connection, including explicit cream',async()=>{
 globalThis.localStorage={getItem:()=>null}
 try{
   const {storedFinish,finishes}=await import('../site/js/themes.js')
   assert.equal(storedFinish(null,undefined),null)
   assert.equal(storedFinish(null,0),null) // Browsing a profile writes the default index.
   for(const i of finishes.keys())assert.equal(storedFinish(String(i),0),i)
   assert.equal(storedFinish('0',4),0)
   assert.equal(storedFinish(null,3),3)
   for(const invalid of ['', ' ', '-1', '7', '1.2', 'NaN','null','false'])
     assert.equal(storedFinish(invalid,0),null)
 }finally{delete globalThis.localStorage}
})

test('removing built-in groups only changes shortcuts, across layouts and templates',async()=>{
 globalThis.localStorage={getItem:()=>null}
 try{
   const kb=await import('../site/js/keyboard.js')
   const {builtInGroups,visibleGroups,initialSelection,zones,zoneColor}=await import('../site/js/themes.js')
   for(const model of catalog){
     kb.configure(model.id)
     for(let role=0;role<6;role++){
       const studio={light:{role},groups:[{title:'Custom',keys:[111]}],hiddenGroups:[]}
       const groups=builtInGroups(role)
       const ids=groups.map(g=>g.id)
       assert.equal(new Set(ids).size,ids.length)
       assert(groups.every(g=>g.keys.length>0&&g.keys.every(key=>kb.physical.includes(key))))
       assert(groups.some(g=>g.quick&&g.id==='all'))
       const initial=initialSelection(studio)
       assert(initial.length>0)
       const tuning=zones(role),space=zoneColor(studio.light,111)
       for(const id of ids){
         studio.hiddenGroups=[id]
         assert.deepEqual(visibleGroups(studio).map(g=>g.id),ids.filter(k=>k!==id))
       }
       studio.hiddenGroups=ids
       assert.deepEqual(visibleGroups(studio),[])
       assert.deepEqual(initialSelection(studio),[])
       assert.deepEqual(zones(role),tuning)
       assert.equal(zoneColor(studio.light,111),space)
       studio.hiddenGroups=[]
       assert.deepEqual(visibleGroups(studio),groups)
       assert.deepEqual(initialSelection(studio),initial)
       assert.deepEqual(studio.groups,[{title:'Custom',keys:[111]}])
     }
   }
 }finally{delete globalThis.localStorage}
})
test('MOBA group visibility excludes hidden keys from initial selection',async()=>{
 globalThis.localStorage={getItem:()=>null}
 try{
   const kb=await import('../site/js/keyboard.js')
   const {visibleGroups,initialSelection}=await import('../site/js/themes.js')
   kb.configure(75)
   const profile={light:{role:4},hiddenGroups:['space-zxc']}
   assert.deepEqual(visibleGroups(profile).filter(g=>g.quick).map(g=>g.quick),['Все','QWER','D/F','1–6'])
   const selected=initialSelection(profile)
   assert(kb.indices('QWERDF').every(i=>selected.includes(i)))
   assert([111,...kb.indices('ZXC')].every(i=>!selected.includes(i)))
 }finally{delete globalThis.localStorage}
})

test('group edits stay local to each profile and reset independently on every layout',async()=>{
 globalThis.localStorage={getItem:()=>null}
 try{
   const kb=await import('../site/js/keyboard.js')
   const {builtInGroups,visibleGroups,initialSelection,zones,setGroupEdit,resetBuiltInGroups}=await import('../site/js/themes.js')
   for(const model of catalog){
     kb.configure(model.id)
     for(let role=0;role<6;role++){
       const custom=[{title:'Custom',keys:[111]}]
       const studio={light:{role},hiddenGroups:[],groupEdits:[],groups:structuredClone(custom)}
       const original=builtInGroups(role),tuning=zones(role)
       const target=tuning[0].id
       const group=()=>visibleGroups(studio).find(g=>g.id===target)
       const source=group()
       assert(setGroupEdit(studio,target,'Jump',[111]))
       assert.equal(group().title,'Jump')
       if(source.quick)assert.equal(group().quick,'Jump')
       assert.deepEqual(group().keys,[111])
       assert(initialSelection(studio).includes(111))
       assert.equal(initialSelection(studio).filter(k=>k===111).length,1)
       assert.deepEqual(zones(role),tuning)
       assert.deepEqual(builtInGroups(role),original)
       const second=original.find(g=>g.id!==target)
       assert(setGroupEdit(studio,second.id,'Other',second.keys))
       assert(setGroupEdit(studio,target,null,source.keys.slice().reverse()))
       assert.deepEqual(group(),source)
       assert.deepEqual(studio.groupEdits.map(g=>g.id),[second.id])
       studio.hiddenGroups=[target]
       resetBuiltInGroups(studio)
       assert.deepEqual(visibleGroups(studio),original)
       assert.deepEqual(studio.groups,custom)
     }
   }
 }finally{delete globalThis.localStorage}
})
test('invalid edits cannot replace an existing group',async()=>{
 globalThis.localStorage={getItem:()=>null}
 try{
   const kb=await import('../site/js/keyboard.js')
   const {setGroupEdit,visibleGroups}=await import('../site/js/themes.js')
   kb.configure(75)
   const studio={light:{role:4},hiddenGroups:[],groupEdits:[]}
   assert(setGroupEdit(studio,'qwer',null,[111]))
   const before=structuredClone(studio)
   assert.equal(visibleGroups(studio).find(g=>g.id==='qwer').quick,'QWER')
   for(const keys of [[],[-1],[111,111],['111'],null])assert(!setGroupEdit(studio,'qwer','New',keys))
   for(const title of [' ','x'.repeat(29),{},42])assert(!setGroupEdit(studio,'qwer',title,[44]))
   assert(!setGroupEdit(studio,'wasd','New',[44]))
   assert.deepEqual(studio,before)
 }finally{delete globalThis.localStorage}
})
