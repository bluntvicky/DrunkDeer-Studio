import {storage} from './storage.js'

// Only the changed profile and explicitly edited layout settings may replace
// values from the latest collection. Compare the raw records, before the editor
// normalises colors, defaults and shared bindings.
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b)
const record=(store,id)=>id.startsWith('b')?store.builtIns?.[id]:store.user?.find(v=>v.id===id)?.profile

export function mergeProfile(base,current,change){
 const {id,profile}=change
 if(!same(base.drafts,current.drafts)&&!change.creating)return null
 if(!same(record(base,id),record(current,id)))return null
 const next={user:[],builtIns:{},sharedMap:null,...current}
 for(const field of ['sharedMap','caseIndex']){
    if(!Object.hasOwn(change,field))continue
    if(!same(base[field]??null,current[field]??null)&&!same(change[field],current[field]))return null
    next[field]=change[field]
 }
 if(id.startsWith('b')){
    next.builtIns={...next.builtIns}
    if(profile)next.builtIns[id]=profile
    else delete next.builtIns[id]
 }else{
    const index=next.user.findIndex(v=>v.id===id)
    if(change.creating?index>=0||!profile:index<0)return null
    if(profile&&next.user.some(v=>v.id!==id&&v.profile.showname.toLowerCase()===profile.showname.toLowerCase()))return null
    next.user=next.user.slice()
    if(!profile)next.user.splice(index,1)
    else if(index<0)next.user.push({id,profile,art:'folder'})
    else next.user[index]={...next.user[index],profile}
 }
 return next
}

// Chromium can grant a Web Lock before a peer's localStorage cache catches
// up. Publish a fixed-size marker *after* the collection. Its counterpart in
// IndexedDB is serialized across renderer processes. No profiles go there.
// Keep the last confirmed ID too, in case the tab closes after localStorage
// succeeds but before the IndexedDB transaction commits.
function openLock(name){
 return new Promise((resolve,reject)=>{
    const request=indexedDB.open(name,1)
    request.onupgradeneeded=()=>request.result.createObjectStore('lock')
    request.onerror=()=>reject(request.error)
    request.onsuccess=()=>resolve(request.result)
 })
}
const stale=Symbol('stale')
function transact(db,marker,write){
 return new Promise((resolve,reject)=>{
    const tx=db.transaction('lock','readwrite')
    const store=tx.objectStore('lock')
    const read=store.get(0)
    let result
    tx.oncomplete=()=>resolve(result)
    tx.onabort=()=>reject(tx.error)
    read.onsuccess=()=>{
       try{
          const seen=storage.getItem(marker)
          if(read.result&&!seen?.split('/').includes(read.result)){result=stale;return}
          if(!write){result=true;return}
          const revision=crypto.randomUUID()
          const stamp=revision+'/'+(read.result||revision)
          // Reserve the space before a profile can consume the remaining quota.
          if(!seen)storage.setItem(marker,'-'.repeat(stamp.length))
          result=write()
          if(result){
             storage.setItem(marker,stamp)
             store.put(revision,0)
          }
       }catch(e){reject(e);tx.abort()}
    }
 })
}
export async function lockProfiles(key,write,prepare){
 const name='ks5:profiles:'+key
 async function run(){
    const db=await openLock(name)
    async function synced(action){
       const deadline=performance.now()+2000
       for(;;){
          const result=await transact(db,'revision.'+key,action)
          if(result!==stale)return result
          if(performance.now()>=deadline)throw Error('Profile storage out of sync')
          await new Promise(resolve=>setTimeout(resolve,20))
       }
    }
    try{
       // IndexedDB cannot span an await. Recheck after the asynchronous USB
       // operation, including on browsers without Web Locks.
       if(prepare){
          await synced()
          if(!await prepare())return false
       }
       return await synced(write)
    }finally{db.close()}
 }
 return navigator.locks?navigator.locks.request(name,run):run()
}
