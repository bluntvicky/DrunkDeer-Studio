// Run npm test from the project folder. These checks use no USB devices.
import test from 'node:test'
import assert from 'node:assert/strict'
import {codec,legacyPairs} from '../site/js/protocol.js'
import {builtInProfiles} from '../site/js/builtins.js'
import {catalog} from '../site/js/catalog.js'
import {stylesFor,styleCount,hsv,fromHSV,saturate,isHex,interpolate,position,harmony,directions} from '../site/js/spectrum.js'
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

test('legacy 3.1 scenes retain their case palettes',async()=>{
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

test('16 distinct styles for each of the 7 cases, including unlit keys',()=>{
 assert.equal(styleCount,16)
 const all=new Set()
 for(let n=0;n<7;n++){
   const recipes=stylesFor(n)
   assert.equal(recipes.length,styleCount)
   for(const {colors,pattern} of recipes){
     assert(directions.includes(pattern))
     assert(colors.length>=2&&colors.length<=5&&colors.every(isHex))
     assert(colors.some(c=>hsv(c)[1]>.55))
     all.add(colors.join())
   }
   for(const value of [0,.3,.6,.999]){
     const colors=harmony(n,()=>value)
     assert(colors.length>=2&&colors.length<=5&&colors.every(isHex))
   }
   assert.equal(recipes[7].colors.at(-1),'#000000')
   assert.equal(recipes[10].colors[2],'#000000')
 }
 assert.equal(all.size,7*styleCount)
})
test('RGB picker round trips, neutral values and saturation',()=>{
 for(const swatch of ['#000000','#ffffff','#808080','#ff0000','#00ff00','#0000ff','#5432f1','#c30f97'])
    assert.equal(fromHSV(...hsv(swatch)),swatch)
 assert.equal(hsv('#555555',236)[0],236)
 assert.equal(saturate('#000000',150),'#000000')
 assert.equal(saturate('#ff0000',0),'#ffffff')
 assert.equal(saturate('#ff0000',150),'#ff0000')
 assert.equal(saturate('#014fba',100),'#014fba')
})
test('gradients preserve stops, interpolate both edges, and follow key position',()=>{
 const stops=['#000000','#ff0000','#00ff00','#0000ff','#ffffff']
 for(let n=2;n<=5;n++){
    const colors=stops.slice(0,n)
    for(let i=0;i<n;i++)assert.equal(interpolate(colors,i/(n-1)),colors[i])
    assert.equal(interpolate(colors,-1),colors[0])
    assert.equal(interpolate(colors,1.5),colors.at(-1))
 }
 assert.equal(interpolate(stops,.125),'#800000')
 assert.equal(position('vertical',.2,.9),.9)
 assert.equal(position('horizontal',.2,.9),.2)
 assert.equal(position('diagonal',0,1),.5)
 assert.equal(position('split',.25,1),position('split',.75,0))
 assert.equal(position('radial',.5,.5),0)
})
test('profile validation keeps old profiles and rejects malformed RGB layers',async()=>{
 globalThis.document={getElementById:()=>({addEventListener(){}})}
 globalThis.localStorage={getItem:()=>null}
 try{
   const {configure}=await import('../site/js/keyboard.js')
   const {optionsFor,readOptions,colorStops,customColor}=await import('../site/js/profile.js')
   configure(75)
   const profile=optionsFor(4),l=profile.light
   delete l.style;delete l.saturation;delete l.stops
   const old=readOptions(profile).light
   assert.equal(old.saturation,100)
   assert.deepEqual(colorStops(old),[l.a,l.b])
   for(const item of [{style:styleCount},{style:-1},{style:0,stops:[l.a,l.b]},{stops:{}},{stops:[l.a]},
     {stops:[l.a,'bad']},{stops:Array(6).fill(l.a)},{saturation:150.1},{saturation:-1},{pattern:'unsafe'}])
     assert.throws(()=>readOptions({...profile,light:{...l,...item}}))
   Object.assign(l,{style:0,saturation:75,pattern:'diagonal',paint:{44:'#010203'}})
   const stored=readOptions(profile).light
   assert.deepEqual(colorStops(stored,1),stylesFor(1)[0].colors)
   assert.notDeepEqual(colorStops(stored,1),colorStops(stored,2))
   assert.equal(customColor(stored,44,2),'#010203')
   const hand=readOptions({...profile,light:{...l,style:null,stops:['#fffef1','#123456']}}).light
   assert.deepEqual(colorStops(hand,1),colorStops(hand,3))
 }finally{delete globalThis.document;delete globalThis.localStorage}
})

test('all six built-ins save independently and restore only the selected preset on every layout',async()=>{
 globalThis.document={getElementById:()=>({addEventListener(){}})}
 globalThis.localStorage={getItem:()=>null}
 try{
   const kb=await import('../site/js/keyboard.js')
   const {tuneTemplates}=await import('../site/js/themes.js')
   const {optionsFor,readOptions}=await import('../site/js/profile.js')
   for(const model of catalog){
     kb.configure(model.id)
     tuneTemplates()
     for(const v of kb.factory)v.profile.studio=optionsFor(+v.id[1])
     const baseline=structuredClone(kb.factory)
     let disk
     const save=next=>{disk=structuredClone(next);return true}
     const validate=p=>({...structuredClone(p),studio:readOptions(p.studio)})
     const reload=()=>builtInProfiles(kb.factory,disk,validate,id=>assert.fail(id))
     let library=reload()
     assert.deepEqual(library.entries(),baseline)
     for(const {id,profile} of baseline){
       const draft=structuredClone(profile)
       draft.keys_array[44].action_point=.8
       draft.keys_array[44].downstroke=.1
       draft.studio.light.brightness=3
       assert.equal(library.write(id,draft,save),true)
     }
     library=reload()
     assert.equal(library.entries().length,6)
     for(const {id,profile} of library.entries()){
       assert(library.modified(id))
       assert.deepEqual(profile,disk[id])
       assert.equal(profile.keys_array[44].action_point,.8)
       assert.equal(profile.studio.light.brightness,3)
     }
     assert.equal(library.write('b4',null,()=>false),false)
     assert(library.modified('b4'))
     assert(library.write('b4',null,save))
     library=reload()
     assert.equal(library.modified('b4'),false)
     assert.deepEqual(library.entries().find(x=>x.id==='b4').profile,library.original('b4'))
     assert.equal(Object.keys(disk).length,5)
     const automatic=structuredClone(library.original('b3'))
     automatic.studio.light.a='#aaaaaa'
     assert(library.write('b3',automatic,save))
     assert.equal(library.modified('b3'),false)
     automatic.studio.light.fixed=['a']
     assert.equal(library.write('b3',automatic,()=>false),false)
     assert.equal(library.modified('b3'),false)
     assert(library.write('b3',automatic,save))
     assert(reload().modified('b3'))
     assert.deepEqual(kb.factory,baseline)
   }
 }finally{delete globalThis.document;delete globalThis.localStorage}
})
test('new defaults never overwrite an edited profile and corrupt entries are isolated',()=>{
 const make=(role,brightness)=>({showname:'test',keys_array:[],studio:{light:{role,brightness,fixed:[]}}})
 const factory=[{id:'b4',profile:make(4,8)},{id:'b2',profile:make(2,7)}]
 const invalid=[]
 const profiles=builtInProfiles(factory,{b4:make(4,3),b2:make(4,2)},structuredClone,id=>invalid.push(id))
 assert.deepEqual(invalid,['b2'])
 assert.equal(profiles.entries()[0].profile.studio.light.brightness,3)
 assert.equal(profiles.modified('b2'),false)
 assert.equal(profiles.write('u123',null,()=>true),false)
 assert(profiles.write('b4',null,()=>true))
 assert.equal(profiles.entries()[0].profile.studio.light.brightness,8)
})

test('the help example simulates two distinct activations without reading a device',async()=>{
 globalThis.localStorage={getItem:()=>null}
 try{
   const {sampleStroke}=await import('../site/js/examples.js')
   const moments=[0,850,870,1430,2500,3610,4900]
   assert.deepEqual(moments.map(ms=>sampleStroke(ms).active),[false,false,true,true,false,true,false])
   assert.deepEqual(moments.map(ms=>sampleStroke(ms,false).active),[false,false,true,true,true,true,false])
   assert.equal(sampleStroke(1430).depth,1.6)
   assert.equal(sampleStroke(2500).depth,1.1)
   assert.equal(sampleStroke(2500).limit.toFixed(1),'1.4')
   assert.equal(sampleStroke(5000).depth,0)
 }finally{delete globalThis.localStorage}
})

test('saved scenes stay separate across 19 layouts, case colors and profiles',async()=>{
 const saved=new Map()
 globalThis.document={getElementById:()=>({addEventListener(){}})}
 globalThis.localStorage={getItem:k=>saved.get(k)??null,setItem:(k,v)=>saved.set(k,v)}
 try{
   const keyboard=await import('../site/js/keyboard.js')
   const {optionsFor,readOptions,customAllowed}=await import('../site/js/profile.js')
   const {useFinish}=await import('../site/js/themes.js')
   const {library,applyScene,usePreset,storeScene,overrideFor}=await import('../site/js/scenes.js')
   for(const model of catalog){
     keyboard.configure(model.id)
     useFinish(1)
     assert.equal(library().length,0)
     assert.equal(customAllowed(),model.id!==650)
     if(!customAllowed())continue
     const profile=optionsFor(4),l=profile.light
     const [first,last]=[keyboard.physical[0],keyboard.physical.at(-1)]
     const item={preset:0,finish:1}
     usePreset(l,0)
     l.paint={[first]:'#000000',[last]:'#102abc'}
     l.palettes={1:Array(6).fill('#d50000')}
     l.brightness=3
     assert.ok(storeScene(item,l))
     assert.ok(storeScene({title:'Mine'},l))
     useFinish(2)
     assert.equal(overrideFor(library(),0),undefined)
     const next=optionsFor(3).light
     usePreset(next,0)
     assert.deepEqual(next.paint,{})
     useFinish(1)
     usePreset(next,0)
     assert.equal(next.role,3)
     assert.deepEqual(next.paint,l.paint)
     assert.equal(next.brightness,3)
     assert.deepEqual(next.palettes,l.palettes)
     next.paint[first]='#012345'
     assert.equal(overrideFor(library(),0).light.paint[first],'#000000')
     assert.ok(storeScene(item,null))
     usePreset(next,0,true)
     assert.deepEqual(next.paint,{})
     assert.equal(next.saturation,100)
     assert.equal(next.brightness,7)
     assert.equal(library().length,1)
     applyScene(next,library()[0])
     assert.equal(next.role,3)
     assert.deepEqual(next.paint,l.paint)
     assert.deepEqual(readOptions(profile).light.palettes,l.palettes)
     for(const invalid of [{preset:styleCount},{customScene:'x'.repeat(37)},{palettes:{1:['#ffffff']}},
         {palettes:{7:Array(6).fill('#00aa00')}},{palettes:{2:Array(6).fill('invalid')}}]){
       assert.throws(()=>readOptions({...profile,light:{...l,...invalid}}))
     }
   }
   useFinish(0)
 }finally{delete globalThis.document;delete globalThis.localStorage}
})

import {supportsRead,readFromDevice} from '../site/js/readback.js'

test('readout is restricted to matched identities and supported firmware',async()=>{
 for(const m of catalog){
   const info={model:m.id,sig:m.sig,fw:60,modern:m.modern}
   assert.equal(supportsRead(info,'sense'),[756,757,603].includes(m.id))
   for(const kind of ['rgb','effect']){
     assert.equal(supportsRead(info,kind),[756,757,603,600,651,652,653].includes(m.id))
     assert.equal(supportsRead({...info,sig:'11.4.1'},kind),false)
   }
   assert.equal(supportsRead(info,'write'),false)
   if(!supportsRead(info,'rgb')){
     let sent=false
     await assert.rejects(readFromDevice(info,'rgb',[0],()=>{sent=true}),/unsupported/)
     assert.equal(sent,false)
   }
 }
 for(const m of catalog.filter(m=>[756,757].includes(m.id))){
   const info={model:m.id,sig:m.sig,modern:true}
   assert.equal(supportsRead({...info,fw:32},'sense'),false)
   assert.equal(supportsRead({...info,fw:33},'sense'),true)
 }
})
const ddUltra={model:756,sig:'11.4.4',fw:55,modern:true}
test('threshold reads join five sections, skip unrelated replies and preserve 0.005 mm steps',async()=>{
 const ops=[]
 const values=await readFromDevice(ddUltra,'sense',[0,44,125],({packet,receive})=>{
   assert.equal(packet.length,63)
   assert.deepEqual([...packet.slice(0,2)],[253,7])
   const op=packet[2]
   ops.push(op)
   assert.equal(receive(Uint8Array.of(253,6,0)),undefined)
   for(const page of [4,2,1,1,0,3]){
      const buf=new Uint8Array(69).subarray(6)
      buf.set([253,7+op,page])
      for(let j=0;j<30;j++)new DataView(buf.buffer,buf.byteOffset).setUint16(3+2*j,op*40+page*30+j,true)
      const out=receive(buf)
      if(page===3)return out
      assert.equal(out,undefined)
   }
 })
 assert.deepEqual(ops,[1,3,4])
 assert.deepEqual(values[125],{action_point:.825,downstroke:1.225,upstroke:1.425})
 assert.deepEqual(Object.keys(values),['0','44','125'])
 await assert.rejects(readFromDevice(ddUltra,'sense',[1],({receive})=>receive(Uint8Array.of(253,8,2))),/invalid/)
 await assert.rejects(readFromDevice(ddUltra,'sense',[1],({receive})=>{
    const b=new Uint8Array(63);b.set([253,8,2]);receive(b);b[4]=1;receive(b)
 }),/invalid/)
})
test('LED snapshot and active effect use only bounded, read-only requests',async()=>{
 const calls=[]
 const ask=({packet,receive})=>{
    const [op,cmd,zero,cs,n,lo,hi]=packet,addr=lo+hi*256
    assert.equal(packet.length,63)
    assert.equal(op,85);assert.equal(zero,0)
    assert.ok(n<=55&&[4,5,222].includes(cmd))
    assert.ok(packet.slice(7).every(x=>x===0))
    assert.equal(cs,(n+lo+hi)&255)
    calls.push([cmd,addr])
    const b=new Uint8Array(63);b[0]=170
    if(cmd===4)b[8]=2
    if(cmd===5)b.set([4,8,2,1,0,0,120,240,255],16)
    if(cmd===222)for(let i=0;i<n;i++)b[i+8]=addr+i
    return receive(b)
 }
 const rgb=await readFromDevice(ddUltra,'rgb',[0,17,125],ask)
 assert.deepEqual(rgb,{0:'#000102',17:'#333435',125:'#777879'})
 assert.deepEqual(calls.splice(0),Array.from({length:8},(_,i)=>[222,i*48]))
 const fx=await readFromDevice(ddUltra,'effect',[0],ask)
 assert.deepEqual(fx,{slot:3,effectCode:4,brightness:8,speed:2,direction:1,color:'#78f0ff'})
 assert.deepEqual(calls,[[4,0],[5,128],[4,0]])
 await assert.rejects(readFromDevice(ddUltra,'rgb',[0],({receive})=>receive(Uint8Array.of(170,0))),/invalid/)
 let n=0
 await assert.rejects(readFromDevice(ddUltra,'effect',[0],q=>{
   const b=ask(q)
   if(++n===3)b[0]=1
   return b
 }),/invalid/)
})
