// A projection from Hall sensor samples. The keyboard's internal trigger latch is not exposed.
export function trigger(previous,depth,k){
 const ap=k.action_point,up=k.upstroke,down=k.downstroke
 const spec=[ap,up,down].join('/')
 const d=Math.round(depth*1000)/1000
 const prev=previous?.spec===spec?previous:null
 let active=prev?.active??false,edge=prev?.edge??0
 const rt=up>0&&down>0
 if(!rt||d<ap){
   active=d>=ap
   edge=d
 }else if(!prev||prev.depth<ap){
   active=true
   edge=d
 }else if(active){
   edge=Math.max(edge,d)
   if(edge-d+1e-6>=up){active=false;edge=d}
 }else{
   edge=Math.min(edge,d)
   if(d-edge+1e-6>=down){active=true;edge=d}
 }
 const limit=rt&&d>=ap?(active?Math.max(ap,edge-up):edge+down):null
 return {spec,depth:d,peak:Math.max(prev?.peak||0,d),active,edge,limit}
}
