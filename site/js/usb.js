import {storage as localStorage} from './storage.js'
import {supportsRead,readFromDevice,hexRGB} from './readback.js'
import {$,toast,message,modal} from './ui.js'
import {codec,filters,legacyPairs} from './protocol.js'
import {model,identify as matchModel,physical,fullName} from './keyboard.js'
import {useRT,tones,customColor,defaultsForLayer,effect,hasKnob,readOptions,command} from './profile.js'
let hid=null,request=null,reading=false,writing=false,choosing=false,tracking=null,stopping=null
export const device={info:null,track,stop,lastSent:{}}
const send=(d,packet)=>d.sendReport(4,packet)
function receive(event){
 if(event.reportId!==4||!event.data.byteLength||event.target!==hid)return
 const v=event.data,b=new Uint8Array(v.buffer,v.byteOffset,v.byteLength)
 if((b[0]===183||b[0]===253&&b[1]===6)&&tracking){tracking.frame(b);return}
 if(request?.parse){
    const task=request
    try{
       const result=task.parse(b)
       if(result!==undefined)task.end(null,result)
    }catch(e){task.end(e)}
    return
 }
 if(request&&b[0]===request.op&&!(b[0]===253&&[8,10,11].includes(b[1])))request.end(null,b)
}
function exchange(packet,parse){
 if(!hid?.opened||request||tracking)throw Error('Соединение занято или потеряно.')
 const d=hid
 return new Promise((resolve,reject)=>{
    const task={op:packet[0],parse,end:(err,reply)=>{
       if(request!==task)return
       clearTimeout(timer);request=null
       if(err)reject(err);else resolve(reply)
    }}
    request=task
    const timer=setTimeout(()=>task.end(Error('Устройство не ответило. Переподключите USB-кабель.')),3200)
    send(d,packet).catch(e=>task.end(e))
 })
}

async function identify(){
 const b=await exchange(codec({}).sendIdentityData())
 if(b.length<20||b[1]!==2||b[2]!==0)throw Error('Не получен идентификатор DrunkDeer.')
 const sig=[b[4],b[5],b[6]].join('.'),matches=matchModel(sig)
 if(!matches.length)throw Error('Модель отсутствует в таблице Antler 1.1.12. Изменения не отправлены.')
 const active=matches.find(x=>String(x.id)===localStorage.getItem('current_iso'))||matches.find(x=>x.id===model.id)||matches[0]
 const digits=String(b[8])+b[7],fw=Number(digits)
 if(!fw||b[8]===255||b[7]===255)throw Error('Не удалось определить версию прошивки.')
 return {sig,product:hid.productId,vendor:hid.vendorId,firmware:[b[7],b[8]],model:active.id,iso:matches.length>1,fw,digits,high:fw>=active.high,modern:active.modern,rt:!!b[16],turbo:!!b[15],rdt:!!b[18],lw:!!b[19],match:!!b[30],matchMode:b[31],replace:!!b[32],readAt:Date.now()}
}
function display(){
 const online=!!device.info
 $('status').classList.toggle('online',online)
 document.querySelector('.device').classList.toggle('connected',online)
 $('status').textContent=online?'Подключена · 0.'+device.info.digits:'Не подключена'
 $('connect').querySelector('span').textContent=online?'Отключить':'Подключить'
 $('connect').title=online?'Отключить клавиатуру':'Подключить клавиатуру по USB'
 $('connect').disabled=choosing||reading||writing

}
async function disconnect(){
 const d=hid
 request?.end(Error('USB-соединение прервано.'))
 if(tracking)tracking.fail('Связь с клавиатурой прервана.')
 await stop()
 hid=null;device.info=null;device.lastSent={};display()
 document.dispatchEvent(new Event('studio-disconnect'))
 if(d){d.removeEventListener('inputreport',receive);if(d.opened)await d.close().catch(()=>{})}
 releaseLock()
}

// Do not let two Studio windows issue commands to the same keyboard.
let unlock=null
async function takeLock(){
 if(!navigator.locks)return true
 return new Promise((ok,fail)=>{
    navigator.locks.request('drunkdeer-studio-device',{ifAvailable:true},lock=>{
       if(!lock){ok(false);return}
       return new Promise(done=>{unlock=done;ok(true)})
    }).catch(fail)
 })
}
function releaseLock(){unlock?.();unlock=null}
async function trayRequest(body){
 const res=await fetch('/api/tray',{method:'POST',headers:{'X-Studio':'desktop-3','Content-Type':'application/json'},body:JSON.stringify(body)})
 if(!res.ok)throw Error('tray')
 const data=await res.json()
 if(data.error)throw Error(data.error)
 return data
}

// Keep the Web Lock while Windows verifies the same device. On cancellation
// reacquire the web connection before allowing edits or automatic writes.
export async function playInTray(plan){
 if(!hid?.opened||inUse()||!device.info||!device.tray)throw Error('busy')
 const d=hid,old=device.info
 choosing=true;display()
 try{
   await d.close()
   const result=await trayRequest({action:'start',plan})
   if(!result.started)throw Error('device')
   d.removeEventListener('inputreport',receive)
   hid=null;device.info=null;device.lastSent={}
 }catch(error){
   try{
     if(d!==hid)throw Error('changed')
     // A lost response might mean the native session actually started.
     await trayRequest({action:'take'})
     if(!d.opened)await d.open()
     const info=await identify()
     if(info.model!==old.model||info.sig!==old.sig||info.fw!==old.fw)throw Error('changed')
     device.info=info
   }catch{await disconnect();throw Error('device')}
   throw error
 }finally{choosing=false;display()}
}
const known=d=>filters.some(f=>f.vendorId===d.vendorId&&f.productId===d.productId&&d.collections?.some(c=>c.usagePage===f.usagePage&&c.usage===f.usage))
export async function connect(boot,auto){
 if(choosing||reading||writing||auto&&(hid||modal.open))return
 if(hid){await disconnect();return}
 if(!navigator.hid?.requestDevice||!window.isSecureContext)return message('Нужен WebHID','Откройте локальный адрес в Chrome или Edge на компьютере с клавиатурой. Редактор и тест по ритму доступны без USB.')
 choosing=true;display()
 try{
   const chosen=auto||(await navigator.hid.requestDevice({filters}))[0]
   if(!chosen)return
   if(!known(chosen))throw Error('Неизвестный USB-идентификатор.')
   if(!await takeLock())throw Error('Клавиатура занята в другом окне Studio. Отключите её там перед подключением здесь.')
   // The native worker must finish its transaction and release USB first.
   const owner=location.origin==='http://127.0.0.1:17876'?await trayRequest({action:'take'}):{}
   device.tray=owner.available===true
   hid=chosen
   if(!hid.opened)await hid.open()
   hid.addEventListener('inputreport',receive)
   const info=await identify()
   device.info=info
   if(info.model!==model.id&&boot(info.model)===false)throw Error('Сначала сохраните или сбросьте текущие изменения.')
   document.dispatchEvent(new CustomEvent('studio-device',{detail:info}))
   toast(fullName(model)+' подключена. Открыт локальный профиль.',4600)
   if(owner.resume)document.dispatchEvent(new CustomEvent('studio-resume',{detail:owner.resume}))
   localStorage.removeItem('tray.session')
 }catch(e){
   await disconnect()
   if(!auto&&e.name!=='NotFoundError')message('Не удалось подключиться',e.name==='Error'?e.message:'Закройте другие конфигураторы и проверьте USB-кабель.')
 }finally{choosing=false;display()}
}
export function autoConnect(boot,skipFirst=false){
 const api=navigator.hid
 if(!api?.getDevices)return
 async function detect(){
   try{
     const devices=(await api.getDevices()).filter(d=>known(d)&&d.collections?.some(c=>c.usagePage===65280&&c.usage===0))
     if(devices.length===1)await connect(boot,devices[0])
   }catch{}
 }
 api.addEventListener('connect',detect)
 if(!skipFirst)detect()
}
navigator.hid?.addEventListener('disconnect',e=>{if(e.device===hid){disconnect();toast('Клавиатура отключена')}})
function track(onFrame,onError){
 if(!hid?.opened||!device.info||device.info.turbo||reading||writing||request||stopping||tracking)return onError('Данные датчиков сейчас недоступны. Проверьте подключение и отключите Turbo.')
 const d=hid,modern=device.info.modern,scale=modern?200:device.info.high?100:10,pack=codec(device.info)
 let parts=0,timeout,again
 const values=new Float32Array(126)
 const poll=()=>{
    if(tracking!==session)return
    parts=0
    timeout=setTimeout(()=>session.fail('Не удалось получить полный кадр датчиков. Проверьте USB или выберите тест по ритму.'),2400)
    send(d,pack.sendTrackingStartData()).catch(()=>session.fail('Клавиатура не отвечает на запрос датчиков.'))
 }
 const session={d,pack,cancel(){clearTimeout(timeout);clearTimeout(again)},fail(msg){if(tracking===session){stop();onError(msg)}},
 frame(b){

    if(modern?b[0]!==253:b[0]!==183)return
    const part=b[modern?2:3],end=modern?4:2,width=modern?30:59,count=part===end?126-end*width:width,mask=modern?31:7
    if(part>end||b.length<(modern?count*2+3:count+4)||parts===mask)return
    for(let i=0;i<count;i++){
       const raw=modern?b[3+2*i]+256*b[4+2*i]:b[i+4]
       values[part*width+i]=raw<(modern?40:2)?0:raw/scale
    }
    parts|=1<<part
    if(parts===mask){
       clearTimeout(timeout)
       onFrame(values)
       if(tracking===session)again=setTimeout(poll,20)
    }
 }}
 tracking=session;poll()
}
function stop(){
 if(!tracking)return stopping||Promise.resolve()
 const t=tracking;tracking=null;t.cancel()
 if(!t.d.opened)return Promise.resolve()
 stopping=send(t.d,t.pack.sendTrackingStopData()).catch(()=>{}).then(()=>new Promise(r=>setTimeout(r,120))).finally(()=>{stopping=null})
 return stopping
}

// Scope is limited to the sections explicitly authorised in this session.
export function plan(profile,info,sections){
 if(info.model!==model.id||!matchModel(info.sig).includes(model)||profile.storagename!==model.prefix+'1')throw Error('Профиль и подключённая модель не совпадают.')
 if(info.iso&&Number(localStorage.getItem('current_iso'))!==model.id)throw Error('Подтвердите вариант ISO в списке моделей перед записью.')
 const {map,plus:p,light}=readOptions(profile.studio)
 const l=tones(light,profile.caseIndex)
 const applyPlus=sections.plus
 const special=applyPlus?p.kind!=='off':info.rdt||info.lw
 const turbo=applyPlus?p.turbo:info.turbo
 if(special&&!applyPlus&&(sections.map||sections.sense))throw Error('Активны функции RT Plus. Включите раздел «Режимы» и проверьте его параметры перед записью.')
 if(applyPlus&&special&&(!p.pairs.length||info.fw<model.rtp))throw Error('Для RT Plus нужны совместимая прошивка и хотя бы одна пара клавиш.')
 if(applyPlus&&p.match!==255&&(!info.modern||model.id!==603&&info.fw<37))throw Error('Для RT Match нужна поддерживаемая прошивка.')
 if(sections.light&&info.fw<model.minimum)throw Error('Недостаточная версия прошивки для подсветки. Проверьте обновления в Antler.')
 if(sections.light&&turbo&&![1,21].includes(l.mode))throw Error('В режиме Turbo доступна только статическая карта. Отключите Turbo или выберите «Своя подсветка».')
 if(sections.knobs&&(!hasKnob()||info.fw<63))throw Error('Изменение регулятора доступно на A75 Ultra и Master с прошивкой 0.63 или новее.')
 if(applyPlus&&!info.modern&&(special||info.lw||info.rdt)&&!sections.map)throw Error('На этой модели RT Plus использует основной слой. Выберите также «Назначения» и проверьте его перед записью.')
 const flags={rapidTriggerMode:!!(special||(sections.sense?useRT(profile):info.rt)),turboMode:turbo,
   lwMode:applyPlus?p.kind==='lw':info.lw,rdtMode:applyPlus?p.kind==='rdt':info.rdt,RTMatch:applyPlus?p.match!==255:info.match}
 const enc=codec(info,flags),packets=[]
 if(sections.sense){
   for(const fn of [enc.sendActionPointData,enc.sendDownStokeData,enc.sendUpStrokeData])
     for(let i=0;i<(info.modern?5:3);i++)packets.push(fn(profile.keys_array,i))
 }
 if(sections.sense||applyPlus){
   if(flags.rapidTriggerMode!==info.rt||applyPlus)packets.push(enc.sendCommonData())
 }
 const layers=sections.map?[0,1,2].map(j=>defaultsForLayer(map,j)):null
 const addLayer=(keys,n)=>{for(let part=1;part<=14;part++)packets.push(enc.sendRemapKeyData(keys,part,n))}
 if(sections.map)layers.forEach((v,j)=>addLayer(v,j+1))
 if(sections.knobs)map.knobs.forEach((c,j)=>{
   const a=command(c)
   packets.push(enc.sendKnobEventData(a?{remapItem:{keyCmd:a[1],keyCode:a[2],keyType:a[3]}}:null,j+1,a?1:0))
 })
 if(applyPlus){
    const pairs=p.pairs.map(({a,b,press,release})=>{
       const u=profile.keys_array[a].upstroke
       return {mainKey:{value:a,upstroke:u},triggerKey:{value:b},isRdtEnabled:p.kind==='rdt',x2Active:u+press/100,x2Reset:u+release/100}
    })
    if(info.modern){
       if(special||info.lw||info.rdt)packets.push(enc.sendClearRtpData(flags.lwMode?1:flags.rdtMode?2:0))
       if(special)packets.push(flags.lwMode?enc.sendCreateLwData(pairs):enc.sendCreateRdtData(pairs))
       if(p.match!==255||info.match)packets.push(enc.sendRtModeDate(p.match))
       if(flags.lwMode&&p.replace!==info.replace)packets.push(enc.sendLwReplaceData(+p.replace))
    }else if(special||info.lw||info.rdt){
       if(special){
          const {firstStepParams,rtpSettings}=legacyPairs(pairs,layers[0])
          addLayer(firstStepParams,1)
          packets.push(enc.sendClearRTPData())
          for(const r of rtpSettings)packets.push(enc.sendRTPAuthorityData(r.rtpNumber),enc.sendRTPAuthorityDownloadData(r.rtpNumber,r.keyCode))
       }else packets.push(enc.sendClearRTPData())
    }
 }
 if(sections.light){
    const mode=effect(l.mode)
    if(l.mode===21){
       const pixels=physical.flatMap(i=>[128+i,...customColor(l,i,profile.caseIndex).slice(1).match(/../g)])
       for(let j=0;j<(model.rows.length===5&&model.id!==603?6:7);j++)
         packets.push(enc.sendTurboLedModeData(+turbo,info.modern?19:model.effects.length-2,pixels.slice(j*52,j*52+52),l.brightness))
    }else packets.push(enc.sendLedModeData(0,mode.code,mode.speed?l.speed:0,l.mode===1?0:l.brightness,mode.color?l.color:0))
    if(l.strip&&model.id===603){
       const t=l.strip
       packets.push(enc.sendSetLedData(t.mode,t.brightness,t.speed,t.color))
    }
 }
 if(!packets.length)throw Error('Выберите хотя бы один раздел.')
 return {packets,flags}
}
window.addEventListener('pagehide',()=>{stop();releaseLock()})
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()})
window.addEventListener('beforeunload',event=>{if(writing){event.preventDefault();event.returnValue=true}})
display()

export const inUse=()=>!!(request||reading||writing||choosing||tracking||stopping)
// Serialize a complete read against live edits, game switching and sensor polling.
// An interrupted read never updates the profile or returns a partial table.
export async function readKeyboard(kind,signal){
 const previous=device.info,d=hid
 if(inUse()||!d?.opened||previous?.model!==model.id||!supportsRead(previous,kind))throw Error('unavailable')
 reading=true;display()
 try{
    const check=()=>{
       if(signal?.aborted||d!==hid||device.info!==previous||model.id!==previous.model)throw Error('cancelled')
    }
    check()
    const info=await identify()
    check()
    if(previous.sig!==info.sig||previous.fw!==info.fw||previous.model!==info.model||!supportsRead(info,kind))throw Error('changed')
    const values=await readFromDevice(info,kind,physical,({packet,receive})=>{
       check()
       return exchange(packet,receive)
    })
    check()
    return {source:'device',time:Date.now(),values}
 }finally{reading=false;display()}
}

// Record exactly the transmitted units after acknowledgement, only for this connection.
function rememberSent(packets,info){
 const time=Date.now(),result={...device.lastSent}
 const colors={},travel={},op=info.modern?253:182
 const scale=info.modern?200:info.high?100:10
 for(const p of packets){
    if(p[0]===op&&[1,4,5].includes(p[1])){
       const field=({1:'action_point',4:'downstroke',5:'upstroke'})[p[1]]
       const width=info.modern?30:59,start=width*p[info.modern?2:3]
       for(let i=0;i<width&&start+i<126;i++){
          const n=info.modern?p[3+i*2]+256*p[4+i*2]:p[4+i]
          const key=travel[start+i]??={}
          key[field]=n/scale
       }
    }
    if(p[0]===174){
       const custom=p[7]===255
       result.effect={source:'studio-sent',time,values:{effectCode:p[4],speed:p[5],brightness:p[6],colorIndex:custom?null:p[7]}}
       delete result.rgb
       if(custom)for(let j=8;j<60&&p[j]!==255;j+=4){
          if(p[j]>=128)colors[p[j]-128]=hexRGB(p.slice(j+1,j+4))
       }
    }
 }
 if(physical.every(i=>colors[i]))result.rgb={source:'studio-sent',time,values:colors}
 if(physical.every(i=>travel[i]))result.sense={source:'studio-sent',time,values:Object.fromEntries(physical.map(i=>[i,travel[i]]))}
 device.lastSent=result
}
export async function automaticWrite(profile,parts){
 if(!device.info||inUse())throw Error('Клавиатура занята или отключена.')
 const previous=device.info
 let started=false
 writing=true;display()
 try{
    const info=await identify()
    if(previous.sig!==info.sig||info.model!==model.id||info.fw!==previous.fw)throw Error('Устройство изменилось.')
    const {packets,flags}=plan(profile,info,parts)
    for(const p of packets){
       started=true
       const ack=await exchange(p)
       if(ack.length<3||p[0]===160&&(ack[1]!==2||ack[2]!==4)||p[0]===181&&(ack.length<11||!!ack[8]!==flags.rapidTriggerMode))throw Error('Неожиданный ответ на команду.')
    }
    device.info=await identify()
    if(device.info.sig!==info.sig||device.info.model!==info.model||device.info.fw!==info.fw)throw Error('Устройство изменилось.')
    if((parts.sense||parts.plus)&&device.info.rt!==flags.rapidTriggerMode)throw Error('Не подтверждён режим Rapid Trigger.')
    rememberSent(packets,info)
 }catch(err){
    if(started)await disconnect()
    throw Error((started?'Возможна частичная запись. ':'')+err.message)
 }finally{writing=false;display()}
}
