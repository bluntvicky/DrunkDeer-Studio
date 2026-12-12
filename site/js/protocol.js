// WebHID report ID 4. All commands contain 63 unsigned bytes.
// No bootloader, firmware flash or factory reset commands are exposed.
const products=[9090,9091,9092,9094,9095,9103,9104,9105,9108,9139,9140,9141,9142]
export const filters=[...products.map(p=>[0x352d,p]),[6785,8340],[1452,591]]
 .map(([vendorId,productId])=>({vendorId,productId,usagePage:0xff00,usage:0}))
function report(...bytes){
 const data=new Uint8Array(63)
 data.set(bytes)
 return data
}
const bounded=(n,a,b)=>Math.max(a,Math.min(n,b))
function assignment(k,rt){
 if(k.keyType===4)return [248,k.rtpNumber,k.groupNumber,k.posInGroup,+rt]
 if(k.keyType===0)return [k.keyCmd,0,k.keyCode]
 if(k.keyType===3)return [k.keyCmd]
 return [k.keyCmd,k.keyCode]
}
export function codec({modern=false,high=false},mode={}){
 const op=modern?0xfd:0xb6
 const scale=modern?200:high?100:10
 const rt=Boolean(mode.rapidTriggerMode)
 function travel(field,kind){
    return (keys,page)=>{
       const stride=modern?30:59
       const packet=modern?report(op,kind,page):report(op,kind,0,page)
       const view=new DataView(packet.buffer)
       keys.slice(page*stride,(page+1)*stride).forEach((key,i)=>{
          const threshold=kind===1?bounded(key[field],.2,3.3):bounded(key[field],scale===10?0:.01,3.1)
          const units=Math.round(scale*threshold)
          if(modern)view.setUint16(3+i*2,units,true)
          else view.setUint8(4+i,units)
       })
       return packet
    }
 }
 return {
    sendIdentityData:()=>report(0xa0,2),
    sendCommonData:()=>report(181,0,30,1,0,0,1,+!!mode.turboMode,+rt,0,(mode.lwMode?1:0)|(mode.rdtMode?2:0),+!!mode.RTMatch),
    sendActionPointData:travel('action_point',1),
    sendDownStokeData:travel('downstroke',4),
    sendUpStrokeData:travel('upstroke',5),
    sendTrackingStartData:()=>report(op,3,1),
    sendTrackingStopData:()=>report(op,3,0),
    sendRemapKeyData(keys,page,layer){
       const packet=report(160,2,4,page,14,layer)
       const start=9*(page-1)
       keys.slice(start,start+9).forEach((k,i)=>{
          if(k.keyCmd)packet.set([start+i,...assignment(k,rt)],6+i*6)
       })
       packet[60]=165
       return packet
    },
    sendLedModeData:(zone,effect,speed,level,color)=>report(174,1,0,zone,effect,speed,level,color),
    sendTurboLedModeData(turbo,effect,colors,level){
       const packet=report(174,1,turbo,0,effect,6,level,255)
       packet.set(colors.map((v,i)=>i%4?Number.parseInt(v,16):v),8)
       packet[8+colors.length]=255
       return packet
    },
    sendSetLedData:(effect,level,speed,color)=>report(194,32,effect,level,speed,color),
    sendKnobEventData:(event,index,enabled)=>report(193,3,index,enabled,0,...(event?assignment(event.remapItem,rt):[])),
    sendClearRtpData:kind=>report(252,10,kind),
    sendRtModeDate:value=>report(253,12,value),
    sendLwReplaceData:value=>report(252,11,value),
    sendCreateLwData:links=>report(252,1,0,links.length,...links.flatMap(link=>[link.mainKey.value,link.triggerKey.value,0,0])),
    sendCreateRdtData(links){
       const packet=report(252,3,links.length)
       const view=new DataView(packet.buffer)
       links.forEach(({mainKey,triggerKey,x2Active,x2Reset},i)=>{
          const start=3+i*8
          packet.set([mainKey.value,triggerKey.value],start)
          const units=x=>Math.round((x-(mainKey.upstroke||0))*100)*2
          view.setUint16(start+2,bounded(units(x2Active),10,50),true)
          view.setUint16(start+4,bounded(units(x2Reset),300,500),true)
       })
       return packet
    },
    sendClearRTPData:()=>report(170,0,1),
    sendRTPAuthorityData:index=>report(167,index,0,43,1),
    sendRTPAuthorityDownloadData(index,code){
       const data=report(168,index,1,1,1,38,1)
       data.set([2,code,1,0,109,3,code],37)
       return data
    }
 }
}
// The first generation of these devices uses a separate mapping slot for RDT.
export function legacyPairs(links,keys){
 const layer=structuredClone(keys),slots=[]
 links.forEach(({mainKey,triggerKey,isRdtEnabled},groupNumber)=>{
   const a=mainKey.value,b=triggerKey.value
   if(isRdtEnabled){
      const rtpNumber=slots.length+1
      Object.assign(layer[a],{rtpNumber,keyType:4,groupNumber,posInGroup:0})
      slots.push({rtpNumber,keyCode:keys[b].hotKeyCode||keys[b].keyCode})
   }else{
      for(const [posInGroup,key] of [a,b].entries())
         Object.assign(layer[key],{rtpNumber:0,keyType:4,groupNumber,posInGroup})
   }
 })
 return {firstStepParams:layer,rtpSettings:slots}
}
