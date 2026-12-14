import {stylesFor,styleCount,isHex as hex,saturate,interpolate,position,directions} from './spectrum.js'
import {model,physical,coords,indices,label} from './keyboard.js'
import {zoneColor,sceneSet,finishIndex,builtInGroups,setGroupEdit} from './themes.js'
import {actions} from './catalog.js'
import {copy,clamp} from './ui.js'

export const palette=['#ff0000','#00ff00','#0000ff','#ffff00','#ff00ff','#00ffff','#ffffff']
const legacyScenes=[
 ['Янтарь','#ff6d21','#ffd991','#fc4b13'],
 ['Полярная ночь','#4649f4','#1df3ce','#69cafa'],
 ['Закат','#ff395d','#ffb621','#bc42e6'],
 ['Сакура','#ff87b1','#fff3c9','#ad63ff'],
 ['Матча','#55c67b','#ebf986','#14bbb2'],
 ['Ледник','#1373eb','#b6fbff','#4173ff']
]
const slots=['a','b','accent','brush']
// Migrated RGB values edited by hand stay fixed. Other fields follow the case.
export function tones(l,n=finishIndex()){
 const scene=sceneSet(n)[l.scene]
 const o={...l}
 slots.forEach((s,i)=>{if(!l.fixed?.includes(s))o[s]=scene[1+Math.min(i,2)]})
 return o
}
export const groupsNames=['Подсветка и режимы','Буквы и знаки','Цифры','Цифровой блок','Служебные и F1–F12','Модификаторы','Мультимедиа','Мышь']
export const knobLabels=['Вправо','Влево','Нажатие','Отпускание','С нажатием вправо','С нажатием влево']
export const command=code=>{
 if(!/^\d:\d{1,2}$/.test(code))return null
 const [g,k]=code.split(':').map(Number)
 return actions[g]?.[k]
}
export const effect=n=>model.effects.find(m=>m.num===n)
export const customAllowed=()=>!!effect(21)&&model.id!==650
export const hasKnob=()=>[756,757].includes(model.id)
export const protectedKey=(i,layer)=>model.id===603&&(layer===0&&i===116||layer===1&&i===63)
export const modes=()=>model.effects.filter(e=>e.num!==20&&(e.num!==21||customAllowed()))
export const keyForStore=()=>model.id===75?'studio.a75.ansi.v1':'studio.profile.'+model.id
export function optionsFor(n=0){
 const scenes=sceneSet()
 const theme=[0,3,0,1,4,2][n]||0
 const mode=[1,21,21,21,21,21][n]||1
 return {v:3,model:model.id,groups:[],hiddenGroups:[],groupEdits:[],light:{role:n,enabled:n!==0,mode:mode===21&&!customAllowed()?3:mode,brightness:7,speed:5,color:n===1?7:0,scene:theme,style:null,stops:null,saturation:100,pattern:'roles',fixed:[],a:scenes[theme][1],b:scenes[theme][2],accent:scenes[theme][3],brush:scenes[theme][3],paint:{},strip:null},
   map:{enabled:false,layers:[{},{},{}],knobs:Array(6).fill(null),knobEnabled:false},
   plus:{enabled:false,turbo:false,kind:'off',pairs:[],match:255,replace:false}}
}
const integer=(n,a,b)=>Number.isInteger(n)&&n>=a&&n<=b
const fail=()=>{throw Error('Файл содержит неподдерживаемые настройки. Проверьте модель и версию профиля.')}
const isObj=x=>x&&typeof x==='object'&&!Array.isArray(x)
const codeAllowed=c=>typeof c==='string'&&!!command(c)
export function readOptions(raw){
 if(raw==null)return optionsFor()
 if(!isObj(raw)||raw.v!==3||raw.model!==model.id)fail()
 const out=optionsFor(),l=raw.light,m=raw.map,p=raw.plus
 if(!isObj(l)||!isObj(m)||!isObj(p)||!modes().some(e=>e.num===l.mode)||!integer(l.brightness,0,9)||!integer(l.speed,0,9)||!integer(l.color,0,7)||!integer(l.scene,0,5)||!['roles','wave','zone','solid',...directions].includes(l.pattern)||![l.a,l.b,l.accent,l.brush].every(hex)||!isObj(l.paint))fail()
 for(const k of ['mode','brightness','speed','color','scene','pattern','a','b','accent','brush'])out.light[k]=l[k]
 out.light.fixed=slots.filter((s,i)=>Array.isArray(l.fixed)?l.fixed.includes(s):l[s]!==legacyScenes[l.scene][1+Math.min(i,2)])
 if(l.style!=null){
    if(!integer(l.style,0,styleCount-1)||l.stops!=null)fail()
    out.light.style=l.style
 }
 if(l.stops!=null){
    if(!Array.isArray(l.stops)||l.stops.length<2||l.stops.length>5||!l.stops.every(hex))fail()
    out.light.stops=l.stops.slice()
 }
 // The scene reference survives changes to the gradient. Older profiles only have style.
 if(l.preset!=null){
    if(!integer(l.preset,0,styleCount-1))fail()
    out.light.preset=l.preset
 }
 if(l.customScene!=null){
    if(typeof l.customScene!=='string'||!l.customScene.trim()||l.customScene.length>36||l.preset!=null)fail()
    out.light.customScene=l.customScene
 }
 if(l.palettes!=null){
    if(!isObj(l.palettes))fail()
    out.light.palettes={}
    for(const [key,colors] of Object.entries(l.palettes)){
       if(!/^[0-6]$/.test(key)||!Array.isArray(colors)||colors.length!==6||!colors.every(hex))fail()
       out.light.palettes[key]=colors.slice()
    }
 }
 if(l.saturation!=null){
    if(!integer(l.saturation,0,150))fail()
    out.light.saturation=l.saturation
 }
 out.light.enabled=l.enabled===true
 out.light.role=integer(l.role,0,5)?l.role:0
 if(raw.hiddenGroups!=null){
    const ids=builtInGroups(out.light.role).map(g=>g.id)
    if(!Array.isArray(raw.hiddenGroups)||raw.hiddenGroups.length>ids.length||!raw.hiddenGroups.every(id=>ids.includes(id)))fail()
    out.hiddenGroups=ids.filter(id=>raw.hiddenGroups.includes(id)).sort()
 }
 if(raw.groupEdits!=null){
    const seen=new Set(out.hiddenGroups)
    if(!Array.isArray(raw.groupEdits)||raw.groupEdits.length>builtInGroups(out.light.role).length)fail()
    for(const g of raw.groupEdits){
       if(!isObj(g)||seen.has(g.id)||!setGroupEdit(out,g.id,g.title,g.keys))fail()
       seen.add(g.id)
    }
 }
 if(raw.groups!=null){
    if(!Array.isArray(raw.groups)||raw.groups.length>20)fail()
    out.groups=raw.groups.map(g=>{
       if(typeof g.title!=='string'||g.title.length>28||!Array.isArray(g.keys)||g.keys.length>physical.length||!g.keys.every(i=>physical.includes(i)))fail()
       return {title:g.title,keys:[...new Set(g.keys)]}
    })
 }
 for(const [k,v] of Object.entries(l.paint)){
    if(!physical.includes(+k)||String(+k)!==k||!hex(v))fail()
    out.light.paint[k]=v
 }
 if(l.strip!=null){
    const t=l.strip
    if(model.id!==603||!integer(t.mode,0,4)||!integer(t.color,0,6)||!integer(t.brightness,0,9)||!integer(t.speed,0,9))fail()
    out.light.strip={mode:t.mode,color:t.color,brightness:t.brightness,speed:t.speed}
 }
 if(!Array.isArray(m.layers)||m.layers.length!==3||!Array.isArray(m.knobs)||m.knobs.length!==6)fail()
 for(let j=0;j<3;j++){
   if(!isObj(m.layers[j]))fail()
   for(const [k,v] of Object.entries(m.layers[j])){
      if(!physical.includes(+k)||String(+k)!==k||!codeAllowed(v)||protectedKey(+k,j))fail()
      out.map.layers[j][k]=v
   }
 }
 out.map.enabled=m.enabled===true
 if(m.knobs.some(c=>c!==null&&!codeAllowed(c))||m.knobEnabled&&!hasKnob())fail()
 out.map.knobs=m.knobs.slice()
 out.map.knobEnabled=m.knobEnabled===true
 if(!['off','lw','rdt'].includes(p.kind)||![0,1,2,255].includes(p.match)||(!model.modern&&(p.match!==255||p.replace))||!Array.isArray(p.pairs)||p.pairs.length>5||p.turbo&&p.kind!=='off')fail()
 const seen=new Set()
 out.plus={enabled:p.enabled===true,turbo:p.turbo===true,kind:p.kind,match:p.match,replace:p.replace===true,pairs:p.pairs.map(({a,b,press,release})=>{
   if(!physical.includes(a)||!physical.includes(b)||a===b||seen.has(a)||seen.has(b)||!integer(press,5,25)||!integer(release,150,250))fail()
   seen.add(a);seen.add(b)
   return {a,b,press,release}
 })}
 return out
}
export function importedMappings(src){
 const opt=optionsFor()
 const layers=[src.keyCodeDefault,src.keyCodeFn1,src.keyCodeFn2]
 if(!layers.every(a=>Array.isArray(a)&&a.length===126))fail()
 for(const [j,l] of layers.entries())for(const k of physical){
    const v=l[k]
    if(!v?.keyMapped)continue
    opt.map.layers[j][k]=v.groupId+':'+v.groupIndex
 }
 opt.map.enabled=true
 return readOptions(opt)
}
export function mix(a,b,t){
 t=clamp(t,0,1)
 return '#'+[1,3,5].map(i=>Math.round(parseInt(a.slice(i,i+2),16)*(1-t)+parseInt(b.slice(i,i+2),16)*t).toString(16).padStart(2,'0')).join('')
}
export function colorStops(l,n=finishIndex()){
 return l.stops??(l.style!=null?stylesFor(n)[l.style].colors:[l.a,l.b])
}
// Explicitly painted keys always keep their exact RGB, including black.
export function customColor(l,id,n){
 if(l.paint[id])return l.paint[id]
 let color
 if(l.pattern==='roles')color=zoneColor(l,id,n)
 else if(l.pattern==='zone'&&indices('WASD').includes(id))color=l.accent
 else if(l.pattern==='solid')color=colorStops(l,n)[0]
 else{
    const factor=position(l.pattern,...coords[id])
    color=l.style==null&&!l.stops?mix(l.a,l.b,factor):interpolate(colorStops(l,n),factor)
 }
 return saturate(color,l.saturation)
}
export const useRT=p=>p.keys_array.some(k=>k.downstroke||k.upstroke)
export function defaultsForLayer(map,layer){
 const result=model.layers[layer].map(([keyCmd,keyCode,keyType])=>({keyCmd,keyCode,keyType}))
 for(const [id,c] of Object.entries(map.layers[layer])){
    const [,keyCmd,keyCode,keyType]=command(c)
    result[id]={keyCmd,keyCode,keyType}
 }
 if(model.id===603&&layer===0)result[116]={keyCmd:255,keyCode:255,keyType:3}
 if(model.id===603&&layer===1)result[63]={keyCmd:254,keyCode:254,keyType:3}
 return result
}
export function titleFor(id,j,map){
 const cmd=map.layers[j][id]
 if(cmd)return command(cmd)[0]
 const triple=model.layers[j][id]
 const name=actions.flat().find(a=>a.slice(1).every((v,i)=>triple[i]===v))?.[0]
 return j===0?label(id):name||'Штатная'
}
