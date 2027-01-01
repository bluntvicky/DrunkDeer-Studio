import test from 'node:test'
import assert from 'node:assert/strict'
import {detect,filters} from '../site/js/cidoo.js'
import {report,match,identifyNative} from '../site/js/devices.js'
import {migrate} from '../site/js/storage.js'
import {mergeProfile} from '../site/js/profile-store.js'

class Via extends EventTarget {
 constructor(name='CIDOO V65 V3'){
   super()
   this.opened=true
   this.productName=name
   this.vendorId=0x320f;this.productId=0x5055
   const frame=[{reportId:0,items:[{reportCount:32,reportSize:8}]}]
   this.collections=[{...filters[0],inputReports:frame,outputReports:frame}]
   this.packets=[];this.version=9;this.mode=3;this.dim=178
   this.keys=new Map()
 }
 async sendReport(id,buf){
   assert.equal(id,0)
   assert.equal(buf.length,32)
   this.packets.push([...buf])
   const [cmd,arg,value,col,,code]=buf
   const key=[arg,value,col].join('/')
   const b=new Uint8Array(38)
   b.set(buf,2)
   switch(cmd){
     case 1:b[4]=this.version;break
     case 0x11:b[3]=3;break
     case 4:b[7]=this.keys.get(key)??(this.empty?0:20);break
     case 5:if(!this.ignore)this.keys.set(key,code);break
     case 8:
       if(this.unsupported)b[2]=0xff
       else if(this.bad)b[2]=0x07
       else b[4]=arg===0x81?this.mode:this.dim
       break
     case 7:if(arg===0x81)this.mode=value;else this.dim=value;break
     case 9:break
     default:assert.fail('unexpected command')
   }
   const e=new Event('inputreport')
   e.reportId=0
   e.data=new DataView(b.buffer,2,32)
   queueMicrotask(()=>this.dispatchEvent(e))
 }
 get writes(){return this.packets.filter(b=>[5,7,9].includes(b[0]))}
}
test('routing needs a precise collection, reports contain no serial, product string or keystrokes',()=>{
 const d=new Via('SECRET')
 d.serialNumber='SECRET'
 d.collections[0].secret='SECRET'
 assert.equal(match(d).brand,'CIDOO')
 assert.ok(!JSON.stringify(report(d)).includes('SECRET'))
 assert.equal(identifyNative([[0x320f,0x5055],[0x0416,0xb23c]]),'')
 d.collections[0].usage=2
 assert.equal(match(d),null)
 const dd={vendorId:0x352d,productId:9091,collections:[{usagePage:0xff00,usage:0}]}
 assert.ok(match(dd).editor)
 dd.collections[0].usagePage=0xff60
 assert.equal(match(dd),null)
})
test('unverified VIA names and malformed interfaces receive no commands',async()=>{
 for(const bad of [d=>d.productName='QK75',d=>d.opened=false,d=>d.collections.push(d.collections[0]),
  d=>d.collections[0].outputReports[0].items[0].reportCount=63,d=>d.collections[0].inputReports[0].reportId=1]){
   const d=new Via()
   bad(d)
   assert.equal(await detect(d),null)
   assert.equal(d.packets.length,0)
 }
})
test('VIA versions and empty keymaps fail closed, lighting rejection retains key mapping',async()=>{
 const v3=new Via();v3.version=11
 assert.equal(await detect(v3),null)
 const empty=new Via();empty.empty=true
 assert.equal(await detect(empty),null)
 const unsupported=new Via();unsupported.unsupported=true
 const driver=await detect(unsupported)
 assert.deepEqual(driver.effects,[])
 assert.equal(driver.applyLighting,undefined)
 assert.equal((await driver.readMap(0))[0],20)
 const bad=new Via();bad.bad=true
 await assert.rejects(detect(bad))
 for(const d of [v3,empty,unsupported,bad])assert.equal(d.writes.length,0)
})
test('same USB pair, different CIDOO layout and effect range, first open reads only',async()=>{
 const a=new Via(),b=new Via('CIDOO ABM066')
 const [v65,abm]=await Promise.all([detect(a),detect(b)])
 assert.notEqual(v65.id,abm.id)
 assert.equal(v65.effects.length,25)
 assert.equal(abm.effects.length,19)
 assert.notEqual(v65.keys.length,abm.keys.length)
 assert.deepEqual(v65.initialLight,{effect:'3',brightness:70})
 assert.equal(a.writes.length+b.writes.length,0)
 await assert.rejects(abm.applyLighting({effect:'19',brightness:75}))
 await v65.applyLighting({effect:'3',brightness:70})
 assert.equal(a.writes.length+b.writes.length,0)
 await v65.applyLighting({effect:'15',brightness:80})
 assert.deepEqual(a.writes.map(packet=>packet.slice(0,3)),[[7,129,15],[7,128,204],[9,0,0]])
 assert.equal(b.writes.length,0)
})
test('CIDOO assignment compares and verifies only the chosen key and expires stale sessions',async()=>{
 const d=new Via()
 const driver=await detect(d)
 for(const args of [[0,0,22,10],[3,0,20,10],[0,-1,20,10],[0,0,20,0xffff]])
   await assert.rejects(driver.assign(...args))
 assert.equal(d.writes.length,0)
 await driver.assign(1,0,20,30)
 assert.deepEqual(d.writes[0].slice(0,6),[5,1,1,0,0,30])
 assert.equal((await driver.readMap(1))[0],30)
 d.ignore=true
 await assert.rejects(driver.assign(1,0,30,31))
 const next=await detect(d)
 await assert.rejects(driver.assign(1,0,30,22))
 d.opened=false
 await assert.rejects(next.readMap(0))
 assert.equal(d.writes.length,2)
})
test('migration is once-only, independent of stable changes, opt-in and reversible on a full disk',()=>{
 class Store {
   getItem(k){return this[k]??null}
   setItem(k,v){this[k]=v}
   removeItem(k){delete this[k]}
 }
 const db=new Store()
 db['studio.a75.ansi.v1']='original';db['studio.rollback.75']='pending';db['games.75']='{"enabled":true,"hardware":true,"rules":[1]}'
 db.unrelated='secret'
 const copy={...db}
 db.setItem=function(k,v){if(k==='ks5:migrated')throw Error('Quota');this[k]=v}
 assert.throws(()=>migrate(db))
 delete db.setItem
 assert.deepEqual({...db},copy)
 migrate(db)
 assert.equal(db['ks5:studio.a75.ansi.v1'],'original')
 assert.deepEqual(JSON.parse(db['ks5:games.75']),{enabled:false,hardware:false,rules:[1]})
 assert.equal(db['ks5:studio.rollback.75'],undefined)
 assert.equal(db['ks5:unrelated'],undefined)
 db['ks5:studio.a75.ansi.v1']='ongoing'
 migrate(db)
 assert.equal(db['ks5:studio.a75.ansi.v1'],'ongoing')
 assert.equal(db['studio.a75.ansi.v1'],'original')
})

test('a stale preset cannot reset another edit or discard shared layout changes',()=>{
 const base={builtIns:{b2:{value:1.2}},user:[],sharedMap:null,caseIndex:1}
 const now={...base,builtIns:{b2:{value:1.4}},sharedMap:{enabled:true},caseIndex:2}
 const edit={id:'b3',profile:{value:1.5}}
 assert.equal(mergeProfile(base,now,{id:'b2',profile:null}),null)
 assert.equal(mergeProfile(base,now,{...edit,sharedMap:null}),null)
 assert.equal(mergeProfile(base,now,{...edit,caseIndex:1}),null)
 const merged=mergeProfile(base,now,edit)
 assert.deepEqual(merged,{...now,builtIns:{b2:{value:1.4},b3:{value:1.5}}})
 assert.equal(now.builtIns.b3,undefined)
})

test('stale rename, save and delete never replace or recreate a user profile',()=>{
 const entry={id:'u1',profile:{showname:'First'}}
 const renamed={id:'u1',profile:{showname:'Second'}}
 const base={user:[entry]},current={user:[renamed]}
 for(const change of [entry,{...entry,profile:null}]){
    assert.equal(mergeProfile(base,current,change),null)
    assert.equal(mergeProfile(base,{user:[]},change),null)
    assert.equal(mergeProfile({}, {},change),null)
 }
 assert.equal(mergeProfile(base,current,{...renamed,id:'u2',creating:true}),null)
 assert.deepEqual(mergeProfile(base,base,renamed).user,[renamed])
})
