// The factory presets and last saved settings are separate. A draft belongs
// to the editor only. Keep the same IDs for shortcuts, games and comparisons.
function equal(a,b){
 if(a===b)return true
 if(!a||!b||typeof a!=='object'||typeof b!=='object'||Array.isArray(a)!==Array.isArray(b))return false
 const keys=Object.keys(a)
 return keys.length===Object.keys(b).length&&keys.every(k=>Object.hasOwn(b,k)&&equal(a[k],b[k]))
}
function comparable(profile){
 const {studio,keys_array}=profile
 const light={...studio.light}
 // The case finish belongs to the device. Unpinned colors follow it.
 for(const k of ['a','b','accent','brush'])if(!light.fixed.includes(k))delete light[k]
 return {keys_array,studio:{...studio,light}}
}

export function builtInProfiles(factory,stored,validate,onInvalid){
 const templates=new Map(factory.map(p=>[p.id,p.profile]))
 let saved={}
 function matches(id,profile){
    return equal(comparable(profile),comparable(templates.get(id)))
 }
 const override=(id,profile)=>!profile||matches(id,profile)?null:profile
 for(const [id,original] of templates){
    if(!stored||!Object.hasOwn(stored,id))continue
    try{
       const p=validate(stored[id])
       if(p.studio.light.role!==original.studio.light.role)throw Error('Mismatched profile')
       p.showname=original.showname
       if(!matches(id,p))saved[id]=p
    }catch{onInvalid(id)}
 }
 return {
    entries:()=>factory.map(v=>saved[v.id]?{...v,profile:saved[v.id]}:v),
    original:id=>templates.get(id),
    modified:id=>Object.hasOwn(saved,id),
    saved:()=>saved,
    override,
    // Update the visible list only after storage accepts the change.
    write(id,profile,persist){
       if(!templates.has(id))return false
       const next={...saved}
       if(!override(id,profile))delete next[id]
       else next[id]=profile
       if(!persist(next))return false
       saved=next
       return true
    }
 }
}
