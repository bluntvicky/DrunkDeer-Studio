import {migrate} from './storage.js'
try{
 migrate(localStorage)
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
