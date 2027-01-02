// HID wire formats and hardware references are documented in docs/ZET-ARDOR.md.
// One explicit save per operation. No polling, direct mode, key reports or firmware writes.
import {zet as filters} from './filters.js'
export {filters}
const [nuc,optical]=filters
const sessions = new WeakMap()

function reportMatches(reports, id) {
  if (reports?.length !== 1) return false
  const report = reports[0]
  return report.reportId === id && report.items?.reduce(
    (total, item) => total + item.reportSize * item.reportCount, 0
  ) === 63 * 8 // WebHID carries the report ID separately.
}

function transport(device) {
  if (!device?.opened || typeof device.sendReport !== 'function') return null
  const family = filters.find(f => f.vendorId === device.vendorId && f.productId === device.productId)
  if (!family || !Array.isArray(device.collections)) return null
  const entries = device.collections.filter(c => c.usagePage === family.usagePage)
  if (entries.length !== 1 || entries[0].usage !== family.usage) return null
  const entry = entries[0]
  const id = family === nuc ? 1 : 4
  if (entry.featureReports?.length || !reportMatches(entry.inputReports, id) ||
      !reportMatches(entry.outputReports, id)) return null
  if (family === optical && !/^(?:Gaming Keyboard|ZET (?:Gaming )?Blade Optical)$/i.test(device.productName?.trim())) return null
  return family
}

// Slot numbers follow the wiring, not HID key codes. The two NUC layouts even
// disagree on the position of the backslash key.
const run = (start, count) => Array.from({length:count}, (_, i) => start + i)
function nucSlots(full) {
  const num = (start, count) => full ? run(start, count) : []
  return [
    0, ...run(2, 4), ...run(7, 11),
    ...run(22, 13), ...run(36, 4), ...num(40, 4),
    ...run(44, 13), full ? 58 : 57, 59, 60, 61, ...num(62, 4),
    66, ...run(68, 11), 80, ...num(84, 3),
    88, ...run(90, 10), 102, 104, ...num(106, 4),
    110, 111, 112, 116, ...run(120, 4), 125, 126, 127, ...(full ? [128, 130] : [])
  ]
}
const opticalSlots = [
  0, ...run(2, 15), ...run(21, 21), ...run(42, 21),
  ...run(63, 12), 76, 80, 81, 82,
  84, ...run(86, 10), 97, 99, ...run(101, 4),
  105, 106, 107, 110, 114, 115, ...run(117, 6), 124
]

function layout(full) {
  const keys = text => text.split(' ').map(label => [label])
  const pad = (text, ...extra) => full ? [[null, 0.5], ...keys(text), ...extra] : []
  return [
    [['Esc'], [null, 1], ...keys('F1 F2 F3 F4'), [null, 0.5], ...keys('F5 F6 F7 F8'),
      [null, 0.5], ...keys('F9 F10 F11 F12'), [null, 0.5], ...keys('PrtSc ScrLk Pause')],
    [['`'], ...keys('1 2 3 4 5 6 7 8 9 0 - ='), ['Backspace', 2], [null, 0.5],
      ...keys('Ins Home PgUp'), ...pad('Num / * -')],
    [['Tab', 1.5], ...keys('Q W E R T Y U I O P [ ]'), ['\\', 1.5], [null, 0.5],
      ...keys('Del End PgDn'), ...pad('7 8 9 +')],
    [['Caps', 1.75], ...keys("A S D F G H J K L ; '"), ['Enter', 2.25], [null, 3.5], ...pad('4 5 6')],
    [['Shift', 2.25], ...keys('Z X C V B N M , . /'), ['Shift', 2.75], [null, 1.5],
      ['↑'], [null, 1], ...pad('1 2 3 Enter')],
    [['Ctrl', 1.25], ['Win', 1.25], ['Alt', 1.25], ['Space', 6.25], ['Alt', 1.25],
      ['Fn', 1.25], ['Menu', 1.25], ['Ctrl', 1.25], [null, 0.5], ...keys('← ↓ →'),
      ...(full ? [[null, 0.5], ['0', 2], ['.']] : [])]
  ]
}

const labels = {
  static: ['Статично', 'Static', '常亮'],
  custom: ['По клавишам', 'Per key', '逐键配色'],
  breathe: ['Пульс', 'Breathing', '呼吸'],
  wave: ['Волна', 'Wave', '波浪'],
  neon: ['Неон', 'Neon', '霓虹'],
  radar: ['Радар', 'Radar', '雷达'],
  snake: ['Змейка', 'Snake', '贪吃蛇'],
  typing: ['В ритме набора', 'Typing speed', '打字速度'],
  aurora: ['Сияние', 'Aurora', '极光'],
  ripple: ['Рябь при нажатии', 'Ripple on press', '按键涟漪'],
  twinkle: ['Мерцание', 'Twinkle', '闪烁'],
  cross: ['Крест при нажатии', 'Cross on press', '按键十字'],
  reactive: ['Вспышка при нажатии', 'Flash on press', '按键闪光'],
  drops: ['Капли', 'Raindrops', '雨滴'],
  laser: ['Лазер при нажатии', 'Laser on press', '按键激光'],
  rain: ['Дождь', 'Rain', '下雨'],
  spectrum: ['Спектр', 'Spectrum', '光谱'],
  surf: ['Вправо', 'Surf right', '向右流动'],
  center: ['Из центра', 'Surf from center', '从中心展开'],
  crossing: ['Встречные волны', 'Crossing waves', '交叉波浪'],
  rotate: ['Вращение', 'Rotation', '旋转'],
  traffic: ['Поток', 'Traffic', '流动'],
  gradient: ['Градиент', 'Gradient', '渐变']
}
const presetColors = Object.freeze(['#ff0000','#00ff00','#0000ff','#ffff00','#ff00ff','#00ffff','#ffffff'])
const common = {static:0, custom:10, breathe:1, wave:2, neon:3, snake:5, aurora:7, ripple:8}
const k180 = {
  id:'zet-blade-k180', brand:'ZET GAMING', model:'Blade (K180)', slots:nucSlots(true),
  modes:{...common, radar:4, typing:6, twinkle:9, cross:11, reactive:12}
}
const k210 = {
  id:'ardor-immortality-k210', brand:'ARDOR GAMING', model:'Immortality (K210)', slots:nucSlots(false),
  modes:{...common, reactive:6}
}
const bladeOptical = {
  id:'zet-blade-optical', brand:'ZET GAMING', model:'Blade Optical', slots:opticalSlots,
  modes:{static:2, custom:28, breathe:3, reactive:4, drops:5, ripple:6, laser:7, wave:8,
    rain:9, spectrum:10, surf:11, rotate:12, center:13, traffic:14, crossing:15, gradient:21}
}

function effects(board) {
  return Object.entries(board.modes).map(([id, code]) => {
    const [ru, en, zh] = labels[id]
    const perKey = id === 'custom'
    const fixed = board === bladeOptical && code <= 8
    const color = board === bladeOptical ? fixed || perKey : id !== 'neon'
    return Object.freeze({
      id, name:{ru, en, zh}, brightness:true, speed:!perKey && id !== 'static',
      color, multicolor:color && !perKey && id !== 'static',
      perKey, ...(fixed ? {palette:presetColors} : {})
    })
  })
}

// The leading 0x32 in some captures is the length field (50 bytes).
// A version packet is the only permitted probe for the shared USB ID.
function parseVersion(data) {
  if (data.byteLength !== 63 || data.getUint8(0) !== 0x0d || data.getUint8(3) !== 0) return null
  const length = data.getUint8(4)
  if (!length || length > 58) return null
  const raw = new Uint8Array(data.buffer, data.byteOffset + 5, length)
  const value = String.fromCharCode(...raw).replace(/\0+$/, '').trim()
  if (/^(?:2?NUC,01,KB,FL,)?K180ZETRGB[, ]V1\.05\.03$/.test(value)) return k180
  if (/^2?NUC,01,KB,FL,K210ZETRGB,V1\.05\.02$/.test(value)) return k210
  return null
}

function queryVersion(device) {
  return new Promise((resolve, reject) => {
    function finish(board, error) {
      clearTimeout(timer)
      device.removeEventListener('inputreport', receive)
      if (error) reject(error)
      else resolve(board)
    }
    function receive(event) {
      if (event.target !== device || event.reportId !== 1 || !(event.data instanceof DataView)) return
      const data = event.data
      if (data.byteLength < 4 || data.getUint8(0) !== 0x0d || data.getUint8(3) !== 0) return
      finish(parseVersion(data))
    }
    device.addEventListener('inputreport', receive)
    // Allow a slow first response after USB wake-up, without sending a retry.
    const timer = setTimeout(() => finish(null, new DOMException('Version timeout', 'TimeoutError')), 2000)
    const message = new Uint8Array(63)
    message[0] = 0x0d
    try { device.sendReport(1, message).catch(error => finish(null, error)) }
    catch (error) { finish(null, error) }
  })
}

function level(percent) {
  if (!Number.isFinite(percent) || percent < 0 || percent > 100) throw RangeError('Expected 0–100')
  return Math.round(percent / 25)
}
function rgb(value) {
  if (typeof value !== 'string' || !/^#[\da-f]{6}$/i.test(value)) throw TypeError('Expected #rrggbb')
  return [1, 3, 5].map(i => parseInt(value.slice(i, i + 2), 16))
}

function makePlan(board, choices, settings) {
  const effect = choices.find(e => e.id === settings.effect)
  if (!effect) throw RangeError('Unsupported lighting effect')
  const brightness = level(settings.brightness)
  const speed = effect.speed ? level(settings.speed) : 0
  const multicolor = effect.id === 'neon' || (effect.multicolor && settings.multicolor === true)
  const primary = effect.color && !multicolor ? rgb(settings.color) : [0, 0, 0]
  const palette = multicolor ? undefined : effect.palette?.indexOf(settings.color.toLowerCase())
  if (palette === -1) throw RangeError('Color outside device palette')
  const pixels = []
  if (effect.perKey) {
    const colors = settings.colors ?? {}
    if (typeof colors !== 'object' || Array.isArray(colors)) throw TypeError('Expected a key color map')
    const values = Array(board.slots.length).fill(primary)
    for (const [index, color] of Object.entries(colors)) {
      if (!/^(0|[1-9]\d*)$/.test(index) || Number(index) >= values.length) throw RangeError('Unknown key')
      values[Number(index)] = rgb(color)
    }
    board.slots.forEach((slot, index) => pixels.push([slot, ...values[index]]))
  }
  return {effect:effect.id, code:board.modes[effect.id], brightness, speed, primary, palette, pixels, multicolor}
}

function nucPackets(board, {effect, code, brightness, speed, primary, pixels, multicolor}) {
  const frames = []
  if (pixels.length) {
    const matrix = new Uint8Array(132 * 3)
    for (const [slot, ...color] of pixels) {
      const values = board === k210 ? color.map(c => Math.floor(c * 193 / 255)) : color
      matrix.set(values, slot * 3)
    }
    for (let offset = 0; offset < matrix.length; offset += 54) {
      const frame = new Uint8Array(63)
      const portion = matrix.subarray(offset, offset + 54)
      frame.set([9, 0, 0, offset / 54, portion.length, ...portion])
      frames.push(frame)
    }
  }
  const direction = {snake:6, radar:6, aurora:4, ripple:board === k210 ? 4 : 0,
    reactive:board === k180 ? 2 : 0}[effect] ?? 0
  const mode = new Uint8Array(63)
  mode.set([7, 0, 0, 0, 14, code, brightness, speed])
  if (!pixels.length) mode.set(primary, 8)
  mode[14] = direction
  mode[15] = Number(multicolor)
  frames.push(mode)
  return frames
}

function opticalPackets({code, brightness, speed, palette, pixels}) {
  const frames = []
  if (!pixels.length) {
    const colorIndex = palette === undefined ? 0 : palette + (code === 2 ? 0 : 1)
    const mode = new Uint8Array(63)
    mode.set([0xae, 1, 0, 0, code, speed, brightness, colorIndex])
    return [mode]
  }
  for (let first = 0; first < pixels.length; first += 12) {
    const frame = new Uint8Array(63)
    frame.set([0xae, 1, 0, 0, code, 2, brightness, 0xff])
    const keys = pixels.slice(first, first + 12)
    keys.forEach(([slot, ...color], i) => frame.set([128 + slot, ...color], 8 + 4 * i))
    if (first + keys.length === pixels.length) frame[8 + 4 * keys.length] = 0xff
    frames.push(frame)
  }
  return frames
}

const pause = delay => new Promise(resolve => setTimeout(resolve, delay))
export async function detect(device, onFailure) {
  const family = transport(device)
  if (!family || sessions.get(device)?.busy) return null
  const session = {busy:true, next:sessions.get(device)?.next ?? 0}
  sessions.set(device, session)
  const connected = () => sessions.get(device) === session && transport(device) === family
  let board
  try {
    board = family === optical ? bladeOptical : await queryVersion(device)
  } catch (error) {
    onFailure?.(error.name === 'TimeoutError' ? 'timeout' : 'request')
    return null
  } finally {
    session.busy = false
  }
  if (!board || !connected()) return null
  const choices = Object.freeze(effects(board))
  return {
    id:board.id, brand:board.brand, model:board.model, rows:layout(board !== k210), effects:choices,
    async applyLighting(settings) {
      if (!connected()) throw Error('Disconnected keyboard')
      if (session.busy || performance.now() < session.next) throw Error('Wait for the previous save')
      const plan = makePlan(board, choices, settings)
      const frames = family === optical ? opticalPackets(plan) : nucPackets(board, plan)
      session.busy = true
      try {
        if (family === nuc && await queryVersion(device) !== board) throw Error('Keyboard identity changed')
        for (const [index, frame] of frames.entries()) {
          if (index && family === optical) await pause(12)
          if (!connected()) throw Error('Disconnected keyboard')
          session.next = performance.now() + 1000
          await device.sendReport(family === optical ? 4 : 1, frame)
        }
      } finally {
        session.busy = false
      }
    }
  }
}
