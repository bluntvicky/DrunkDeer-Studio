import {t} from './language.js'
import {icon} from './art.js'
import {model} from './keyboard.js'
import {animateExample} from './examples.js'

const topics={
 ap:{
    title:t('Точка срабатывания','Actuation point'),
    body:t('Глубина первого нажатия. При 0,8 мм клавиша сработает раньше, чем при 1,5 мм. Если задеваете клавиши случайно, немного увеличьте порог.','Depth of the first keypress. At 0.8 mm the key activates sooner than at 1.5 mm. Increase the threshold if you get accidental presses.'),
    note:t('Диапазон от 0,2 до 2 мм с шагом 0,1 мм. При 2 мм Rapid Trigger выключается.','Range from 0.2 to 2 mm in steps of 0.1 mm. At 2 mm Rapid Trigger turns off.'),
    demo:'ap'
 },
 rt:{
    title:'Rapid Trigger',
    body:t('Для повторного нажатия достаточно слегка приподнять клавишу и нажать снова. В примере ход вверх на 0,3 мм отпускает клавишу, а вниз на 0,3 мм снова её активирует.','Lift the key slightly and press again to repeat. In this example, moving up 0.3 mm releases the key and moving down 0.3 mm activates it again.'),
    note:t('При включении порог 2 мм снизится до 1,9 мм, чтобы оставить запас хода.','Enabling this at 2 mm changes the threshold to 1.9 mm to leave room for travel.'),
    demo:'rt'
 },
 down:{
    title:t('Повторное нажатие','Repeat press'),
    body:t('Как далеко опустить клавишу после сброса Rapid Trigger. Чем меньше значение, тем легче повторить нажатие.','How far to move down after a Rapid Trigger release. Smaller values make it easier to repeat a press.'),
    note:t('Пример с ходом 0,3 мм. При движении от 1,1 до 1,4 мм клавиша сработает снова.','Example with 0.3 mm travel. Moving from 1.1 to 1.4 mm activates the key again.'),
    demo:'down'
 },
 up:{
    title:t('Отпускание','Release'),
    body:t('На сколько приподнять клавишу, чтобы Rapid Trigger отпустил её. Если сигнал пропадает при удержании, увеличьте значение.','How far to lift a key to release it with Rapid Trigger. Increase this value if the signal drops while holding a key.'),
    note:t('Пример с ходом 0,3 мм. При движении от 1,6 до 1,3 мм клавиша уже отпущена.','Example with 0.3 mm travel. The key releases as you lift from 1.6 to 1.3 mm.'),
    demo:'up'
 },
 turbo:{
    title:t('Турборежим','Turbo mode'),
    body:t('В Turbo недоступны монитор хода и сбор данных датчиков. Выключите свет или выберите статическую карту RGB, если модель её поддерживает.','Turbo disables travel monitoring and sensor collection. Turn lighting off or choose a static RGB map if your model supports it.'),
    note:t('При включении Turbo режим RT Plus выключится. На моделях с RT Match вернётся ручная настройка.','Enabling Turbo switches RT Plus off. Models with RT Match return to manual mode.')
 },
 plus:{
    title:'RT Plus',
    note:t('Некоторые игры, включая CS2, ограничивают автоматизацию ввода. Проверьте правила перед включением.','Some games, including CS2, restrict input automation. Check the rules before enabling this mode.')
 },
 match:{
    title:'RT Match',
    body:t('Выберите готовый режим Rapid Trigger из прошивки. Для собственных значений оставьте «Вручную».','Choose a Rapid Trigger preset from the firmware. Leave it on Manual to use your own values.'),
    note:t('Выбор готового режима выключит Turbo.','Choosing a preset turns Turbo off.')
 },
 replace:{
    title:t('Замена Last Win','Last Win override'),
    body:t('Дополнительный параметр прошивки для пар Last Win. Оставьте выключенным, если достаточно обычного приоритета последней клавиши.','An additional firmware option for Last Win pairs. Leave it off for standard last-key priority.')
 },
 press:{
    title:t('Нажатие в RDT','RDT press'),
    body:t('Порог движения вниз для двойного действия. Чем меньше значение, тем меньше ход для повторного нажатия.','Downward travel for dual action. Lower values require less movement for a repeat press.')
 },
 release:{
    title:t('Отпускание в RDT','RDT release'),
    body:t('Порог обратного хода для второго действия. Увеличьте значение, если действие срабатывает слишком рано.','Return travel for the second action. Increase it if that action occurs too early.')
 },
 shared:{
    title:t('Во всех профилях','All profiles'),
    body:t('Включи и нажми «Сохранить». Основной слой, Fn, Fn2 и регулятор станут общими для всех профилей этой раскладки, включая новые.','Turn on and save to share the main layer, Fn, Fn2 and dial across all profiles for this layout, including new ones.'),
    note:t('Старые назначения останутся в каждом профиле. Чтобы вернуть их, выключи общий режим и сохрани.','Each profile keeps its previous bindings. Turn sharing off and save to restore them.')
 },
 autoMap:{
    title:t('При автосмене профиля','Apply on auto-switch'),
    body:t('Когда игра меняет профиль, Studio отправляет назначения на клавиатуру, если разрешена автоматическая запись. Кнопка «Сохранить» работает и при выключенном переключателе.','When a game switches profiles, Studio sends the bindings if automatic writes are allowed. Save still works when this switch is off.')
 },
 include:{
    title:t('Для игр','For games'),
    body:t('При автопереключении Studio отправит на клавиатуру сохранённые настройки этого раздела, если разрешена запись для игр. Выключите, чтобы пропустить раздел.','When automatic game writes are allowed, Studio sends the saved settings for this section when switching games. Turn this off to skip the section.'),
    note:t('Автопереключение настраивается отдельно в боковом меню.','Configure game switching separately in the sidebar.')
 },
 brightness:{
    title:t('Яркость','Brightness'),
    body:t('Управляет силой свечения. Если ночью подсветка мешает, уменьшите яркость. Цвета палитры сохранятся.','Controls light intensity. Reduce brightness at night to dim the LEDs while keeping the palette.')
 },
 speed:{
    title:t('Скорость','Speed'),
    body:t('Изменяет темп анимации подсветки. Для более плавной смены цветов уменьшите значение.','Adjusts how fast the lighting effect moves. Lower it for slower color transitions.')
 },
 saturation:{
    title:t('Насыщенность','Saturation'),
    body:t('Ниже 100% оттенки фона становятся мягче. Выше 100% они становятся насыщеннее, пока цвет не достигнет предела.','Below 100% the background colors soften. Above 100% they get richer until fully saturated.'),
    note:t('100% возвращает исходные оттенки. Цвета, нанесённые кистью, сохраняются при любом значении.','100% restores the original colors. Hand-painted keys keep their colors at every setting.')
 }
}
const pairText={
 lw:t('В паре A и D приоритет получает последняя нажатая клавиша. Если держать A и нажать D, игра получит D.','In the A and D pair, the last key pressed wins. Hold A and then press D and the game receives D.'),
 rdt:t('Одна клавиша выполняет два действия. Например, нажатие Q отправляет Q, а отпускание вызывает действие E.','One key performs two actions. For example, pressing Q sends Q and releasing it triggers E.')
}
export function tip(key){
 return '<button type="button" class="tipBtn" data-tip="'+key+'" aria-expanded="false" aria-label="'+t('Справка · ','Help · ')+topics[key].title+'">'+icon('help')+'</button>'
}
export function fieldLabel(id,text,key=id){
 return '<span class="tipLabel"><label for="'+id+'">'+text+'</label>'+tip(key)+'</span>'
}

const popup=document.createElement('div')
popup.id='settingHelp'
popup.hidden=true
popup.setAttribute('translate','no')
popup.setAttribute('role','region')
popup.setAttribute('aria-labelledby','tipTitle')
if(popup.showPopover)popup.popover='manual'
let anchor,pinned=false,openTimer,closeTimer,stopExample
const find=s=>popup.querySelector(s)
function place(){
 if(!anchor)return
 if(!anchor.isConnected||!anchor.getClientRects().length)return dismissTip()
 const r=anchor.getBoundingClientRect(),width=document.documentElement.clientWidth,height=innerHeight
 const gap=9,pad=10
 const top=r.top-gap-pad,bottom=height-r.bottom-gap-pad
 const above=popup.scrollHeight+2>bottom&&top>bottom
 popup.style.maxHeight=Math.min(height-2*pad,Math.max(172,above?top:bottom))+'px'
 const x=Math.min(width-popup.offsetWidth-pad,Math.max(pad,r.left+r.width/2-popup.offsetWidth/2))
 const y=above?r.top-gap-popup.offsetHeight:r.bottom+gap
 popup.style.left=x+'px'
 popup.style.top=Math.max(pad,Math.min(y,height-pad-popup.offsetHeight))+'px'
}
export function dismissTip(){
 clearTimeout(openTimer);clearTimeout(closeTimer)
 if(!anchor)return
 stopExample?.()
 stopExample=null
 anchor.setAttribute('aria-expanded','false')
 anchor.removeAttribute('aria-describedby')
 anchor.removeAttribute('aria-controls')
 anchor=null;pinned=false
 popup.remove()
 popup.classList.remove('pinned')
 popup.hidden=true
}
function draw(type){
 stopExample?.()
 if(pairText[type]){
    find('#tipSummary').textContent=pairText[type]
    for(const b of popup.querySelectorAll('[data-compare]'))b.setAttribute('aria-pressed',String(b.dataset.compare===type))
 }
 stopExample=animateExample(find('.example'),type)
 find('.tipReplay').onclick=()=>draw(type)
 place()
}
function openTip(btn){
 if(anchor===btn)return
 dismissTip()
 if(!btn.isConnected||!btn.getClientRects().length)return
 anchor=btn
 const key=btn.dataset.tip,topic=topics[key],plus=key==='plus'
 const type=plus?(document.getElementById('kind')?.value==='rdt'?'rdt':'lw'):topic.demo
 const tabs=plus?'<div class="tipTabs" role="group" aria-label="'+t('Сравнить примеры','Compare examples')+'"><button data-compare="lw">Last Win · SOCD</button><button data-compare="rdt">RDT</button></div>':''
 const mapping=plus&&!model.modern?t('На этой модели для записи RT Plus нужны разделы «Режимы» и «Назначения». ','Writing RT Plus on this model requires Modes and Remap. '):''
 const demo=type?'<div class="exampleBox"><div class="exampleHead">'+(plus?t('Пример без записи','Preview only'):t('Пример','Example'))+'<button class="tipReplay" aria-label="'+t('Повторить пример','Replay example')+'">'+icon('refresh')+'</button></div><div class="example" aria-hidden="true"></div></div>':''
 popup.innerHTML='<div class="tipTitle"><strong id="tipTitle">'+topic.title+'</strong><button class="tipClose" aria-label="'+t('Закрыть подсказку','Close help')+'">'+icon('x')+'</button></div>'+
    tabs+'<p id="tipSummary">'+(topic.body||pairText[type])+'</p>'+demo+
    (topic.note?'<p class="tipNote">'+mapping+topic.note+'</p>':'')
 const parent=btn.closest('dialog')||document.body
 parent.append(popup)
 popup.hidden=false
 popup.showPopover?.()
 popup.scrollTop=0
 anchor.setAttribute('aria-expanded','true')
 anchor.setAttribute('aria-describedby','tipSummary')
 anchor.setAttribute('aria-controls',popup.id)
 for(const b of popup.querySelectorAll('[data-compare]'))b.onclick=()=>draw(b.dataset.compare)
 if(type)draw(type)
 else place()
}
function pin(){
 clearTimeout(closeTimer)
 pinned=true
 popup.classList.add('pinned')
}
function closeAndFocus(){
 const btn=anchor
 btn?.focus({preventScroll:true})
 dismissTip()
}
function leave(){
 clearTimeout(openTimer)
 if(!pinned)closeTimer=setTimeout(dismissTip,190)
}
export function initHelp(){
 for(const slot of document.querySelectorAll('[data-help]'))slot.outerHTML=tip(slot.dataset.help)
 document.addEventListener('pointerover',e=>{
    if(pinned||e.pointerType!=='mouse'||e.buttons)return
    const btn=e.target.closest('.tipBtn')
    if(!btn||btn.contains(e.relatedTarget))return
    clearTimeout(closeTimer);clearTimeout(openTimer)
    openTimer=setTimeout(()=>openTip(btn),240)
 })
 document.addEventListener('pointerout',e=>{
    const btn=e.target.closest('.tipBtn')
    if(btn&&!btn.contains(e.relatedTarget))leave()
 })
 popup.onpointerenter=()=>clearTimeout(closeTimer)
 popup.onpointerleave=leave
 document.addEventListener('pointerdown',e=>{
    clearTimeout(openTimer)
    if(anchor&&!anchor.contains(e.target)&&!popup.contains(e.target))dismissTip()
 },true)
 document.addEventListener('click',e=>{
    const btn=e.target.closest('.tipBtn')
    if(btn){
       if(btn===anchor&&pinned)return dismissTip()
       openTip(btn);pin()
       if(!e.detail)find('.tipClose').focus({preventScroll:true})
    }else if(popup.contains(e.target)){
       if(e.target.closest('.tipClose'))closeAndFocus()
       else pin()
    }
 })
 document.addEventListener('focusin',e=>{
    if(popup.contains(e.target))return
    if(anchor&&e.target!==anchor)dismissTip()
    if(e.target.matches('.tipBtn:focus-visible'))openTip(e.target)
 })
 document.addEventListener('keydown',e=>{
    if(e.key==='Escape')clearTimeout(openTimer)
    if(anchor&&e.key==='Escape'){
       e.preventDefault();e.stopPropagation()
       if(popup.contains(document.activeElement))closeAndFocus()
       else dismissTip()
    }
    if(anchor&&e.key==='Tab'&&popup.contains(e.target)){
       const buttons=popup.querySelectorAll('button')
       if(e.shiftKey&&e.target===buttons[0]||!e.shiftKey&&e.target===buttons[buttons.length-1]){
          e.preventDefault();closeAndFocus()
       }
    }
 },true)
 document.addEventListener('close',dismissTip,true)
 document.addEventListener('scroll',e=>{if(anchor&&!popup.contains(e.target))place()},true)
 window.addEventListener('resize',place)
 window.addEventListener('blur',dismissTip)
}
