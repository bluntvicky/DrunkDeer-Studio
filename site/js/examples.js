import {trigger} from './trigger.js'
import {t} from './language.js'
import {icon} from './art.js'

// Fixed examples, independent of the selected profile, USB and sensor data.
// Include each reversal even if a background tab skips across it.
const stroke=[[0,0],[300,0],[1430,1.6],[1870,1.6],[2500,1.1],[2950,1.1],[3610,1.6],[3970,1.6],[4900,0]]
const key={action_point:.8,upstroke:.3,downstroke:.3}
const plain={...key,upstroke:0,downstroke:0}
export function sampleStroke(ms,rapid=true){
 const config=rapid?key:plain
 let prev
 for(const [i,[end,depth]] of stroke.entries()){
    if(i&&ms<end){
       const [start,from]=stroke[i-1]
       const u=(ms-start)/(end-start)
       return trigger(prev,from+(depth-from)*u*u*(3-2*u),config)
    }
    prev=trigger(prev,depth,config)
 }
 return prev
}
function switchDemo(host,rapid){
 host.innerHTML='<svg class="switchDemo" viewBox="0 0 106 88" aria-hidden="true">'+
   '<path d="M17 46H70V77Q70 81 66 81H21Q17 81 17 77Z" fill="var(--panel)" stroke="var(--stroke)" stroke-width="2"/>'+
   '<path class="coil" fill="none" stroke="var(--muted)" stroke-width="1.7" stroke-linejoin="round"/>'+
   '<g class="stem"><rect x="36" y="21" width="15" height="22" rx="3" fill="var(--accent)"/>'+
   '<path d="M11 8Q12 4 17 4H70Q75 4 76 8L81 24Q82 28 77 28H10Q5 28 6 24Z" fill="var(--panel)" stroke="var(--sub)" stroke-width="1.5"/>'+
   '<path d="M15 9H72" stroke="var(--line)" stroke-width="2" stroke-linecap="round"/></g>'+
   '<path d="M11 81H76" stroke="var(--sub)" stroke-width="3" stroke-linecap="round"/>'+
   '<path d="M94 11V77" stroke="var(--stroke)" stroke-width="5" stroke-linecap="round"/>'+
   '<path d="M86 37.4H102" stroke="var(--active)" stroke-width="1.5" stroke-linecap="round"/>'+
   '<circle cx="94" cy="11" r="5" fill="var(--accent)" stroke="var(--panel)" stroke-width="1.6"/></svg>'+
   '<div class="readingDemo"><span>'+t('Порог 0,8 мм','Threshold 0.8 mm')+'</span><b></b><small></small></div>'
 const find=s=>host.querySelector(s)
 const stem=find('.stem'),coil=find('.coil'),mark=find('circle'),number=find('b'),lamp=find('small')
 return ms=>{
   const {depth,active}=sampleStroke(ms,rapid)
   const top=43+depth*14
   stem.setAttribute('transform','translate(0 '+depth*14+')')
   coil.setAttribute('d','M43 77'+Array.from({length:7},(_,i)=>' L'+(i%2?54:33)+' '+(77-(77-top)*(i+1)/8)).join('')+' L43 '+top)
   mark.setAttribute('cy',11+depth*33)
   number.textContent=depth.toFixed(2).replace('.',t(',','.'))+t(' мм',' mm')
   lamp.classList.toggle('lit',active)
   lamp.textContent=active?t('Нажато','Active'):t('Отпущено','Released')
 }
}
function pairDemo(host,lastWin){
 const keycap=text=>'<span class="demoKey">'+text+'</span>'
 host.innerHTML='<div class="pairDemo">'+(lastWin?keycap('A')+keycap('D'):keycap('Q'))+icon('right')+keycap('')+'</div><small></small>'
 const caps=host.querySelectorAll('.demoKey'),out=caps[caps.length-1],caption=host.querySelector('small')
 return ms=>{
   const second=ms>=1920
   if(lastWin){
      caps[0].classList.add('held')
      caps[1].classList.toggle('held',second)
      out.textContent=second?'D':'A'
      caption.textContent=second?t('A удерживается, D нажата позже','A is held, D was pressed last'):t('Удерживаем A','Holding A')
   }else{
      caps[0].classList.toggle('held',!second)
      out.textContent=second?'E':'Q'
      caption.textContent=second?t('Отпускаем Q → действие E','Release Q → E action'):t('Нажимаем Q → действие Q','Press Q → Q action')
   }
 }
}
export function animateExample(host,type){
 const pair=type==='lw'||type==='rdt'
 host.classList.toggle('pairExample',pair)
 const draw=pair?pairDemo(host,type==='lw'):switchDemo(host,type!=='ap')
 let frame
 const start=performance.now()
 const tick=now=>{
    const time=Math.max(0,now-start)
    draw(time)
    if(time<(pair?2000:4900))frame=requestAnimationFrame(tick)
 }
 if(matchMedia('(prefers-reduced-motion: reduce)').matches)draw(pair?2200:type==='up'?2600:1550)
 else tick(start)
 return ()=>cancelAnimationFrame(frame)
}
