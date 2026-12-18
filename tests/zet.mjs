import test from 'node:test'
import assert from 'node:assert/strict'
import {detect, filters} from '../site/js/zet.js'

// Mock only. No test enumerates, opens or writes to a real device.
const k180 = 'NUC,01,KB,FL,K180ZETRGB,V1.05.03'
const k210 = 'NUC,01,KB,FL,K210ZETRGB,V1.05.02'
const settings = {effect:'static', brightness:75, speed:100, color:'#20a0fF'}
const report = reportId => ({reportId, items:[{reportSize:8, reportCount:63}]})
class Keyboard extends EventTarget {
  constructor(version = k180) {
    super()
    this.version = version
    this.opened = true
    this.productName = 'Gaming Keyboard'
    this.packets = []
    const optical = version === 'optical'
    this.vendorId = optical ? 0x2ea8 : 0x0416
    this.productId = optical ? 0x2125 : 0xb23c
    const id = optical ? 4 : 1
    this.collections = [{
      usagePage:optical ? 0xff00 : 0xff1b, usage:optical ? 0 : 0x91,
      inputReports:[report(id)], outputReports:[report(id)], featureReports:[]
    }]
  }
  reply(version, index = 0, id = 1, command = 13) {
    // Offset deliberately differs from zero. The first 50-byte payload is NUL-padded.
    const bytes = new Uint8Array(70)
    bytes.set([command, 0, 0, index, 50, ...new TextEncoder().encode(version)], 3)
    const event = new Event('inputreport')
    event.reportId = id
    event.data = new DataView(bytes.buffer, 3, 63)
    this.dispatchEvent(event)
  }
  async sendReport(id, data) {
    assert.equal(data.length, 63)
    this.packets.push([id, ...data])
    if (data[0] === 13) {
      this.reply(k210, 0, 2)
      this.reply(k210, 1)
      this.reply(k210, 0, 1, 4)
      this.reply(this.version)
    }
  }
}

const visible = driver => driver.rows.flat().filter(([key]) => key !== null).map(([key]) => key)
const isProbe = p => p[0] === 1 && p[1] === 13 && p.slice(2).every(b => b === 0)
function pixel(packets, slot) {
  const pos = 6 + slot % 18 * 3
  return packets[Math.floor(slot / 18)].slice(pos, pos + 3)
}

test('ZET filters include the vendor collection, not the keyboard input interface', () => {
  assert.deepEqual(filters, [
    {vendorId:0x0416, productId:0xb23c, usagePage:0xff1b, usage:0x91},
    {vendorId:0x2ea8, productId:0x2125, usagePage:0xff00, usage:0}
  ])
})

test('missing, closed, ambiguous or malformed descriptors cause no transfer', async () => {
  assert.equal(await detect(null), null)
  for (const version of [k180, 'optical']) {
    for (const change of [
      d => { d.opened = false },
      d => { d.vendorId++ },
      d => { d.productId++ },
      d => { d.collections = [] },
      d => { d.collections.push(d.collections[0]) },
      d => { d.collections[0].usage++ },
      d => { d.collections[0].usagePage = 1 },
      d => { d.collections[0].inputReports[0].reportId = 0 },
      d => { d.collections[0].outputReports[0].reportId = 2 },
      d => { d.collections[0].outputReports[0].items[0].reportCount = 64 },
      d => { d.collections[0].featureReports.push(report(5)) }
    ]) {
      const device = new Keyboard(version)
      change(device)
      assert.equal(await detect(device), null)
      assert.deepEqual(device.packets, [])
    }
  }
  const other = new Keyboard('optical')
  other.productName = 'Different Keyboard'
  assert.equal(await detect(other), null)
  assert.deepEqual(other.packets, [])
})

test('0416:B23C is shared, so the exact firmware is required before lighting is exposed', async () => {
  for (const version of ['', 'K180', k180 + 'beta', k210.replace('210', '215'), k180.replace('03', '04'),
    'NUC,01,KB,FL,K210ZETRGB,V1.05.01', 'OTHER,K180ZETRGB,V1.05.03']) {
    const device = new Keyboard(version)
    assert.equal(await detect(device), null)
    assert.equal(device.packets.length, 1)
    assert(isProbe(device.packets[0]))
  }
  const denied = new Keyboard()
  denied.sendReport = async () => { throw Error('unavailable') }
  assert.equal(await detect(denied), null)
})

test('ZET Blade K180 identifies using only a version request and sends one static mode', async () => {
  const device = new Keyboard()
  const driver = await detect(device)
  assert.equal(driver.id, 'zet-blade-k180')
  assert.equal(visible(driver).length, 104)
  assert.equal(driver.effects.length, 13)
  assert.equal(driver.effects.find(e => e.id === 'static').speed, false)
  assert.equal(device.packets.length, 1)
  await driver.applyLighting(settings)
  assert.equal(device.packets.length, 3)
  assert(device.packets.slice(0, 2).every(isProbe))
  assert.deepEqual(device.packets[2].slice(0, 17), [1, 7, 0, 0, 0, 14, 0, 3, 0, 32, 160, 255, 0, 0, 0, 0, 0])
  assert(device.packets[2].slice(17).every(b => b === 0))
  await assert.rejects(driver.applyLighting(settings))
  assert.equal(device.packets.length, 3)
})

for (const [version, size, max, slash, end] of [[k180,104,255,58,130],[k210,87,193,57,127]]) {
  test('per-key color slots and packet boundaries for ' + size + ' keys', async () => {
    const device = new Keyboard(version)
    const driver = await detect(device)
    const labels = visible(driver)
    assert.equal(labels.length, size)
    const colors = {
      0:'#ff0000', [labels.indexOf('\\')]:'#00ff00',
      [labels.indexOf('Space')]:'#0000ff', [size-1]:'#ffff00'
    }
    await driver.applyLighting({...settings, effect:'custom', color:'#ffffff', colors})
    const frames = device.packets.slice(2)
    assert.equal(frames.length, 9)
    for (let i=0; i<8; i++) {
      assert.deepEqual(frames[i].slice(0, 6), [1, 9, 0, 0, i, i===7 ? 18 : 54])
      assert(frames[i].slice(i===7 ? 24 : 60).every(b => b===0))
    }
    assert.deepEqual(pixel(frames, 0), [max, 0, 0])
    assert.deepEqual(pixel(frames, 1), [0, 0, 0])
    assert.deepEqual(pixel(frames, 2), [max, max, max])
    assert.deepEqual(pixel(frames, slash), [0, max, 0])
    assert.deepEqual(pixel(frames, 116), [0, 0, max])
    assert.deepEqual(pixel(frames, end), [max, max, 0])
    assert.equal(Array.from({length:132}, (_, i) => pixel(frames, i)).filter(rgb => rgb.some(Boolean)).length, size)
    assert.deepEqual(frames[8].slice(0, 9), [1, 7, 0, 0, 0, 14, 10, 3, 0])
  })
}

test('ARDOR GAMING Immortality offers only its own effects and verifies every input before USB', async () => {
  const device = new Keyboard(k210)
  const driver = await detect(device)
  assert.equal(driver.id, 'ardor-immortality-k210')
  assert.equal(driver.effects.length, 9)
  for (const invalid of [{effect:'radar'}, {effect:'__proto__'}, {brightness:101}, {brightness:NaN},
    {effect:'wave', speed:-1}, {color:'blue'}, {effect:'custom', colors:{87:'#fff000'}},
    {effect:'custom', colors:{'00':'#ffaabb'}}, {effect:'custom', colors:{86:'oops'}}]) {
    await assert.rejects(driver.applyLighting({...settings, ...invalid}))
  }
  assert.equal(device.packets.length, 1)
  await driver.applyLighting({...settings, effect:'wave'})
  assert.deepEqual(device.packets.at(-1).slice(0, 12), [1, 7, 0, 0, 0, 14, 2, 3, 4, 32, 160, 255])
})

test('the previous handle cannot write after a new scan or after a firmware change', async () => {
  const device = new Keyboard()
  const old = await detect(device)
  const current = await detect(device)
  await assert.rejects(old.applyLighting(settings))
  device.version = k210
  await assert.rejects(current.applyLighting(settings))
  assert(device.packets.every(isProbe))
})

test('closing a device interrupts the map transfer before its activation packet', async () => {
  const device = new Keyboard(k210)
  const driver = await detect(device)
  const send = device.sendReport.bind(device)
  device.sendReport = async (id, bytes) => {
    await send(id, bytes)
    if (bytes[0] === 9) device.opened = false
  }
  await assert.rejects(driver.applyLighting({...settings, effect:'custom'}))
  assert.deepEqual(device.packets.map(p => p[1]), [13, 13, 9])
})

test('Blade Optical uses a seven-color palette for built-in effects and never probes on open', async () => {
  const device = new Keyboard('optical')
  const driver = await detect(device)
  assert.equal(driver.id, 'zet-blade-optical')
  assert.equal(visible(driver).length, 104)
  assert.equal(driver.effects.find(e => e.id === 'static').palette.length, 7)
  await assert.rejects(driver.applyLighting(settings))
  assert.deepEqual(device.packets, [])
  await driver.applyLighting({...settings, color:'#0000FF'})
  assert.deepEqual(device.packets[0].slice(0, 9), [4, 0xae, 1, 0, 0, 2, 0, 3, 2])
  assert(device.packets[0].slice(9).every(b => !b))
})

test('Blade Optical sends RGB in groups of twelve, rejects concurrent saves and terminates the last group', async () => {
  const device = new Keyboard('optical')
  const driver = await detect(device)
  const save = driver.applyLighting({...settings, effect:'custom', colors:{0:'#010203',103:'#aa55ff'}})
  await assert.rejects(driver.applyLighting({...settings, effect:'rain'}))
  await save
  assert.equal(device.packets.length, 9)
  for (const p of device.packets) assert.deepEqual(p.slice(0, 9), [4, 0xae, 1, 0, 0, 28, 2, 3, 255])
  assert.deepEqual(device.packets[0].slice(9,17), [128, 1, 2, 3, 130, 32, 160, 255])
  assert.deepEqual(device.packets[8].slice(37,42), [252, 170, 85, 255, 255])
  assert(device.packets[8].slice(42).every(b => !b))
})

test('two instances with the same VID/PID keep their version replies and writes separate', async () => {
  const full = new Keyboard(k180)
  const tkl = new Keyboard(k210)
  const [a, b] = await Promise.all([detect(full), detect(tkl)])
  assert.equal(a.id, 'zet-blade-k180')
  assert.equal(b.id, 'ardor-immortality-k210')
  await Promise.all([
    a.applyLighting({...settings, color:'#ff0000'}),
    b.applyLighting({...settings, color:'#0000ff'})
  ])
  assert.deepEqual(full.packets.at(-1).slice(9,12), [255, 0, 0])
  assert.deepEqual(tkl.packets.at(-1).slice(9,12), [0, 0, 255])
})

test('incomplete firmware replies never enable a device', async () => {
  for (const [size, payloadLength] of [[62,50],[63,0],[63,59],[63,6]]) {
    const device = new Keyboard()
    device.sendReport = async () => {
      const data = new Uint8Array(size)
      data.set([13,0,0,0,payloadLength,...new TextEncoder().encode(k180)])
      const event = new Event('inputreport')
      event.reportId = 1
      event.data = new DataView(data.buffer)
      device.dispatchEvent(event)
    }
    assert.equal(await detect(device), null)
  }
})

test('rainbow support is exposed only for adjustable effects and uses the board-specific switch', async () => {
  for (const version of [k180, k210, 'optical']) {
    const device = new Keyboard(version)
    const driver = await detect(device)
    const multi = id => driver.effects.find(effect => effect.id===id).multicolor
    assert.equal(multi('static'), false)
    assert.equal(multi('custom'), false)
    assert.equal(multi('wave'), true)
    await driver.applyLighting({effect:'wave', multicolor:true, speed:50, brightness:100})
    const frame = device.packets.at(-1)
    if (version === 'optical') assert.deepEqual(frame.slice(5,9), [8,2,4,0])
    else {
      assert.deepEqual(frame.slice(6,12), [2,4,2,0,0,0])
      assert.equal(frame[16], 1)
    }
  }
})
