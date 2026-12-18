import {storage as localStorage} from './storage.js'
import {model} from './keyboard.js'
import {copy,safeSave} from './ui.js'
import {optionsFor,readOptions} from './profile.js'
import {finishIndex} from './themes.js'
import {styleCount,stylesFor} from './spectrum.js'

// A profile owns a snapshot. Editing the library never repaints other profiles.
const key=()=>'studio.rgb.scenes.'+model.id
export function library(){
 const entries=[]
 try{
   const raw=JSON.parse(localStorage.getItem(key())||'[]')
   if(!Array.isArray(raw))return []
   for(const item of raw){
     if(item?.light?.mode!==21)continue
     try{
       const light=readOptions({...optionsFor(),light:item.light}).light
       if(item.preset!=null){
          if(!Number.isInteger(item.preset)||item.preset<0||item.preset>=styleCount||
             !Number.isInteger(item.finish)||item.finish<0||item.finish>6)continue
          entries.push({preset:item.preset,finish:item.finish,light})
       }else if(typeof item.title==='string'&&item.title.trim()&&item.title.length<=36){
          entries.push({title:item.title,light})
       }
     }catch{continue}
   }
 }catch{return []}
 return entries
}
export function presetFor(light){
 return light.customScene==null?light.preset??light.style:null
}
export function overrideFor(list,preset,n=finishIndex()){
 return list.find(item=>item.preset===preset&&item.finish===n)
}
export function linkScene(l,item){
 delete l.preset
 delete l.customScene
 if(item.preset!=null)l.preset=item.preset
 else l.customScene=item.title
}
export function applyScene(l,item){
 const {role,strip}=l
 const saved=copy(item.light)
 // Replace all optional fields too, even when loading a scene from Studio 3.
 for(const k of Object.keys(l))delete l[k]
 Object.assign(l,saved,{role,strip,enabled:true})
 linkScene(l,item)
}
export function usePreset(l,i,restore=false,n=finishIndex()){
 const style=stylesFor(n)[i]
 const items=library()
 const over=!restore&&overrideFor(items,i,n)
 if(over)return applyScene(l,over)
 // Keep fresh brush strokes when experimenting with gradients. Paint that
 // belongs to a saved scene should stay in that scene when leaving it.
 const previous=l.customScene?items.find(item=>item.title===l.customScene):overrideFor(items,presetFor(l),n)
 if(previous){
    for(const [id,color] of Object.entries(previous.light.paint)){
       if(l.paint[id]===color)delete l.paint[id]
    }
 }
 linkScene(l,{preset:i})
 Object.assign(l,{mode:21,color:0,pattern:style.pattern,style:i,stops:null,
    saturation:100,accent:style.colors[1],brush:style.colors.at(-1),enabled:true})
 l.fixed=[...new Set([...l.fixed,'accent','brush'])]
 if(restore){
    l.paint={}
    l.brightness=optionsFor().light.brightness
 }
}
export function storeScene(item,light){
 const list=library()
 const found=item.preset!=null?overrideFor(list,item.preset,item.finish):list.find(e=>e.title===item.title)
 const next=list.filter(e=>e!==found)
 if(light){
    const value=copy(light)
    value.strip=null
    linkScene(value,item)
    next.unshift({...item,light:value})
 }
 return safeSave(key(),JSON.stringify(next))
}
