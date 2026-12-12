import {$,mm,clamp,round,toast,show,message,footer,close} from './ui.js'
import {indices,label,eventCode} from './keyboard.js'
import {zones} from './themes.js'
const median=s=>[...s].sort((a,b)=>a-b)[Math.floor(s.length/2)]
const n2=v=>v.toFixed(2).replace('.',',')
const goalNames=['Быстрый отклик','Баланс','Меньше случайных нажатий']
export function startWizard(device,data,selected,accept){
 const picked=Array.from(selected)
 const sets=[[...indices('WASD')],[...indices('QWER')],[111,...indices('ZXCDF')],[22,23,24,25,26,27],[111,84,105,...indices('EG')],...['DFJK','ASDF','JKL'].map(indices)]
 if(data.studio.light.role===4)sets.unshift(zones(4).slice(0,4).flatMap(g=>g.keys))
 const isCustom=picked.length>=1&&picked.length<=16&&picked.every(i=>eventCode(i))
 if(isCustom&&!sets.some(s=>s.join()===picked.join()))sets.unshift(picked)
 const can=!!device.info&&!device.info.turbo
 show('Умная настройка','spark',
   '<p>Нажимайте клавиши по подсказкам. Каждая появится три раза. Мастер подберёт порог отдельно для каждой клавиши.</p>'+
   '<label>Группа клавиш<select id="cluster">'+sets.map((set,i)=>'<option value="'+i+'">'+set.map(label).join(' ')+(isCustom&&set.join()===picked.join()?' · выбрано':'')+'</option>').join('')+'</select></label>'+
   '<label>Цель<select id="bias">'+goalNames.map((t,i)=>'<option value="'+i+'">'+t+'</option>').join('')+'</select></label>'+
   '<label>Метод<select id="method">'+(can?'<option value="depth">Глубина нажатий · USB</option>':'')+'<option value="timing">Ритм и точность · без датчиков</option></select></label>'+
   '<p id="methodNote" class="note"></p><p class="smallnote">Данные обрабатываются в этой вкладке только во время теста. Результат можно посмотреть до применения.</p>'+footer('Начать тест'))
 if(isCustom)$('cluster').value=String(sets.findIndex(s=>s.join()===picked.join()))
 $('bias').value=['Шутеры','Ритм DFJK'].includes(data.showname)?0:data.showname==='Печать'?2:1
 $('method').onchange=()=>{
   $('methodNote').textContent=$('method').value==='depth'?
    'Мастер измерит ход клавиш на клавиатуре. Нажимайте с привычным усилием и полностью отпускайте клавиши.':
    (can?'':device.info?.turbo?'Для измерения хода выключите Turbo. ':'Подключите клавиатуру для измерения хода. ')+
    'Этот тест использует время удержания и ошибки. Порог в миллиметрах будет оценочным.'
 }
 $('method').onchange()
 $('accept').onclick=()=>run(sets[+$('cluster').value],+$('bias').value,$('method').value==='depth')
 function run(ids,bias,analog){
   const queue=[...ids,...ids,...ids]
   const stats=ids.map(()=>({samples:[],errors:0}))
   const expected=()=>queue[step],row=()=>stats[step%ids.length]
   let step=0,held=false,peak=0,start=0,armed=false,active=true
   let extras=new Set()
   const stop=()=>{
      if(!active)return
      active=false
      window.removeEventListener('keydown',down,true);window.removeEventListener('keydown',prevent,true)
      window.removeEventListener('keyup',up,true)
      window.removeEventListener('blur',pause)
      document.removeEventListener('visibilitychange',visibility)
      if(analog)device.stop()
   }
   function fail(reason){
      if(!active)return
      show('Тест остановлен','info','<p id="reason"></p><p>Профиль не изменён.</p>'+footer('Начать заново'))
      $('reason').textContent=reason
      $('accept').onclick=()=>startWizard(device,data,new Set(ids),accept)
   }
   function pause(){fail('Окно потеряло фокус. Для точного результата держите вкладку открытой.')}
   function visibility(){if(document.hidden)pause()}
   function paint(){
      $('bar').style.width=step/queue.length*100+'%'
      $('counter').textContent=(step+1)+' из '+queue.length
      $('cue').textContent=label(expected());$('cue').style.fontSize=label(expected()).length>1?'19px':''
      $('cue').classList.toggle('held',held)
      $('hint').textContent=held?'Теперь отпустите клавишу':analog&&!armed?'Полностью отпустите клавиши':'Нажмите клавишу на клавиатуре'
      $('measure').textContent=analog?'Текущий ход · 0,00 мм':'Подойдёт и русская раскладка'
   }
   function next(value){
      row().samples.push(value)
      step++;held=false;peak=0;armed=false;extras.clear()
      if(step===queue.length)finish()
      else paint()
   }
   function wrong(){
      row().errors++
      $('hint').textContent='Попробуйте ещё раз · '+label(expected())
   }
   function frame(values){
      const val=values[expected()]
      $('measure').textContent='Текущий ход · '+n2(val)+' мм'
      if(!armed){
         if(ids.every(i=>values[i]<.14)){armed=true;paint()}
         return
      }
      for(const i of ids){
        if(i!==expected()&&values[i]>.45&&!extras.has(i)){extras.add(i);wrong()}
        if(values[i]<.14)extras.delete(i)
      }
      if(val>=.26&&!held){held=true;paint()}
      if(held){
        peak=Math.max(peak,val)
        if(val<.14)next(peak)
      }
   }
   function prevent(e){if(ids.some(i=>eventCode(i)===e.code))e.preventDefault()}
   function down(e){
      if(!/^(Key[A-Z]|Digit[0-9]|Space|ShiftLeft|ControlLeft|Tab|AltLeft|Semicolon)$/.test(e.code))return
      e.preventDefault();e.stopPropagation()
      if(e.repeat)return
      if(e.code!==eventCode(expected())){wrong();return}
      if(!held){held=true;start=performance.now();paint()}
   }
   function up(e){
      if(!held||e.code!==eventCode(expected()))return
      const elapsed=performance.now()-start
      if(elapsed>2500){held=false;paint();$('hint').textContent='Слишком долго. Повторите нажатие.';return}
      next(elapsed)
   }
   show(analog?'Тест глубины':'Тест по ритму','spark',
     '<div class="row"><strong>'+goalNames[bias]+'</strong><div class="spacer"></div><span id="counter"></span></div>'+
     '<div class="progress"><div id="bar"></div></div><div class="challenge"><strong id="hint"></strong><kbd id="cue"></kbd><p id="measure"></p></div>'+
     '<p>Нажимайте клавиши в обычном темпе. После отпускания появится следующая подсказка.</p><div class="modalfoot"><button class="btn secondary" data-close>Остановить</button></div>',stop)
   paint()
   window.addEventListener('blur',pause)
   document.addEventListener('visibilitychange',visibility)
   if(analog){
      window.addEventListener('keydown',prevent,true)
      device.track(frame,fail)
   }
   else{
     window.addEventListener('keydown',down,true)
     window.addEventListener('keyup',up,true)
   }
   function finish(){
     const results=stats.map((s,i)=>{
        const mid=median(s.samples)
        const old=data.keys_array[ids[i]]
        // Errors raise the threshold by up to 0.3 mm. The median ignores one atypical press.
        const adjustment=Math.min(s.errors,3)*.1
        const score=analog?
          mid*[.38,.54,.72][bias]:
          [.9,1.3,1.7][bias]+(mid<85?-.1:mid>210?.1:0)
        const ap=round(clamp(score+adjustment,.2,Math.min(1.9,round(2-old.downstroke))))
        return {ap,mid,old:old.action_point}
     })
     const rows=results.map((r,j)=>'<tr><td><kbd>'+label(ids[j])+'</kbd></td><td>'+(analog?n2(r.mid)+' мм':Math.round(r.mid)+' мс')+'</td><td>'+stats[j].errors+'</td><td>'+mm(r.old)+' → '+mm(r.ap)+'</td></tr>').join('')
     show('Рекомендации','spark',
       '<p>'+goalNames[bias]+' · '+(analog?'измерение датчиков':'оценка по ритму, без замера хода')+'</p>'+
       '<table><thead><tr><th>Клавиша</th><th>'+(analog?'Пик':'Удержание')+'</th><th>Ошибки</th><th>Порог, мм</th></tr></thead><tbody>'+rows+'</tbody></table>'+
       '<p class="smallnote">'+(analog?'Порог равен примерно '+[38,54,72][bias]+'% медианного пика трёх нажатий.':'Базовый порог для этой цели — '+['0,9','1,3','1,7'][bias]+' мм. При медиане удержания до 85 мс порог снижается на 0,1 мм, свыше 210 мс — повышается на 0,1 мм.')+
       ' Ошибки добавляют до 0,3 мм. Учитывается запас хода для Rapid Trigger.</p><p class="note">Изменится только локальный черновик. Запись на клавиатуру выполняется отдельно.</p>'+
       '<div class="modalfoot"><button class="btn secondary" id="again">Повторить</button><button class="btn primary" id="accept">Применить к профилю</button></div>')
     $('again').onclick=()=>startWizard(device,data,new Set(ids),accept)
     $('accept').onclick=()=>{close();accept(ids,results.map(r=>r.ap));toast('Пороги применены в редакторе. Клавиатура не изменена.')}
   }
 }
}
