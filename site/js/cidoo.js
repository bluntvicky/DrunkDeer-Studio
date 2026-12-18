// Wired CIDOO VIA v2 variants. See docs/CIDOO.md for the source of the
// physical matrix addresses. The USB pair alone does not identify this family.
export const filters=[{vendorId:0x320f,productId:0x5055,usagePage:0xff60,usage:0x61}]
const models=[
 {model:'V65 V3',name:/^CIDOO[\s_-]+V65[\s_-]+V3(?:[\s_-]+USB)?$/i, modes:25, matrix:[
   '10 11 12 13 14 15 16 17 18 19 1a 1b 1c 1d:2 70 0e 71',
   '20:1.5 21 22 23 24 25 26 27 28 29 2a 2b 2c 2d:1.5 1e',
   '30:1.75 31 32 33 34 35 36 37 38 39 3a 3b 3d:2.25 2e',
   '40:2.25 42 43 44 45 46 47 48 49 4a 4b 4c:1.75 4d 3e',
   '50:1.25 51:1.25 52:1.25 56:6.25 59 5a _ 5c 5d 5e'
 ]},
 {model:'ABM066',name:/^CIDOO[\s_-]+ABM066(?:[\s_-]+USB)?$/i, modes:19, matrix:[
   '10 11 12 13 14 15 16 17 _:0.8 18 19 1a 1b 1c 1d 1e:2 70 1f 71',
   '20 21:1.5 22 23 24 25 26 _:1.2 27 28 29 2a 2b 2c 2d 2e:1.5',
   '30 31:1.75 32 33 34 35 _:1.8 36 37 38 39 3a 3b 3d 3e:2.25',
   '_:1.5 41:2 42 43 44 45 46 _ 47 48 49 4a 4b 4d 4e:1.75 3f',
   '_:1.5 51:1.25 53:1.25 55:2 56:1.25 _ 58:2.75 5a:1.25 _ 5d 5e 5f'
 ]}
]
const modes=[
 ['Выключено','Off','关闭'],['Волна','Wave','波浪'],['Облака','Clouds','云彩'],['Вихрь','Vortex','漩涡'],
 ['Перелив','Mix','混色'],['Дыхание','Breathing','呼吸'],['Постоянный свет','Light','常亮'],['Затухание','Fade','渐暗'],
 ['Камень','Stone','石头'],['Лазер','Laser','激光'],['Звёзды','Stars','星空'],['Цветение','Bloom','花开'],
 ['Смена цветов','Traverse','穿梭'],['Полосы','Bars','波纹'],['Метеор','Meteor','流星'],['Дождь','Rain','雨滴'],
 ['Сканер','Scan','扫描'],['Отклик','Reactive','触发'],['От центра','Spread','扩散'],
 ['Двойная волна','Double','双波'],['Гром','Thunder','雷电'],['Разряд','Thunder run','闪电'],
 ['Капли','Drops','水滴'],['Круги','Water loop','水波'],['Крест','Cross','交叉']
]
function supported(d){
 const f=filters[0]
 if(!d.opened||d.vendorId!==f.vendorId||d.productId!==f.productId)return
 const full=reports=>reports?.length===1&&reports.some(r=>r.reportId===0&&r.items?.reduce((n,i)=>n+i.reportSize*i.reportCount,0)===256)
 const matches=d.collections?.filter(c=>c.usagePage===f.usagePage&&c.usage===f.usage)
 if(matches?.length!==1||!full(matches[0].inputReports)||!full(matches[0].outputReports))return
 return models.find(m=>m.name.test(d.productName?.trim()))
}
const fail=()=>{throw Error('VIA response mismatch')}
const sessions=new WeakMap()
function channel(d,m){
 const state={pending:false}
 if(sessions.get(d)?.pending)fail()
 sessions.set(d,state)
 let fault=false
 return async function transfer(...request){
   if(sessions.get(d)!==state||state.pending||fault||supported(d)!==m)fail()
   state.pending=true
   try{
     return await new Promise((ok,no)=>{
       const timer=setTimeout(()=>end(null),1000)
       let done=false
       const end=b=>{
         if(done)return
         done=true
         clearTimeout(timer)
         d.removeEventListener('inputreport',receive)
         if(b?.[0]===0xff)no(Error('Unsupported VIA command'))
         else if(b)ok(b)
         else {fault=true;no(Error('VIA transfer failed'))}
       }
       const receive=e=>{
         if(e.target!==d||e.reportId!==0)return
         const b=new Uint8Array(e.data.buffer,e.data.byteOffset,e.data.byteLength)
         end(b.length===32&&(b[0]===0xff||request.every((v,i)=>b[i]===v))?b:null)
       }
       d.addEventListener('inputreport',receive)
       const packet=new Uint8Array(32)
       packet.set(request)
       try{d.sendReport(0,packet).catch(()=>end(null))}catch{end(null)}
     })
   }finally{state.pending=false}
 }
}
const pair=(b,i=0)=>b[i]*256+b[i+1]
export async function detect(device){
 const def=supported(device)
 if(!def)return null
 const io=channel(device,def)
 const version=pair(await io(1),1)
 if(![8,9,10].includes(version))return null
 const layers=(await io(0x11))[1]
 if(!layers||layers>16)return null
 const positions=[]
 const rows=def.matrix.map(line=>line.split(' ').map(item=>{
   const [key,w='1']=item.split(':')
   if(key==='_')return [null,+w]
   positions.push(Array.from(key,h=>parseInt(h,16)))
   return [key==='70'?'↶':key==='71'?'↷':key==='0e'||key==='1f'?'◉':String(positions.length),+w]
 }))
 async function key(layer,index){
   if(!Number.isInteger(layer)||layer<0||layer>=layers||!Number.isInteger(index)||!positions[index])fail()
   return pair(await io(4,layer,...positions[index]),4)
 }
 async function readMap(layer=0){
   const map=[]
   for(let i=0;i<positions.length;i++)map.push(await key(layer,i))
   return map
 }
 const keys=await readMap(0)
 // A generic USB name, empty map or unexpected matrix must never allow writes.
 if(keys.filter(k=>k>=4&&k<=0x65).length<30)return null
 const normal=k=>Number.isInteger(k)&&(k>=4&&k<=0x65||k>=224&&k<=231)
 const board={id:'cidoo-'+def.model.toLowerCase().replace(' ','-'),brand:'CIDOO',model:def.model,
   rows,keys,layers,readMap,effects:[],
   async assign(layer,index,previous,code){
     if(!normal(code)||!normal(previous)||code===previous||await key(layer,index)!==previous)fail()
     await io(5,layer,...positions[index],0,code)
     if(await key(layer,index)!==code)fail()
   }}
 const read=async n=>(await io(8,n))[2]
 async function readLighting(){
   const mode=await read(0x81)
   if(mode>=def.modes)fail()
   return {effect:String(mode),brightness:Math.round((await read(0x80))*100/255)}
 }
 // An unsupported lighting extension must not disable verified VIA keymaps.
 try{
   board.initialLight=await readLighting()
 }catch{
   // A timeout closes this channel to avoid interpreting a delayed reply as a
   // later operation. Return no writable device if even key reads are blocked.
   if(await key(0,0)!==keys[0])return null
   return board
 }
 board.readLighting=readLighting
 board.effects=modes.slice(0,def.modes).map(([ru,en,zh],i)=>({id:String(i),name:{ru,en,zh},brightness:i>0}))
 board.applyLighting=async ({effect,brightness})=>{
   const entry=board.effects.find(e=>e.id===effect)
   if(!entry||!Number.isInteger(brightness)||brightness<0||brightness>100)fail()
   const before=await readLighting()
   const changed=before.effect!==effect,dim=entry.brightness&&before.brightness!==brightness
   if(!changed&&!dim)return
   if(changed)await io(7,0x81,+effect)
   if(dim)await io(7,0x80,Math.round(brightness*255/100))
   const after=await readLighting()
   if(after.effect!==effect||dim&&after.brightness!==brightness)fail()
   await io(9)
 }
 return board
}
