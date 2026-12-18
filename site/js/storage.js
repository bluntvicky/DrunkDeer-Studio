// A separate namespace keeps 4.x usable after testing a beta. Never import an
// outstanding hardware rollback, an active automation or another device's keys.
const prefix='ks5:',ready=prefix+'migrated'
const personal=/^(studio\.(profile\.\d+|a75\.ansi\.v1|model|reconnect|rgb\.(scenes\.\d+|favorites|recent))|finish\.\d+|games\.\d+|dd\.theme|current_iso|dd31\.(auto|lang|notify|motion|before4))$/
export function migrate(db){
 if(db.getItem(ready))return
 const added=[]
 try{
   for(const k of Object.keys(db).filter(k=>personal.test(k))){
     if(db.getItem(prefix+k)!==null)continue
     let value=db.getItem(k)
     if(k.startsWith('games.')){
       try{value=JSON.stringify({...JSON.parse(value),enabled:false,hardware:false})}catch{continue}
     }
     db.setItem(prefix+k,value)
     added.push(prefix+k)
   }
   db.setItem(ready,'1')
 }catch(e){
   for(const k of added)db.removeItem(k)
   throw e
 }
}
export const storage={
 fullKey:k=>prefix+k,
 getItem:k=>globalThis.localStorage.getItem(prefix+k),
 setItem:(k,v)=>globalThis.localStorage.setItem(prefix+k,v),
 removeItem:k=>globalThis.localStorage.removeItem(prefix+k),
 keys:()=>Object.keys(globalThis.localStorage).filter(k=>k.startsWith(prefix)).map(k=>k.slice(prefix.length))
}
