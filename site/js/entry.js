import {migrate} from './storage.js'
import {openEditor} from './restore.js'

// Acquire the editor slot before loading the UI, reading USB or starting timers.
// This lock is independent of the exclusive device lock used for actual writes.
async function enter(){
 if(!navigator.locks)return
 const name='keyboard-studio-editor-v5'
 let release,waiting
 const lifetime=new Promise(resolve=>{release=resolve})
 const ready=new Promise(resolve=>{
   const pending=new AbortController()
   window.addEventListener('pagehide',()=>{pending.abort();release()},{once:true})
   const own=()=>{resolve();return lifetime}
   navigator.locks.request(name,{ifAvailable:true},lock=>{
     if(lock)return own()
     waiting=standby(resolve)
     // Let a waiting tab take over when the first editor closes. A hidden
     // tab must never open the keyboard merely because a different tab closed.
     async function acquire(){
       if(document.hidden||pending.signal.aborted)return
       document.removeEventListener('visibilitychange',acquire)
       await navigator.locks.request(name,{signal:pending.signal},()=>{
         if(document.hidden){
           document.addEventListener('visibilitychange',acquire)
           return
         }
         return own()
       }).catch(()=>{if(!pending.signal.aborted)resolve()})
     }
     document.addEventListener('visibilitychange',acquire)
     acquire()
   }).catch(()=>resolve())
 })
 await ready
 waiting?.remove()
 if(waiting&&localStorage.getItem('ks5:tray.session'))await trayPage()
}

function standby(open){
 const lang=localStorage.getItem('ks5:dd31.lang')
 const tr=(ru,en,zh)=>lang==='en'?en:lang==='zh'?zh:ru
 document.documentElement.lang=lang==='en'?'en':lang==='zh'?'zh-CN':'ru'
 const app=new URLSearchParams(location.search).get('studio')==='app'
 document.title='Keyboard Studio'+(app?' — ':' · ')+tr('Ожидание','Waiting','等待中')
 const card=document.createElement('section')
 card.id='standby'
 card.className='card'
 card.innerHTML='<img src="images/mark.svg" width="48" height="48" alt=""><h1>'+
    tr('Studio уже открыта','Studio is already open','Studio 已打开')+'</h1><p>'+
    tr('Чтобы сэкономить память, редактор работает в первом окне. Закрой его, и эта панель откроется здесь.','To save memory, the editor is running in the first window. Close it to continue here.','为了节省内存，编辑器仅在第一个窗口中运行。关闭它即可在此处继续。')+
    '</p><button class="btn secondary" id="openExtra">'+tr('Открыть вторую панель','Open a second editor','打开第二个面板')+'</button>'
 card.querySelector('button').onclick=()=>open()
 document.body.append(card)
 return card
}

async function trayPage(){
 const url=new URL(location.href)
 url.searchParams.delete('tray')
 history.replaceState(null,'',url)
 const res=await fetch('/api/tray',{method:'POST',headers:{'X-Studio':'desktop-3'},body:'{"action":"status"}'})
 if(!res.ok||!(await res.json()).active)return
 const lang=localStorage.getItem('ks5:dd31.lang')
 const tr=(ru,en,zh)=>lang==='en'?en:lang==='zh'?zh:ru
 document.documentElement.lang=lang==='en'?'en':lang==='zh'?'zh-CN':'ru'
 const app=url.searchParams.get('studio')==='app'
 document.title='Keyboard Studio'+(app?' — ':' · ')+tr('В трее','Tray mode','托盘模式')
 const card=document.createElement('section')
 card.id='standby'
 card.className='card'
 card.innerHTML='<img src="images/mark.svg" width="48" height="48" alt=""><h1>'+
    tr('Studio работает в трее','Studio is running in the tray','Studio 正在托盘中运行')+'</h1><p>'+
    tr('Это окно можно закрыть. Профили будут меняться в играх. Для паузы нажми на значок у часов правой кнопкой мыши.','You can close this window. Profiles will switch in games. Right-click the tray icon to pause switching.','可以关闭此窗口。游戏中会自动切换配置。右键单击托盘图标即可暂停。')+
    '</p><button class="btn secondary" id="returnEditor">'+tr('Вернуться в редактор','Return to editor','返回编辑器')+'</button>'
 document.body.append(card)
 if(app&&history.length===1)window.close()
 await new Promise(resolve=>card.querySelector('button').onclick=resolve)
 card.remove()
}
try{
 migrate(localStorage)
 if(new URLSearchParams(location.search).has('tray'))await trayPage()
 await enter()
 await openEditor()
 const {start}=await import('./dashboard.js')
 await start()
}catch(e){
 document.documentElement.classList.add('launch')
 const note=document.createElement('p')
 note.className='ksError'
 note.textContent='Не удалось открыть Keyboard Studio. Проверь свободное место и доступ к локальному хранилищу. Обнови страницу. / Unable to start. Check browser storage and reload.'
 document.body.append(note)
 console.error(e)
}
