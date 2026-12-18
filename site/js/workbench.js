import {icon} from './art.js'
import {$} from './ui.js'

const action=(id,symbol,name,style='')=>'<button class="'+style+'" id="'+id+'">'+icon(symbol)+'<span>'+name+'</span></button>'
function mini(id,symbol,name,style=''){
 const b=document.createElement('button')
 b.id=id
 b.className='icon '+style
 b.title=name
 b.setAttribute('aria-label',name)
 b.innerHTML=icon(symbol)
 return b.outerHTML
}

// Use the same header, side navigation, landscape and keycap components as
// the DrunkDeer editor. Only the controls are supplied by the active adapter.
export function workbench(root,{tr,hasLight,hasMap,board}){
 const appearance=tr('Сменить тему','Theme','主题')
 const settings=tr('Настройки','Settings','设置')
 const back=tr('Отключить','Disconnect','断开')
 const scenes=tr('Сцены','Scenes','场景')
 root.innerHTML='<header><div class="brand"><img src="images/mark.svg" alt=""><b>Keyboard</b><span>Studio</span></div>'+
  '<div class="top">'+mini('ksMenu','menu',tr('Меню','Menu','菜单'),'menu')+
  '<div class="device connected"><i>'+icon('keyboard')+'</i><strong id="ksName"></strong></div>'+
  '<span class="ksOnline">'+tr('Подключена','Connected','已连接')+'</span><div class="spacer"></div>'+
  action('ksDisconnect','plug',back,'btn dark')+'<div class="rule"></div>'+
  mini('ksBell','bell',tr('Уведомления','Notifications','通知'))+
  mini('ksMode','moon',appearance)+mini('ksSettings','sliders',settings)+'</div></header>'+
  '<button id="ksShade" hidden aria-label="×"></button><aside id="ksRail">'+
  '<div class="sidehead"><h2>'+(hasLight?scenes:tr('Клавиатура','Keyboard','键盘'))+'</h2>'+mini('ksHideMenu','x',tr('Закрыть','Close','关闭'),'menu')+'</div>'+
  (hasLight?'<div class="sideLabel">'+tr('Встроенные','Built-in','内置')+'</div><nav id="ksPresets"></nav>'+
   '<div class="sideLabel mine">'+tr('Мои сцены','My scenes','我的场景')+'</div><nav id="ksScene"></nav>'+
   action('ksStore','plus',tr('Сохранить сцену','Save scene','保存场景'),'create'):'')+
  '<div class="utilities">'+action('ksReportLink','keyboard',tr('Добавить модель','Request a model','申请新型号'))+'</div>'+
  '<div class="scene" aria-hidden="true"></div>'+
  '<div class="footNav">'+action('ksPreferences','sliders',settings)+action('ksSupportLink','heart',tr('Поддержать проект','Support project','支持项目'))+
  action('ksVersion','refresh','Studio 5.0 Beta 4')+'</div></aside>'+
  '<main><div class="work"><section class="headline"><div class="ksTabs">'+
  (hasLight?action('ksLight','sun',tr('Подсветка','Lighting','灯光')):'')+
  (hasMap?action('ksMap','keyboard',tr('Назначения','Key mapping','按键映射')):'')+
  action('ksTest','sound',tr('Тест клавиш','Key test','按键测试'))+'</div>'+
  '<div id="ksQuick"></div></section>'+
  '<section class="card board ksBoardWrap"><div class="ksBoardTop"><div id="ksContext"></div><div id="ksBoardAction"></div></div>'+
  '<div class="viewport"><div class="keyboard personal" role="group" id="ksBoard"></div></div>'+
  '<div id="ksTools"></div></section>'+
  '<div id="ksInspector"></div><div id="ksActions" class="actions"></div><div id="ksProgress" role="status" hidden>'+
  tr('Идёт обмен с клавиатурой…','Communicating with keyboard…','正在与键盘通信…')+'</div></div></main>'
 $('ksName').textContent=board.brand+' '+board.model
 $('ksBoard').setAttribute('aria-label',$('ksName').textContent)
 $('ksDisconnect').setAttribute('aria-label',back)
 const menu=open=>{
   $('ksShade').hidden=!open
   $('ksRail').classList.toggle('reveal',open)
   $('ksMenu').setAttribute('aria-expanded',String(open))
 }
 $('ksMenu').onclick=()=>menu(true)
 $('ksShade').onclick=$('ksHideMenu').onclick=()=>menu(false)
 $('ksRail').onclick=e=>{if(e.target.closest('button,a'))menu(false)}
 for(const [to,from] of Object.entries({ksSettings:'settings',ksSupportLink:'support',ksPreferences:'settings',ksVersion:'version',ksBell:'notifications',ksMode:'theme'})){
   $(to).onclick=()=>$(from).click()
 }
 $('ksMode').innerHTML=$('ksTheme').innerHTML
}

// Shapes vary with the hardware. This function only styles the physical keys,
// leaving their wire indices and any protected or missing keys untouched.
export function keycap(key,name,index){
 key.className='key'
 if(name==='Enter'||name==='Esc'||index===0)key.classList.add('espresso')
 else if(name?.length>2||/^F[5-8]$/.test(name))key.classList.add('sand')
 const span=document.createElement('span')
 key.append(span)
}
export function legend(key,value){
 const text=String(value)
 if(key.dataset.shown===text)return
 key.dataset.shown=text
 key.classList.toggle('small',text.length>2)
 key.classList.toggle('compact',text.length>4&&+key.style.getPropertyValue('--u')<1.5)
 const span=key.firstElementChild
 if(text==='Space')span.innerHTML='<i class="spaceLine"></i>'
 else if(text==='Backspace')span.innerHTML=icon('backspace')
 else span.textContent=text
}

export function templates(tr,board,labels){
 const custom=board.effects.find(e=>e.perKey)
 if(!custom){
   return board.effects.filter(e=>['1','5','6','15','18'].includes(e.id)).map(e=>({
     name:e.name[document.documentElement.lang.split('-')[0]]||e.name.en,
     symbol:'sun',data:{effect:e.id,brightness:78}
   }))
 }
 const rows=[
   [tr('Северное сияние','Aurora','极光'),'spark','#3948d8','#00d6ad','#b254ff'],
   [tr('Закат','Sunset','日落'),'sun','#8a205e','#ff4e3e','#ffab22'],
   [tr('Лунный свет','Moonlight','月光'),'moon','#302759','#557dda','#80dcff'],
   [tr('Шутеры','Shooter','射击'),'target','#24324b','#0ddacc','#ff6028','W A S D','Q E R G Ctrl Shift Space 1 2 3 4'],
   ['MOBA','swords','#262254','#9d4cff','#ffd037','Q W E R D F','1 2 3 4 5 6 Z X C V Space Tab']
 ]
 return rows.map(([name,symbol,a,b,c,main,extra])=>{
   const colors={}
   let i=0
   for(const [r,row] of board.rows.entries()){
     for(const [j,[label]] of row.entries()){
       if(label===null)continue
       const key=labels[i]
       if(main){
         if(main.split(' ').includes(key))colors[i]=b
         if(extra.split(' ').includes(key))colors[i]=c
       }else{
         const t=0.76*j/(row.length-1)+0.24*r/(board.rows.length-1)
         const start=t<0.5?a:b,end=t<0.5?b:c,f=t<0.5?t*2:t*2-1
         colors[i]='#'+[1,3,5].map(offset=>{
           const rgb=s=>parseInt(s.slice(offset,offset+2),16)
           return Math.round(rgb(start)*(1-f)+rgb(end)*f).toString(16).padStart(2,'0')
         }).join('')
       }
       i++
     }
   }
   return {name,symbol,palette:[a,b,c],data:{effect:custom.id,color:a,colors,brightness:85}}
 })
}
