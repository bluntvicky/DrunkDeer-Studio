// RGB used here is the same 8-bit RGB sent to each key. Keep black fully off.
const limit=(v,min,max)=>Math.max(min,Math.min(v,max))
export const isHex=c=>typeof c==='string'&&/^#[a-fA-F0-9]{6}$/.test(c)
export const rgb=c=>[1,3,5].map(i=>parseInt(c.slice(i,i+2),16))
export const hex=values=>'#'+values.map(v=>Math.round(limit(v,0,255)).toString(16).padStart(2,'0')).join('')
export function hsv(color,previousHue=0){
 const [r,g,b]=rgb(color),max=Math.max(r,g,b),delta=max-Math.min(r,g,b)
 const sector=max===r?(g-b)/delta:max===g?2+(b-r)/delta:4+(r-g)/delta
 return [delta?(sector*60+360)%360:previousHue,max?delta/max:0,max/255]
}
export function fromHSV(h,s,v){
 const k=n=>(n+((h%360)+360)%360/60)%6
 return hex([5,3,1].map(n=>255*v*(1-limit(s,0,1)*limit(Math.min(k(n),4-k(n)),0,1))))
}
export function saturate(color,amount=100){
 if(amount===100)return color
 const [h,s,v]=hsv(color)
 return fromHSV(h,s*amount/100,v)
}
export function interpolate(stops,x){
 const u=limit(x,0,1)*(stops.length-1)
 const i=Math.min(Math.floor(u),stops.length-2)
 const next=rgb(stops[i+1])
 return hex(rgb(stops[i]).map((v,j)=>v+(next[j]-v)*(u-i)))
}
export const directions=['horizontal','vertical','diagonal','split','radial']
export function position(direction,x,y){
 switch(direction){
  case 'vertical':return y
  case 'horizontal':return x
  case 'diagonal':return (x+y)/2
  case 'split':return Math.abs(x-.5)*2
  case 'radial':return Math.hypot((x-.5)*1.8,y-.5)
  case 'zone':return .25*y
  default:return .85*x+.15*y // Studio 3.1 wave
 }
}
// Indices persist in saved profiles. Each style has its own stops and direction.
const recipes=[
 ['Японский закат','Japanese sunset','diagonal',['#ff9900','#ff3700','#ef0051','#6200df']],
 ['Северное сияние','Northern lights','vertical',['#00fd54','#00c69a','#003fff','#9400ff']],
 ['Киберпанк','Cyberpunk','split',['#ff0090','#9600f5','#1600f7','#00caff']],
 ['Магма','Magma','radial',['#ffdf00','#ff4b00','#e30000','#390000']],
 ['Глубины океана','Deep ocean','vertical',['#00e7d2','#008aff','#0026db','#000746']],
 ['Сакура','Sakura','horizontal',['#ff297d','#ff8bbb','#fff4ec','#ce68ff']],
 ['Изумруд','Emerald','split',['#ffb700','#34ea05','#00ad40','#003024']],
 ['Кровавая луна','Blood moon','radial',['#ff5100','#ee0012','#49000b','#000000','#000000']],
 ['Ледник','Glacier','diagonal',['#0927ff','#00b9ff','#a2f5ff','#ffffff']],
 ['Ретро','Retro','vertical',['#6010ff','#cd007b','#ff3043','#ff9600']],
 ['Графит','Graphite','horizontal',['#ededff','#272733','#000000','#000000','#ff1600']],
 ['Лаванда','Lavender','radial',['#ffa0e7','#ad5dff','#644bff','#738cff']],
 ['Медовый чай','Honey tea','radial',['#fff5b0','#ffb100','#e25800','#431600']],
 ['Коралловый риф','Coral reef','diagonal',['#001e48','#00a6af','#08ffbd','#ff724d','#fe1144']],
 ['Лайм','Lime','split',['#caff00','#56ed00','#042e18','#000000','#a500ff']],
 ['Полночь','Midnight','horizontal',['#030722','#1723bd','#b3dcff','#2114a6','#000011']]
]
// White uses the original high-chroma values. Other finishes change both
// temperature and contrast, alternating the tint at successive stops.
const finishes=[[8,-6,.94,.92],[0,0,1,1],[-4,9,1,1.08],[-6,3,.86,.98],
 [12,-13,.9,1],[-12,6,.98,.89],[5,-15,.94,.96]]
export function adapt(colors,finish){
 const [a,b,sat,value]=finishes[finish]||finishes[1]
 return colors.map((color,i)=>{
   if(finish===1||color==='#000000')return color
   const [h,s,v]=hsv(color)
   return fromHSV(h+(i%2?a:b),s*sat,Math.min(1,v*value))
 })
}
const library=finishes.map((_,n)=>recipes.map(([ru,en,pattern,stops])=>({ru,en,pattern,colors:adapt(stops,n)})))
export const stylesFor=n=>library[n]||library[0]
export const styleCount=recipes.length
export function harmony(n,random=Math.random){
 const h=360*random()
 const offsets=[[0,26,57,84],[0,20,154,184],[0,74,148],[0,-30,-70,-105,-150]][Math.floor(random()*4)]
 return adapt(offsets.map((d,i)=>fromHSV(h+d,.8+random()*.2,i===0?.68:.88+.12*random())),n)
}
