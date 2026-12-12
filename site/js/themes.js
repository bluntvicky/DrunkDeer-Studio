import {model,physical,letters,indices,factory,groups} from './keyboard.js'
// Each palette has a soft background, a main group and four quieter accents.
export const finishes=[
 ['Кремовый','#e8d5b9','Карамель',['#50332a','#ff8754','#ffcb86','#9edcba','#aaadff','#ff997b']],
 ['Белый','#fffefa','Перламутр',['#52496d','#bb97ff','#80e1f3','#ff9fc6','#ffe0a2','#91ecbc']],
 ['Чёрный','#29272c','Северное сияние',['#141e38','#69cafa','#a389ff','#4fe6be','#fa9d93','#ffde89']],
 ['Серый','#989898','Туман',['#253045','#77e4db','#adc7ff','#f0b788','#b9acff','#ff99b8']],
 ['Розовый','#edb4cc','Пион',['#512636','#ff7aa7','#ffcfba','#cd98ff','#88ded9','#ffbc75']],
 ['Синий','#506897','Лагуна',['#14234c','#5dded9','#69aeff','#ebc1ff','#ffd289','#fb909e']],
 ['Зелёный','#799d85','Чайный сад',['#192f27','#99efab','#f4e486','#70dfcf','#ffab82','#ffc3d5']]
]
// Older versions also stored caseIndex=0 when just browsing profiles.
// A separate finish.<model> value distinguishes a saved cream finish.
export function storedFinish(value,caseIndex){
 const saved=Number(value)
 if(typeof value==='string'&&String(saved)===value&&Number.isInteger(saved)&&finishes[saved])return saved
 return Number.isInteger(caseIndex)&&caseIndex>0&&finishes[caseIndex]?caseIndex:null
}
let active=0
export const finishIndex=()=>active
export const finish=(n=active)=>finishes[n]||finishes[0]
export function useFinish(n){active=Number.isInteger(n)&&finishes[n]?n:0}
// Each case has a distinct family of gradients. Indexes match the six scene patterns.
const names=[
 ['Карамель','Кофе','Персик','Мёд','Фисташка','Сирень'],
 ['Перламутр','Облако','Нектар','Зефир','Мята','Опал'],
 ['Аврора','Космос','Магма','Неон','Полюс','Сумерки'],
 ['Туман','Графит','Искра','Пудра','Роса','Сталь'],
 ['Пион','Черника','Коралл','Сакура','Лотос','Орхидея'],
 ['Лагуна','Глубина','Дюны','Лаванда','Прибой','Риф'],
 ['Чайный сад','Хвоя','Манго','Яблоня','Бамбук','Озеро']
]
export function sceneSet(n=active){
 const c=finish(n)[3]
 return [[1,2,3],[0,1,4],[5,2,1],[4,5,2],[0,3,2],[3,4,1]].map(([a,b,d],j)=>[names[n][j],c[a],c[b],c[d]])
}
export function zones(n){
 const alpha=indices
 const valid=arr=>[...new Set(arr.filter(i=>physical.includes(i)))]
 const nums=[22,23,24,25,26,27]
 const mods=[84,105,107]
 const definitions=[
  [['all','Все',physical,2,0]],
  [['letters','Буквы',letters,1.8,0],['space','Пробел',[111],1.7,0],['mods','Модификаторы',mods,1.8,0]],
  [['wasd','WASD',alpha('WASD'),1.2,.3],['actions','Действия',alpha('QERF'),1.5,0],['shift','Shift',[84],1.5,0],['space','Пробел',[111],1.8,0]],
  [['wasd','WASD',alpha('WASD'),.8,.2,'WASD'],['movement','Движение',[111,84,105],1,.3,'Движение'],
   ['actions','Действия',alpha('QEF'),.9,.2,'QEF'],['gear','Снаряжение',alpha('RGZXCVB'),1.1,0,'RGZXCVB'],
   ['numbers','1–5',nums.slice(0,5),1.2,0,'1–5'],['tab-alt','Tab и Alt',[42,107],1.4,0]],
  [['qwer','QWER',alpha('QWER'),.8,.3,'QWER'],['space-zxc','Пробел и ZXC',[111,...alpha('ZXC')],.8,.3,'Пробел + ZXC'],
   ['df','D и F',alpha('DF'),.8,.2,'D/F'],['numbers','1–6',nums,.9,0,'1–6'],
   ['commands','Команды',alpha('ASVBGHT'),1,0],['mods','Shift, Ctrl, Alt',mods,1,0],['tab','Tab',[42],1.3,0]],
  [['dfjk','DFJK',alpha('DFJK'),.8,.2,'DFJK'],['space','Пробел',[111],1,.2,'Пробел'],['adjacent','Соседние',alpha('ASL'),1.1,0,'ASL']]
 ]
 return (definitions[n]||definitions[0]).map(([id,title,keys,ap,rt,quick])=>({id,title,keys:valid(keys),ap,rt,quick}))
}
// Visibility affects selection shortcuts only. Tuning and RGB always use the full zones.
export function builtInGroups(role){
 const common=role<3?groups:groups.filter(g=>g.id==='all')
 const items=common.map(g=>({...g,quick:g.title}))
 for(const zone of zones(role))if(!items.some(g=>g.id===zone.id))items.push(zone)
 return items
}
// Only store differences from a model's original selection groups. A null title
// keeps the built-in label translatable when only the keys were edited.
export function setGroupEdit(studio,id,title,keys){
 const source=builtInGroups(studio.light.role).find(g=>g.id===id)
 if(!source||!Array.isArray(keys)||!keys.length||keys.length>physical.length||
    !keys.every(k=>physical.includes(k))||new Set(keys).size!==keys.length||
    title!==null&&(typeof title!=='string'||!title.trim()||title.length>28))return false
 const edits=studio.groupEdits.filter(e=>e.id!==id)
 const unchanged=keys.length===source.keys.length&&source.keys.every(k=>keys.includes(k))
 if(title!==null||!unchanged){
   edits.push({id,title:title?.trim()??null,keys:unchanged?source.keys.slice():physical.filter(k=>keys.includes(k))})
 }
 studio.groupEdits=edits.sort((a,b)=>a.id.localeCompare(b.id))
 return true
}
export function resetBuiltInGroups(studio){
 studio.hiddenGroups=[]
 studio.groupEdits=[]
}
export function visibleGroups(studio){
 return builtInGroups(studio.light.role).filter(g=>!studio.hiddenGroups.includes(g.id)).map(g=>{
   const edit=studio.groupEdits?.find(e=>e.id===g.id)
   if(!edit)return g
   return {...g,keys:edit.keys,edited:true,renamed:edit.title!==null,
     title:edit.title??g.title,quick:g.quick?(edit.title??g.quick):undefined}
 })
}
export function initialSelection(studio){
 const role=studio.light.role,items=visibleGroups(studio)
 const initial=zones(role).slice(0,role===4?4:1)
 return [...new Set(initial.flatMap(g=>items.find(item=>item.id===g.id)?.keys||[]))]
}
export function tuneTemplates(){
 for(const {id,profile:p} of factory){
    for(const k of p.keys_array)Object.assign(k,{action_point:2,downstroke:0,upstroke:0})
    for(const g of zones(+id[1]))for(const i of g.keys)Object.assign(p.keys_array[i],{action_point:g.ap,downstroke:g.rt,upstroke:g.rt})
 }
}
export function zoneColor(l,id,n){
 const palette=finish(n)[3]
 const index=zones(l.role).findIndex(g=>g.keys.includes(id))
 if(index<0||!l.role)return l.role===0?palette[2]:palette[0]
 if(l.role===1)return palette[[2,1,4][index]]
 return palette[1+((index+({2:0,3:2,4:1,5:3}[l.role]||0))%5)]
}
