import test from 'node:test'
import assert from 'node:assert/strict'
import {detect,filters} from '../site/js/darkproject.js'

// Feature-report emulators only. No WebHID access or keyboard data required.
function transport(name,pid) {
  const one = [0x1513,0x1514].includes(pid)
  const reportId = one?0:7, size = one?520:255
  const device = {
    opened:true, productName:name, productId:pid, vendorId:one?0x1a2c:0x342d,
    collections:[{usagePage:one?0xff00:0xff01,usage:one?2:1,featureReports:[
      {reportId,items:[{reportSize:8,reportCount:size}]}
    ]}],
    sent:[],writes:[],
    async sendFeatureReport(id,b) {
      assert.equal(id,reportId)
      assert.equal(b.length,size)
      this.sent.push(b.slice())
      const op = b[one?6:0]
      if (op<128) {
        this.writes.push(b.slice())
        if (!this.ignore) this.write(b)
      }
    },
    async receiveFeatureReport(id) {
      assert.equal(id,reportId)
      const request = this.sent.at(-1), body = this.reply(request.slice())
      const offset = one && !this.prefix?0:1
      const frame = new Uint8Array(11+offset+size)
      frame[4]=reportId
      frame.set(body,4+offset)
      const response = new DataView(frame.buffer,4,size+offset)
      return this.corrupt?.(response,request)??response
    }
  }
  return device
}

function alu(name='DPKB_BUSHIDO_87_ANSI',pid=0xe40f) {
  const d = transport(name,pid)
  d.active=2
  d.profile=new Uint8Array(255)
  d.profile.set([0x82,2])
  d.profile[7]=3
  d.profile[8]=5
  d.profile[14]=4
  d.profile[23]=4
  d.profile[51]=2
  d.profile[58]=0x12
  d.profile[66]=0x34
  d.profile[74]=0x56
  d.profile[82]=8
  d.profile[85]=12
  d.profile[254]=0x5a
  d.slots=Array.from({length:5},(_,i)=>new Uint8Array(384).fill(i+1))
  d.maps=[1,2].map(n=>{
    const b = new Uint8Array(255)
    b.set([0x83,2,n])
    b[7]=41
    b[103]=1
    b[7+8]=n===1?20:21
    b[103+8]=1
    b[7+6]=1
    b[103+6]=3
    b[103+71]=6
    b[254]=123
    return b
  })
  d.reply=b=>{
    switch (b[0]) {
      case 0x88: b[14]=0x15; return b
      case 0x81: b[1]=d.active; return b
      case 0x82: return d.profile
      case 0x83: return d.maps[b[2]-1]
      case 0x8a: b.set(d.slots[b[2]-1].subarray((b[3]-1)*192,b[3]*192),7); return b
      default: assert.fail('Unexpected ALU query '+b[0])
    }
  }
  d.write=b=>{
    assert.equal(b[1],d.active)
    switch (b[0]) {
      case 2: d.profile.set(b.subarray(1),1); break
      case 3: d.maps[b[2]-1].set(b.subarray(7),7); break
      case 10: d.slots[b[2]-1].set(b.subarray(7,199),(b[3]-1)*192); break
      default: assert.fail('Unexpected ALU write '+b[0])
    }
  }
  return d
}
function one(iso=false) {
  const d = transport(iso?'Dpone 87ISO':'Dpone 87ANSI',iso?0x1513:0x1514)
  d.mode=1
  d.data=Array.from({length:9},()=>Uint8Array.of(127,255,0x42,1,2,3,7,8,9,0,0,0))
  d.pixels=new Uint8Array(432)
  d.keys=new Uint8Array(218)
  d.keys.set([41,32])
  d.keys.set([20,32],2*38)
  d.keys.set([237,32],4)
  d.keys.set([15,48],6)
  d.reply=b=>{
    switch (b[6]) {
      case 0x81: b[84]=0x48; break
      case 0x84: b[8]=d.mode; break
      case 0x85: b.set(d.data[b[7]],8); break
      case 0x87: b.set(d.pixels,8); break
      case 0x89: b.set(d.keys,8); break
      default: assert.fail('Unexpected One query '+b[6])
    }
    return b
  }
  d.write=b=>{
    const length = b[4]+256*b[5]
    switch (b[6]) {
      case 4: assert.equal(length,1); d.mode=b[8]; break
      case 5: assert.equal(length,9); d.data[b[7]].set(b.slice(8,17)); break
      case 7: assert.equal(length,432); d.pixels.set(b.slice(8,440)); break
      case 9: assert.equal(length,218); d.keys.set(b.slice(8,226)); break
      default: assert.fail('Unexpected One write '+b[6])
    }
  }
  return d
}
const keys = adapter=>adapter.rows.flat().map(([s])=>s).filter(Boolean)
function fast(t) {
  t.mock.method(globalThis,'setTimeout',(run,delay)=>{
    assert.ok(delay===50 || delay===100)
    queueMicrotask(run)
  })
}

test('Dark Project • typed identities, exact usage, report length and layout',async()=>{
  assert.equal(filters.length,4)
  for (const d of [alu(),alu('DPKB_FUJI_87_ISO_FR'),alu('DPKB_ONIONITE_87_ANSI_WL',0xe410),one(),one(true)]) {
    const a=await detect(d)
    assert.equal(a.brand,'Dark Project')
    assert.equal(keys(a).length,d.productName.includes('ISO')?88:87)
    assert.equal(a.effects.length,d.vendorId===0x342d?15:10)
    for (const e of a.effects) assert.ok(e.name.ru && e.name.en && e.name.zh)
    assert.equal(d.sent.length,0)
    const c=d.collections[0]
    assert.equal(await detect({...d,collections:[c,c]}),null)
    assert.equal(await detect({...d,collections:[{...c,usage:0x61}]}),null)
    c.featureReports[0].items[0].reportCount--
    assert.equal(await detect(d),null)
  }
  const d=alu()
  for (const override of [{opened:false},{vendorId:0},{productId:0xe411},{productId:0xe410},
        {productName:'DPKB_BUSHIDO_87_ANSI_V2'},{productName:'Dpone 87ANSI'},{productName:'Gaming Keyboard'},
        {collections:[]},{collections:[{usagePage:0xff01,usage:1,featureReports:[]}]}]) {
    assert.equal(await detect({...d,...override}),null)
  }
  assert.equal(d.sent.length,0)
})

test('ALU • read-only inspection, preserve active profile and unrelated settings, skip equal writes',async t=>{
  fast(t)
  const d=alu(), a=await detect(d)
  const state=await a.readLighting()
  assert.equal(state.color,'#123456')
  assert.equal(state.profile,2)
  assert.equal(state.effect,'static')
  await a.applyLighting(state)
  assert.equal(d.writes.length,0)
  const expected=d.profile.slice()
  expected[8]=3
  expected[12]=3
  expected[26]=1
  expected[58]=0xab
  expected[66]=0xcd
  expected[74]=0xef
  expected[82]=0
  await a.applyLighting({...state,effect:'breathe',brightness:60,speed:100,color:'#abcdef'})
  assert.deepEqual(d.profile,expected)
  const read=await a.readLighting()
  assert.equal(read.speed,100)
  assert.equal(read.brightness,75)
  assert.deepEqual(d.writes.map(b=>b[0]),[2])
  await a.applyLighting({...read,effect:'wave',multicolor:true,speed:0})
  assert.equal(d.profile[23],5)
  assert.equal(d.profile[37],8)
  assert.equal(d.profile[51],2)
})

test('ALU • custom ANSI/ISO matrix, 5 slots and no overlapping wave ranges',async t=>{
  fast(t)
  for (const name of ['DPKB_BUSHIDO_87_ANSI','DPKB_MIDNIGHT_87_ISO']) {
    const d=alu(name), a=await detect(d), labels=keys(a)
    const colors=Object.fromEntries(labels.map((_,i)=>[i,'#'+(0x102030+i).toString(16)]))
    colors[labels.indexOf('W')]='#1278fa'
    colors[labels.indexOf('\\')]='#080d29'
    colors[labels.indexOf('Enter')]='#c0ffee'
    const old=await a.readLighting(3)
    assert.equal(old.colors[0],'#030303')
    await a.applyLighting({effect:'custom',color:'#000000',slot:5,colors})
    assert.equal(d.profile[23],4)
    assert.equal(d.profile[51],2)
    assert.deepEqual(d.writes.map(b=>b[0]),[2,10,10])
    assert.deepEqual([...d.writes[2].slice(0,7)],[10,2,5,2,0,0,0])
    assert.deepEqual([14,110,206].map(pos=>d.slots[4][pos]),[18,120,250])
    assert.equal(d.slots[4][name.endsWith('ISO')?4:80],8)
    assert.equal(d.slots[4][75],192)
    assert.equal(d.slots[4][383],5)
    assert.deepEqual((await a.readLighting()).colors,colors)
    assert.deepEqual(await a.readLighting(3),old)
    assert.equal(d.slots[0][0],1)
  }
})

test('Dark Project • stale mapping, special keys and wrong layer cannot be overwritten',async t=>{
  fast(t)
  for (const d of [alu(),one()]) {
    const a=await detect(d), q=keys(a).indexOf('Q')
    const m=await a.readMap()
    assert.equal(m[q],20)
    assert.equal(m[keys(a).indexOf('Fn')],'Fn')
    await assert.rejects(a.assign(0,q,21,5),/changed/)
    await assert.rejects(a.assign(0,q,20,256))
    await assert.rejects(a.assign(0,keys(a).indexOf('Fn'),20,5))
    await assert.rejects(a.readMap(a.layers))
    assert.equal(d.writes.length,0)
    const data=d.maps?.[0]??d.keys
    data[7]++
    await assert.rejects(a.assign(0,q,20,5),/changed/)
    assert.equal(d.writes.length,0)
    await a.readMap()
    const before=data.slice()
    await a.assign(0,q,20,5)
    assert.equal((await a.readMap())[q],5)
    assert.equal(before.filter((v,i)=>v!==data[i]).length,1)
    if (a.layers===2) {
      assert.equal((await a.readMap(1))[q],21)
      await a.assign(1,q,21,22)
      assert.equal((await a.readMap(1))[q],22)
      assert.equal((await a.readMap(0))[q],5)
    }
  }
})

test('One 87 • unnumbered reports with optional prefix, 520 bytes, preserve flags, verify colors',async t=>{
  fast(t)
  for (const iso of [false,true]) {
    const d=one(iso), a=await detect(d)
    d.prefix=iso
    assert.equal((await a.readLighting()).color,'#010203')
    await a.applyLighting({effect:'breathe',brightness:50,speed:100,color:'#443322'})
    assert.deepEqual([...d.data[2].slice(0,9)],[64,255,68,68,51,34,7,8,9])
    const colors=Object.fromEntries(keys(a).map((_,i)=>[i,'#'+(0x102030+i).toString(16)]))
    colors[keys(a).indexOf('Enter')]='#eeeedd'
    await a.applyLighting({effect:'custom',color:'#010000',colors})
    assert.deepEqual(d.writes.map(b=>b[6]),[5,4,4,7])
    assert.deepEqual([...d.pixels.slice(200,204)],[238,238,221,112])
    assert.deepEqual((await a.readLighting()).colors,colors)
  }
})

test('Dark Project • every advertised effect can be selected and read back',async t=>{
  fast(t)
  for (const d of [alu(),one()]) {
    const a=await detect(d)
    for (const {id,color,multicolor} of a.effects) {
      await a.applyLighting({effect:id,color:color?'#112233':undefined,brightness:75,speed:60,multicolor})
      const read=await a.readLighting()
      assert.equal(read.effect,id)
      assert.equal(read.multicolor,multicolor)
    }
  }
})

test('Dark Project • bad input, stale session, short or mismatched reply, failed readback',async t=>{
  fast(t)
  for (const d of [alu(),one()]) {
    const adapter=await detect(d), a=await detect(d)
    const input={effect:'static',color:'#aabbcc'}
    await assert.rejects(adapter.readLighting(),/disconnected/)
    for (const change of [{color:'#123'}, {brightness:-1}, {speed:NaN}, {effect:'x'},
       {effect:'custom',slot:6},{effect:'custom',colors:{'87':'#ffffff'}}]) {
      await assert.rejects(a.applyLighting({...input,...change}))
    }
    assert.equal(d.sent.length,0)
    d.corrupt=()=>new DataView(new ArrayBuffer(7))
    await assert.rejects(a.applyLighting(input))
    d.corrupt=view=>{view.setUint8(d.maps?1:6,0xff)}
    await assert.rejects(a.applyLighting(input))
    d.corrupt=null
    await assert.rejects(a.applyLighting({...input,profile:3}))
    const pending=a.readLighting()
    await assert.rejects(a.applyLighting(input),/busy/)
    await pending
    assert.equal(d.writes.length,0)
    d.ignore=true
    await assert.rejects(a.applyLighting(input),/verify-failed/)
    assert.equal(d.writes.length,1)
    d.opened=false
    await assert.rejects(a.readLighting(),/disconnected/)
  }
})
