import {storage} from './storage.js'

// Only these keys belong to a DrunkDeer backup. Keep device sessions, the
// rolling history, other brands and the original 4.1 data outside the journal.
export const scoped=/^(studio\.(profile\.\d+|selected\.\d+|a75\.ansi\.v1|model|rgb\.(?:scenes\.\d+|favorites|recent))|finish\.\d+|games\.\d+|dd\.theme|current_iso)$/
const pending='restore.pending'
const gate='ks5:backup-gate',reader='ks5:active-editor'
export const recoveryPending=()=>storage.getItem(pending)!==null
const editorCount=async()=>(await navigator.locks.query()).held.filter(lock=>lock.name===reader).length

export function localData(){
 const map={}
 for(const key of storage.keys())if(scoped.test(key))map[key]=storage.getItem(key)
 return map
}

function put(key,value){
 if(storage.getItem(key)!==value)storage.setItem(key,value)
 if(storage.getItem(key)!==value)throw Error('Storage write failed')
}
function replace(map,recovering=false){
 const extra=storage.keys().filter(key=>scoped.test(key)&&!Object.hasOwn(map,key))
 // Rollback releases new keys and shrinks changed values before growing old
 // ones, so it fits even when the last write used all remaining space.
 if(recovering)for(const key of extra)storage.removeItem(key)
 const delta=([key,value])=>value.length-(storage.getItem(key)?.length||0)
 for(const [key,value] of Object.entries(map).sort((a,b)=>delta(a)-delta(b)))put(key,value)
 if(!recovering)for(const key of extra)storage.removeItem(key)
 if(extra.some(key=>storage.getItem(key)!==null))throw Error('Storage removal failed')
}
function recover(){
 const {map,token}=JSON.parse(storage.getItem(pending))
 if(typeof token!=='string'||!token||!map||Array.isArray(map)||typeof map!=='object'||
    Object.entries(map).some(([k,v])=>!scoped.test(k)||typeof v!=='string'))throw Error('Invalid recovery data')
 // The single write of the undo history commits the replacement. If the
 // window closed after that write, the new set is already complete.
 let last
 try{last=JSON.parse(storage.getItem('dd31.copies'))?.[0]}catch{}
 if(last?.reason!=='restore'||last.token!==token)replace(map,true)
 storage.removeItem(pending)
 if(recoveryPending())throw Error('Recovery incomplete')
}

// Standby tabs have no editor. Register only after the user enters one.
// Registering and replacing are serialized so no editor starts mid-restore.
export async function openEditor(){
 if(!navigator.locks){
    if(recoveryPending())throw Error('Recovery needs Web Locks')
    return
 }
 await navigator.locks.request(gate,async()=>{
    if(recoveryPending()){
       if(await editorCount())throw Error('Recovery in another editor')
       recover()
       document.documentElement.classList.toggle('dark',storage.getItem('dd.theme')==='dark')
    }
    await new Promise((ready,fail)=>{
       navigator.locks.request(reader,{mode:'shared'},()=>new Promise(release=>{
          window.addEventListener('pagehide',release,{once:true})
          window.addEventListener('pageshow',event=>{if(event.persisted)location.reload()})
          ready()
       })).catch(fail)
    })
 })
}

export async function restoreSnapshot(map,copies,canRestore){
 if(!navigator.locks)return 'unsupported'
 return navigator.locks.request(gate,async()=>{
    if(await editorCount()!==1||!canRestore())return 'busy'
    if(recoveryPending())throw Error('Restart required')
    const old=localData(),token=crypto.randomUUID()
    const history=[{reason:'restore',ms:Date.now(),map:old,token},...copies()].slice(0,10)
    put(pending,JSON.stringify({map:old,token}))
    try{
       replace(map)
       put('dd31.copies',JSON.stringify(history))
    }catch(error){
       recover()
       throw error
    }
    storage.removeItem(pending)
    return 'ok'
 })
}
