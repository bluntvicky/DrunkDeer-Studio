import {scoped} from './restore.js'
import {checkLayout} from './keyboard.js'
import {keyForStore,optionsFor,readOptions} from './profile.js'
import {isHex,styleCount} from './spectrum.js'

const object=v=>v!==null&&typeof v==='object'&&!Array.isArray(v)
const profileId=id=>typeof id==='string'&&/^(b[0-5]|u[0-9a-f-]+)$/.test(id)
const finish=n=>Number.isInteger(n)&&n>=0&&n<=6
function requireValid(value){
 if(!value)throw Error('Invalid backup')
}
function profiles(data,validate){
 requireValid(object(data)&&(data.builtIns!==undefined||data.user!==undefined||data.drafts!==undefined))
 if(data.id!==undefined)requireValid(profileId(data.id))
 if(data.caseIndex!==undefined)requireValid(finish(data.caseIndex))
 if(data.sharedMap!=null)readOptions({...optionsFor(),map:data.sharedMap})
 if(data.builtIns!==undefined){
    requireValid(object(data.builtIns))
    for(const [id,p] of Object.entries(data.builtIns)){
       requireValid(/^b[0-5]$/.test(id)&&validate(p).studio.light.role===Number(id[1]))
    }
 }
 if(data.user!==undefined){
    requireValid(Array.isArray(data.user))
    const seen=new Set()
    for(const entry of data.user){
       requireValid(profileId(entry.id)&&entry.id.startsWith('u')&&!seen.has(entry.id))
       seen.add(entry.id)
       validate(entry.profile)
    }
 }
 if(data.drafts!==undefined){
    requireValid(object(data.drafts))
    for(const [id,p] of Object.entries(data.drafts)){
       requireValid(profileId(id))
       validate(p)
    }
 }
}

export function prepareBackup(source,validate){
 requireValid(object(source))
 const map={}
 for(const [key,value] of Object.entries(source)){
    if(!scoped.test(key))continue
    requireValid(typeof value==='string')
    map[key]=value
    if(key==='dd.theme')requireValid(['dark','light'].includes(value))
    else if(key==='current_iso')requireValid(['751','752','753'].includes(value))
    else if(key==='studio.rgb.favorites'||key==='studio.rgb.recent'){
       const colors=JSON.parse(value)
       requireValid(Array.isArray(colors)&&colors.length<=12&&colors.every(isHex))
    }else{
       const suffix=key==='studio.a75.ansi.v1'?'75':key==='studio.model'?value:key.split('.').at(-1)
       const id=Number(suffix)
       requireValid(suffix===String(id))
       checkLayout(id,template=>{
          if(key==='studio.model')return
          if(key.startsWith('finish.'))return requireValid(/^[0-6]$/.test(value))
          if(key.startsWith('studio.selected.'))return requireValid(profileId(value))
          const parsed=JSON.parse(value)
          if(key.startsWith('games.')){
             requireValid(object(parsed)&&Array.isArray(parsed.rules)&&parsed.rules.length<=40)
             for(const rule of parsed.rules)requireValid(typeof rule.name==='string'&&/^[a-zA-Z0-9._ ()+\-]{1,104}\.exe$/i.test(rule.name)&&profileId(rule.profile))
             map[key]=JSON.stringify({...parsed,enabled:false,hardware:false})
          }else if(key.startsWith('studio.rgb.scenes.')){
             requireValid(Array.isArray(parsed))
             for(const scene of parsed){
                requireValid(scene.light?.mode===21)
                readOptions({...optionsFor(),light:scene.light})
                if(scene.preset!=null)requireValid(Number.isInteger(scene.preset)&&scene.preset>=0&&scene.preset<styleCount&&finish(scene.finish))
                else requireValid(typeof scene.title==='string'&&scene.title.trim()&&scene.title.length<=36)
             }
          }else{
             requireValid(key===keyForStore())
             profiles(parsed,p=>validate(p,template))
          }
       })
    }
 }
 requireValid(Object.keys(map).length)
 return map
}
