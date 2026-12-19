import {model,physical} from './keyboard.js'
import {tones,customColor} from './profile.js'
import {rgb as parseColor} from './spectrum.js'
import {lang} from './language.js'
import {storage} from './storage.js'

// A snapshot contains only the settings for this session. Never send raw
// reports, names of profiles, identifiers of users or device paths.
export function trayPlan(app,config,device,applied,prior){
 const saved=app.saved(),entries=app.entries(),info=device.info
 const ids=[...new Set([app.current(),...config.rules.map(rule=>rule.profile),...(prior?[prior]:[])])]
 const profiles=ids.map(id=>{
   const profile=entries.find(p=>p.id===id)?.profile
   if(!profile||profile.studio.plus.enabled)throw Error('profile')
   const keys=profile.keys_array.map(k=>[k.action_point,k.downstroke,k.upstroke].map(x=>Math.round(x*10)))
   const light=tones(profile.studio.light,saved.caseIndex)
   if(!light.enabled)return {keys,light:null}
   const {mode,speed,brightness,color}=light
   const rgb=mode===21?physical.map(i=>parseColor(customColor(light,i,saved.caseIndex))):[]
   return {keys,light:{mode,brightness,speed,color,rgb}}
 })
 const token=crypto.randomUUID().replaceAll('-','')
 const rules=config.rules.map(r=>({name:r.name,profile:ids.indexOf(r.profile)}))
 const plan={model:model.id,product:info.product,sig:info.sig,firmware:info.firmware,lang,token,
    hold:config.hold,restore:config.restore,profiles,rules,current:0,
    prior:prior?ids.indexOf(prior):null,applied:applied>=0?applied:null}
 if(plan.applied!==null&&rules[applied]?.profile!==0)throw Error('changed')
 // Keep just the local ID mapping so the editor can recover the pre-game
 // profile even when it reconnects to an already active game.
 storage.setItem('tray.session',JSON.stringify({token,ids,model:model.id,product:info.product,sig:info.sig,fw:info.fw,rules:config.rules}))
 return plan
}
