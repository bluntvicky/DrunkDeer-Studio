import test from 'node:test'
import assert from 'node:assert/strict'
import {codec,legacyPairs} from '../site/js/protocol.js'
import {catalog} from '../site/js/catalog.js'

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
