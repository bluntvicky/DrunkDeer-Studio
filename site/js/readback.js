// Read-only commands. Antler 1.1.12 supplies the FD thresholds and firmware gates.
// 55 reads follow the model capabilities and packet layout in deerios/DrunkDeerSDK
// (protocol/models.yaml, base_messages.yaml, profile_blocks.yaml and ReadLiveColors).
// The older A75's fine depth resolution does not imply support for either protocol.
const profiles=new Map([
 [756,'11.4.4'],[757,'11.5.4'],[603,'11.6.5'],
 [651,'11.2.3'],[652,'11.16.1'],[653,'11.18.1'],[600,'11.3.3']
])
export function supportsRead(info,kind){
 if(!info||!Number.isInteger(info.fw)||info.fw<=0||!profiles.has(info.model)||profiles.get(info.model)!==info.sig)return false
 if(kind==='sense')return info.modern===true&&([756,757].includes(info.model)?info.fw>=33:info.model===603)
 return kind==='effect'||kind==='rgb'
}

function report(...header){
 const b=new Uint8Array(63)
 b.set(header)
 return b
}
const invalid=()=>{throw Error('invalid-reply')}

// One query returns five indexed sections, including six slots in the last one.
function depthField(query){
 const values=new Array(126),seen=new Set()
 return {
    packet:report(0xfd,7,query),
    receive(b){
       if(b[0]!==0xfd||b[1]!==7+query)return
       const page=b[2],count=page===4?6:30
       if(page==null||page>4||b.length<3+2*count)invalid()
       const view=new DataView(b.buffer,b.byteOffset,b.byteLength)
       for(let i=0;i<count;i++){
          const index=page*30+i,v=view.getUint16(3+i*2,true)/200
          if(seen.has(page)&&values[index]!==v)invalid()
          values[index]=v
       }
       seen.add(page)
       if(seen.size===5)return values
    }
 }
}
function chunk(command,offset,length){
 // Report 4 carries 63 bytes, including an 8-byte reply header.
 const lo=offset&255,hi=offset>>8
 return {
    packet:report(0x55,command,0,(lo+hi+length)&255,length,lo,hi),
    receive(b){
       if(b[0]!==0xaa)return
       if(b.length<8+length)invalid()
       return b.slice(8,8+length)
    }
 }
}
export const hexRGB=bytes=>'#'+Array.from(bytes,v=>v.toString(16).padStart(2,'0')).join('')
export async function readFromDevice(info,kind,keys,ask){
 if(!supportsRead(info,kind))throw Error('unsupported')
 if(!keys.length||keys.some(k=>!Number.isInteger(k)||k<0||k>=126))invalid()
 if(kind==='sense'){
    const ap=await ask(depthField(1)),down=await ask(depthField(3)),up=await ask(depthField(4))
    const result={}
    for(const k of keys){
       if(!(ap[k]>=.2&&ap[k]<=3.3&&down[k]>=0&&down[k]<=3.1&&up[k]>=0&&up[k]<=3.1))invalid()
       result[k]={action_point:ap[k],downstroke:down[k],upstroke:up[k]}
    }
    return result
 }
 if(kind==='rgb'){
    const rgb=new Uint8Array(384)
    // Only the live LED buffer, never a configuration or macro dump.
    for(let i=0;i<384;i+=48)rgb.set(await ask(chunk(0xde,i,48)),i)
    return Object.fromEntries(keys.map(k=>[k,hexRGB(rgb.subarray(k*3,k*3+3))]))
 }
 const slot=async()=> (await ask(chunk(4,0,32)))[0]
 const index=await slot()
 if(index>3)invalid()
 const data=await ask(chunk(5,index*64,32))
 if(await slot()!==index||data[12]>1||data[8]===255||data[9]===255||data[10]===255)invalid()
 // The firmware effect code and speed do not share Studio's effect numbering.
 return {slot:index+1,effectCode:data[8],brightness:data[9],speed:data[10],direction:data[11],
    color:data[12]===0?hexRGB(data.slice(14,17)):null}
}
