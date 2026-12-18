// Dark Project Web Lab families. See docs/DARK-PROJECT.md for packet sources and limits.
// Detection is passive. Settings may persist in flash, so there is no animation loop.
const alu = {vendorId:0x342d, usagePage:0xff01, usage:1}
const one = {vendorId:0x1a2c, usagePage:0xff00, usage:2}
export const filters = Object.freeze([
  {...alu,productId:0xe40f}, {...alu,productId:0xe410},
  {...one,productId:0x1514}, {...one,productId:0x1513}
].map(Object.freeze))

const boards = new Map()
function register(productId,name,model,slug) {
  const isOne = productId === 0x1514 || productId === 0x1513
  const filter = filters.find(f=>f.productId===productId)
  boards.set(name, {filter, id:'dp-'+slug, model, iso:name.includes('ISO'), isOne,
    report:isOne?0:7, size:isOne?520:255, delay:isOne?50:100})
}
for (const variant of ['Violet','Midnight','Daylight','Bushido','Celestial','Fuji']) {
  const family = ['Bushido','Celestial'].includes(variant)?'ALU87B':'ALU87A'
  const layouts = ['ANSI','ANSI_UA','ISO']
  if (['Bushido','Fuji'].includes(variant)) layouts.push('ISO_FR')
  for (const layout of layouts) {
    const name = 'DPKB_'+variant.toUpperCase()+'_87_'+layout
    const model = family+' '+variant+' '+layout.replace('_',' ')
    register(0xe40f,name,model,model.toLowerCase().replaceAll(' ','-'))
  }
}
// Punctuation is part of the manufacturer's product strings. Do not normalize these names.
for (const [productId,name,model,slug] of [
  [0xe40f,'DPKB_DELTA_87_ANSI','ALU87B Delta ANSI','delta'],
  [0xe40f,'DPKB_DELTA_87._ANSI','ALU87B Delta ANSI','delta-2'],
  [0xe40f,'DPKB_ONIONITE_87_ANSI','ALU87A Onionite ANSI','onionite'],
  [0xe40f,'DPKB_ONIONITE_87_ANSI.','ALU87A Onionite ANSI','onionite-2'],
  [0xe40f,'DPKB_ONIONITE_87._ANSI','ALU87A Onionite ANSI','onionite-3'],
  [0xe40f,'DPKB_ONIONITE_87_ANSI_BL','ALU87A Onionite BL ANSI','onionite-bl'],
  [0xe40f,'ALU87A Onionite V2 Stealth','ALU87A Onionite V2 Stealth','onionite-stealth'],
  [0xe410,'DPKB_ONIONITE_87_ANSI_WL','ALU87A Onionite Wireless ANSI','onionite-wl'],
  [0xe410,'DPKB_ONIONITE_87._ANSI_WL','ALU87A Onionite Wireless ANSI','onionite-wl-2'],
  [0xe410,'DPKB_ONIONITE_87_ANSI_WL..','ALU87A Onionite Wireless ANSI','onionite-wl-3'],
  [0xe410,'DPKB_ONIONITE_87_ANSI_BL_WL','ALU87A Onionite Wireless BL ANSI','onionite-wl-bl'],
  [0x1514,'Dpone 87ANSI','One 87 ANSI','one-87-ansi'],
  [0x1513,'Dpone 87ISO','One 87 ISO','one-87-iso']
]) register(productId,name,model,slug)

function identify(device) {
  const spec = boards.get(device?.productName)
  if (!spec || device.opened !== true) return null
  if (typeof device.sendFeatureReport!=='function' || typeof device.receiveFeatureReport!=='function') return null
  const f = spec.filter
  if (device.vendorId!==f.vendorId || device.productId!==f.productId) return null
  const found = []
  function scan(nodes) {
    for (const node of nodes??[]) {
      for (const report of node.featureReports??[]) if (report.reportId===spec.report) found.push(report)
      scan(node.children)
    }
  }
  const entries = device.collections?.filter(c=>c.usagePage===f.usagePage && c.usage===f.usage)
  if (entries?.length!==1) return null
  scan(entries)
  if (found.length!==1) return null
  const bits = found[0].items?.reduce((n,item)=>n+item.reportSize*item.reportCount,0)
  return bits===spec.size*8 ? spec : null
}

const sequence = (start,count,step=1)=>Array.from({length:count},(_,i)=>start+i*step)
function layout({iso,isOne}) {
  const row = (...items)=>items.map(key=>Array.isArray(key)?key:[key])
  const rows = [
    row('Esc',[null,1],'F1','F2','F3','F4',[null,.5],'F5','F6','F7','F8',[null,.5],
      'F9','F10','F11','F12',[null,.5],'PrtSc','ScrLk','Pause'),
    row('`',...'1234567890-=',['Backspace',2],[null,.5],'Ins','Home','PgUp'),
    row(['Tab',1.5],...'QWERTYUIOP[]',[iso?'Enter':'\\',1.5],[null,.5],'Del','End','PgDn'),
    row(['Caps',1.75],...'ASDFGHJKL;',"'",
      ...(iso?['#',[null,1.25]]:[['Enter',2.25]]),[null,3.5]),
    row(...(iso?[['Shift',1.25],'\\']:[['Shift',2.25]]),...'ZXCVBNM,./',['Shift',2.75],[null,1.5],'↑',[null,1]),
    row(['Ctrl',1.25],['Win',1.25],['Alt',1.25],['Space',6.25],['Alt',1.25],['Fn',1.25],
      ['Menu',1.25],['Ctrl',1.25],[null,.5],'←','↓','→')
  ]
  // ALU uses 16 columns of six. One uses full-size positions (including absent numpad).
  const indices = isOne ? [
    ...sequence(0,33),...sequence(37,13),iso?50:70,51,52,53,
    ...sequence(58,12),iso?70:50,75,...(iso?[76]:[]),...sequence(77,10),
    88,89,94,95,96,98,...sequence(100,7)
  ] : [
    ...sequence(0,16,6),...sequence(1,16,6),87,...sequence(2,13,6),iso?75:80,86,92,93,
    ...sequence(3,12,6),iso?80:75,5,...(iso?[4]:[]),...sequence(10,12,6),
    11,17,23,29,65,71,77,83,89,95,82
  ]
  return {rows,indices}
}

const names = {
  static:['Статично','Static','常亮'], breathe:['Пульс','Breathing','呼吸'],
  wave:['Волна','Wave','波浪'], spiral:['Спираль','Spiral wave','螺旋'],
  cycle:['Смена цветов','Color cycle','色彩循环'], random:['Случайные огни','Random','随机'],
  star:['Звёзды','Stars','星光'], footprint:['След при нажатии','Footprint on press','按键轨迹'],
  river:['Река','River','流水'], ripple:['Рябь при нажатии','Ripple on press','按键涟漪'],
  reactive:['Вспышка при нажатии','Light on press','按键亮起'],
  discharge:['Разряд при нажатии','Discharge on press','按键放电'],
  sine:['Синусоида','Sine wave','正弦波'], rain:['Дождь','Rain','雨滴'],
  fan:['Веер','Winnower','风车'], flower:['Цветение','Plum blossom','梅花'],
  shoot:['Выстрел','Shoot','射击'], custom:['По клавишам','Per key','逐键设置']
}
const aluModes = ['wave','cycle','random','breathe','footprint','static','spiral','star',
                  'river','ripple','reactive','discharge','sine','rain','custom']
const oneModes = ['wave','static','breathe','reactive','fan','cycle','flower','shoot','spiral',null,'custom']
function describe(id) {
  const [ru,en,zh] = names[id]
  const color = !['cycle','random','star','spiral','fan'].includes(id)
  return {id,name:{ru,en,zh},brightness:id!=='custom',perKey:id==='custom',
    speed:!['static','river','ripple','custom'].includes(id),color,
    multicolor:color && id!=='static' && id!=='custom'}
}
const check = (v,reason='invalid-reply')=>{ if (!v) throw Error(reason) }
const range = (n,min,max)=>Number.isInteger(n) && n>=min && n<=max
const equal = (a,b)=>a.length===b.length && a.every((v,i)=>v===b[i])
const hex = (...channels)=>'#'+channels.map(n=>n.toString(16).padStart(2,'0')).join('')
function rgb(value) {
  check(typeof value==='string' && /^#[\da-f]{6}$/i.test(value),'invalid-color')
  return value.slice(1).match(/../g).map(pair=>Number.parseInt(pair,16))
}
function settings(input,modes,indices,slots) {
  const {effect,brightness=100,speed=50,color,colors={},slot=1,multicolor=false} = input
  const mode = modes.indexOf(effect)
  check(mode>=0 && effect,'unsupported')
  const flags = describe(effect)
  check(range(brightness,0,100) && range(speed,0,100),'invalid-range')
  check(typeof multicolor==='boolean','invalid-multicolor')
  const base = flags.color ? rgb(color) : null
  const paint = []
  if (flags.perKey) {
    check(range(slot,1,slots),'invalid-slot')
    check(colors && typeof colors==='object' && !Array.isArray(colors),'invalid-colors')
    for (const key of Object.keys(colors)) {
      check(String(Number(key))===key && range(Number(key),0,indices.length-1),'invalid-key')
    }
    for (const i of indices.keys()) paint.push(Object.hasOwn(colors,i)?rgb(colors[i]):base)
  }
  return {mode,flags,brightness,speed,base,paint,slot,multi:!flags.color || (flags.multicolor && multicolor)}
}

const busy = new WeakSet()
function channel(device,spec) {
  async function send(data) {
    check(identify(device)===spec && data.length===spec.size,'disconnected')
    await device.sendFeatureReport(spec.report,data)
    await new Promise(resolve=>setTimeout(resolve,spec.delay))
  }
  async function query(data) {
    await send(data)
    check(identify(device)===spec,'disconnected')
    const view = await device.receiveFeatureReport(spec.report)
    check(view instanceof DataView)
    const b = new Uint8Array(view.buffer,view.byteOffset,view.byteLength)
    // WebHID includes a non-zero report ID in the received DataView. Some hosts
    // also include a zero prefix for unnumbered reports.
    if (spec.report===0 && b.length===spec.size) return b.slice()
    check(b.length===spec.size+1 && b[0]===spec.report)
    return b.slice(1)
  }
  return {send,query}
}

function aluProtocol(io,indices) {
  function packet(...header) {
    const b = new Uint8Array(255)
    b.set(header)
    return b
  }
  async function read(...header) {
    const reply = await io.query(packet(...header))
    check(header.every((v,i)=>reply[i]===v))
    return reply
  }
  async function active() {
    const p = (await read(0x81))[1]
    check(range(p,1,3))
    return p
  }
  async function checkFirmware() {
    const b = await read(0x88)
    check(range(((b[13]&15)<<8)|b[14],1,0xffe),'invalid-firmware')
  }
  async function profile(p) {
    const b = await read(0x82,p)
    const mode = b[8]
    check(aluModes[mode])
    if (mode===14) check(range(b[52],1,5))
    else {
      const flags = describe(aluModes[mode])
      check(b[9+mode]<=4 && (!flags.speed || range(b[23+mode],1,5)))
      check(!flags.color || [0,8].includes(b[37+mode]))
    }
    return b
  }
  async function pixels(p,slot) {
    const plane = new Uint8Array(384)
    for (const page of [1,2]) {
      const b = await read(0x8a,p,slot,page)
      plane.set(b.subarray(7,199),192*(page-1))
    }
    return plane
  }
  async function readLighting(slot) {
    check(slot===undefined || range(slot,1,5),'invalid-slot')
    const p = await active(), b = await profile(p)
    const mode = slot===undefined?b[8]:14
    const result = {effect:aluModes[mode],profile:p,slot:slot??(b[8]===14?b[52]:1),
      color:hex(b[58],b[66],b[74]),colors:{},brightness:100,speed:50,multicolor:false}
    if (mode===14) {
      const plane = await pixels(p,result.slot)
      indices.forEach((v,i)=>{result.colors[i]=hex(plane[v],plane[v+96],plane[v+192])})
    } else {
      const flags = describe(result.effect)
      result.brightness = 25*b[9+mode]
      if (flags.speed) result.speed = 25*(5-b[23+mode])
      result.multicolor = flags.multicolor && b[37+mode]===8
    }
    check(await active()===p,'profile-changed')
    return result
  }
  async function applyLighting(input) {
    const s = settings(input,aluModes,indices,5)
    await checkFirmware()
    const p = await active(), old = await profile(p)
    check(input.profile===undefined || input.profile===p,'profile-changed')
    const next = old.slice(), mode = s.mode
    next[8]=mode
    next[52]=s.flags.perKey?s.slot:0
    next[82]=s.flags.id==='breathe'?0:8
    let before, after
    if (s.flags.perKey) {
      // Only modes 0..13 have brightness, speed and palette fields.
      // Writing [9 + 14] would corrupt Wave's speed.
      before = await pixels(p,s.slot)
      after = before.slice()
      indices.forEach((v,i)=>s.paint[i].forEach((n,j)=>{after[v+j*96]=n}))
    } else {
      next[9+mode]=Math.ceil(s.brightness/25)
      if (s.flags.speed) next[23+mode]=Math.round(5-s.speed/25)
      next[37+mode]=s.multi?8:0
      if (!s.multi) s.base.forEach((v,i)=>{next[58+8*i]=v})
    }
    check(equal(await profile(p),old) && await active()===p,'profile-changed')
    if (!equal(old,next)) {
      const write = next.slice()
      write[0]=0x02
      await io.send(write)
      check(equal(await profile(p),next),'verify-failed')
    }
    if (after && !equal(before,after)) {
      check(await active()===p,'profile-changed')
      // Two complete 192-byte pages. Maintain unused LEDs and reserved bytes.
      for (const page of [1,2]) {
        const b = packet(0x0a,p,s.slot,page)
        b.set(after.subarray((page-1)*192,page*192),7)
        await io.send(b)
      }
      check(equal(after,await pixels(p,s.slot)),'verify-failed')
    }
    check(await active()===p,'profile-changed')
  }
  async function readKeys(layer) {
    const p = await active()
    const bytes = await read(0x83,p,layer+1)
    check(await active()===p,'profile-changed')
    return {p,bytes}
  }
  return {readLighting,applyLighting,layers:2,slots:5,readKeys,
    position:v=>7+v,
    decode:(b,v)=>keyValue(b[103+v],b[7+v],v===71),
    async writeKeys({p,bytes}) {
      await checkFirmware()
      check(await active()===p,'profile-changed')
      const data = packet(3,p,bytes[2])
      data.set(bytes.subarray(7),7)
      await io.send(data)
    }}
}

function oneProtocol(io,indices) {
  function packet(command,length,index=0) {
    const b = new Uint8Array(520)
    new DataView(b.buffer).setUint16(4,length,true)
    b[6]=command
    b[7]=index
    return b
  }
  async function read(command,length,index=0) {
    const request = packet(command,length,index)
    const b = await io.query(request)
    check(equal(request.subarray(4,8),b.subarray(4,8)))
    return b.slice(8,8+length)
  }
  async function current() {
    const mode = (await read(0x84,1))[0]
    check(oneModes[mode])
    return mode
  }
  async function checkFirmware() {
    const info = await read(0x81,83,1)
    check(range(info[76],1,254),'invalid-firmware')
  }
  async function readLighting(slot) {
    check(slot===undefined || slot===1,'invalid-slot')
    const mode = slot===1?10:await current()
    const result = {effect:oneModes[mode],profile:1,slot:1,color:'#000000',
                    colors:{},brightness:100,speed:50,multicolor:false}
    if (mode===10) {
      const b = await read(0x87,432)
      indices.forEach((v,i)=>{result.colors[i]=hex(...b.subarray(4*v,4*v+3))})
    } else {
      const b = await read(0x85,12,mode)
      const flags = describe(result.effect)
      check(b[0]<=127 && (!flags.speed || (b[2]&15)<=4))
      result.brightness = Math.round(b[0]*100/127)
      if (flags.speed) result.speed = ((b[2]&15)+1)*20
      result.multicolor = flags.multicolor && !!(b[2]&128)
      result.color = hex(...b.subarray(3,6))
    }
    if (slot===undefined) check(await current()===mode,'profile-changed')
    return result
  }
  async function applyLighting(input) {
    const s = settings(input,oneModes,indices,1)
    check(input.profile===undefined || input.profile===1,'profile-changed')
    await checkFirmware()
    const previous = await current()
    let old, b, changed
    if (s.flags.perKey) {
      old = await read(0x87,432)
      b = packet(7,432)
      b.set(old,8)
      indices.forEach((v,i)=>b.set([...s.paint[i],112],8+4*v))
      changed = !equal(old,b.subarray(8,440))
    } else {
      old = await read(0x85,12,s.mode)
      b = packet(5,9,s.mode)
      b.set(old.subarray(0,9),8)
      b[8]=Math.ceil(127*s.brightness/100)
      b[9]=255
      const speed = s.flags.speed?Math.max(0,Math.ceil(s.speed/20)-1):old[2]&15
      b[10]=(old[2]&0x70) | speed | (s.multi?128:0)
      if (!s.multi) b.set(s.base,11)
      changed = !equal(old.subarray(0,9),b.subarray(8,17))
    }
    check(await current()===previous,'profile-changed')
    if (changed && !s.flags.perKey) await io.send(b)
    if (previous!==s.mode) {
      const activate = packet(4,1)
      activate[8]=s.mode
      await io.send(activate)
    }
    if (changed && s.flags.perKey) await io.send(b)
    check(await current()===s.mode,'verify-failed')
    if (changed) {
      const stored = s.flags.perKey?await read(0x87,432):await read(0x85,12,s.mode)
      const length = s.flags.perKey?432:9
      check(equal(stored.subarray(0,length),b.subarray(8,8+length)),'verify-failed')
    }
  }
  return {readLighting,applyLighting,layers:1,slots:1,
    async readKeys() { return {p:1,bytes:await read(0x89,218)} },
    position:v=>2*v,
    decode(b,v) {
      const type = b[2*v+1], key = b[2*v]
      if (v===101) return 'Fn'
      if (type===0x30) return 'Macro '+key
      if (type===0x20 && standard(key)) return key
      if (type===0x20 && key>=232) return oneMedia[key]??'Media '+key
      return type===0 && key===0?'—':type+'/'+key
    },
    async writeKeys({bytes}) {
      await checkFirmware()
      const b = packet(9,218)
      b.set(bytes,8)
      await io.send(b)
    }}
}

const oneMedia = {232:'Vol +',233:'Vol −',235:'Stop',236:'▶ / Ⅱ',237:'⏭',238:'⏮',
                  245:'Web',246:'Mail',247:'Media',248:'PC',249:'Calc'}
const media = {0:'Media',1:'▶ / Ⅱ',2:'Mute',3:'Vol +',4:'Vol −',5:'Stop',6:'⏮',7:'⏭',
               8:'Web',15:'PC',16:'Calc',17:'Mail'}
const standard = n=>range(n,4,0x65) || range(n,0xe0,0xe7)
function keyValue(type,key,fn) {
  if (fn) return 'Fn'
  if (type===0) return '—'
  if (type===1 && standard(key)) return key
  if (type===3) return media[key]??'Media '+key
  if (type===5) return 'Macro '+key
  if (type===6) return 'Fn '+key
  if (type===8) return 'Profile '+key
  if (type===9) return 'Mouse '+key
  return type+'/'+key
}

const sessions = new WeakMap()
export async function detect(device) {
  const spec = identify(device)
  if (!spec || busy.has(device)) return null
  const {rows,indices} = layout(spec)
  const io = channel(device,spec)
  const api = (spec.isOne?oneProtocol:aluProtocol)(io,indices)
  const snapshots = new Map()
  sessions.set(device,snapshots)
  async function exclusive(task) {
    check(sessions.get(device)===snapshots && identify(device)===spec,'disconnected')
    check(!busy.has(device),'busy')
    busy.add(device)
    try { return await task() }
    finally { busy.delete(device) }
  }
  function layerCheck(layer) {
    check(range(layer,0,api.layers-1),'invalid-layer')
  }
  const modes = spec.isOne?oneModes:aluModes
  return {
    id:spec.id,brand:'Dark Project',model:spec.model,rows,
    ranges:spec.isOne?{speed:{min:20,step:20}}:{speed:{min:0,step:25},brightness:{min:0,step:25}},
    officialUrl:'https://software.darkproject.eu/',layers:api.layers,slots:api.slots,
    effects:['static','custom',...modes.filter(id=>id && !['static','custom'].includes(id))].map(describe),
    readLighting:slot=>exclusive(()=>api.readLighting(slot)),
    applyLighting:input=>exclusive(()=>api.applyLighting(input)),
    readMap:(layer=0)=>exclusive(async()=>{
      layerCheck(layer)
      snapshots.delete(layer)
      const state = await api.readKeys(layer)
      snapshots.set(layer,state)
      return indices.map(v=>api.decode(state.bytes,v))
    }),
    assign:(layer,index,previous,code)=>exclusive(async()=>{
      layerCheck(layer)
      const state = snapshots.get(layer)
      check(state && range(index,0,indices.length-1) && standard(previous) && standard(code),'invalid-key')
      const v = indices[index]
      check(api.decode(state.bytes,v)===previous,'key-changed')
      // Require the last full layer and onboard profile to still match.
      snapshots.delete(layer)
      const now = await api.readKeys(layer)
      check(state.p===now.p && equal(state.bytes,now.bytes),'key-changed')
      if (code!==previous) {
        now.bytes[api.position(v)]=code
        await api.writeKeys(now)
        const verify = await api.readKeys(layer)
        check(now.p===verify.p && equal(now.bytes,verify.bytes),'verify-failed')
      }
      snapshots.set(layer,now)
    })
  }
}
