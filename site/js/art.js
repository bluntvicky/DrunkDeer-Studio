const paths={
 pointer:'M4 3l16 9-7 1.5L10 21z',
 brush:'M9 12 18 3a2 2 0 0 1 3 3l-9 10M9 12c-6 0-3 6-7 8 7 2 12-1 10-5z',
 eraser:'M10 20H7l-4-4a2 2 0 0 1 0-3l10-10a2 2 0 0 1 3 0l5 5a2 2 0 0 1 0 3l-9 9H9m-2-11 9 8M9 20h12',
 dropper:'M14 5l5 5m-8 1 8-8a2 2 0 0 1 3 3l-8 8m-3-7 7 7M12 9 3 18l-1 4 4-1 9-9',
 heart:'M12 21 3.5 12.5C-1 7 6 0 12 6c6-6 13 1 8.5 6.5Z',
 bell:'M9 19a3 3 0 0 0 6 0M5 10a7 7 0 0 1 14 0c0 3 2 4 2 6H3c0-2 2-3 2-6Z',
 refresh:'M4 10A8.3 8.3 0 0 1 18 6l2 2m0-5v5h-5M20 14A8.3 8.3 0 0 1 6 18l-2-2m0 5v-5h5',
 star:'m12 2 3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1Z',

 menu:'M3 5h18M3 12h18M3 19h18',
 keyboard:'M4 5h16q2 0 2 2v10q0 2-2 2H4q-2 0-2-2V7q0-2 2-2ZM6 9h.1m3.9 0h.1m3.9 0h.1m3.9 0h.1M6 12h.1m3.9 0h.1m3.9 0h.1m3.9 0h.1M8 15.3h8',
 plug:'M14 7l4-4m-1 7 4-4M9 6l9 9M10 7l-4 4c-4.5 4.5 2.5 11.5 7 7l4-4M7 17l-5 5',
 help:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M9 9a3 3 0 1 1 4.8 2.4c-1.6 1-1.8 1.3-1.8 2.4m0 3v.2',
 info:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 11v5m0-9v.3',
 moon:'M20.9 13A9 9 0 1 1 11 3a7.3 7.3 0 0 0 9.9 10Z',
 sun:'M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0M12 1v2m0 18v2M1 12h2m18 0h2M4.2 4.2l1.5 1.5m12.6 12.6 1.5 1.5M4.2 19.8l1.5-1.5M18.3 5.7l1.5-1.5',
 plus:'M5 12h14M12 5v14',minus:'M5 12h14',x:'M6 6l12 12M6 18 18 6',
 sliders:'M3 7h3m5 0h10M3 17h10m5 0h3M11 7a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0M18 17a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0',
 layers:'M2 7l10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5',
 balance:'M12 3v18m-5 0h10M3 7l9-2 9 2M5 7l-4 8q4 4 8 0L5 7Zm14 0-4 8q4 4 8 0l-4-8Z',
 target:'M20 12a8 8 0 1 1-16 0 8 8 0 1 1 16 0M12 1v5m0 12v5M1 12h5m12 0h5M13 12a1 1 0 1 1-2 0 1 1 0 1 1 2 0',
 swords:'m3 3 4 1 12 12-3 3L4 7Zm10 17 7-7m-2.5 4.5L22 22M14 8l4-4 3-1-1 4-4 4M8 14l-3 3m-1-4 7 7m-1-4-8 6',
 sound:'M3 10v4m4-8v12m5-16v20m5-15v10m4-8v6',
 import:'M12 3v12m-5-5 5 5 5-5M4 15v4q0 2 2 2h12q2 0 2-2v-4',
 export:'M12 15V3m-5 5 5-5 5 5M4 15v4q0 2 2 2h12q2 0 2-2v-4',
 external:'M6 18 18 6M6 6h12v12',chevron:'m7 10 5 5 5-5',
 spark:'M10 3c1.6 7.3 1.7 7.5 8 9-6.3 1.5-6.4 1.7-8 9-1.6-7.3-1.7-7.5-8-9 6.3-1.5 6.4-1.7 8-9ZM19 2v6m-3-3h6m-2 11v4m-2-2h4',
 eye:'M2 12Q12-4 22 12 12 28 2 12ZM15 12a3 3 0 1 0-6 0 3 3 0 1 0 6 0',
 undo:'M3 5v6h6M3 11l4-4a8 8 0 1 1 1 13',
 redo:'M21 5v6h-6m6 0-4-4a8 8 0 1 0-1 13',
 bottom:'M12 3v12m-5-5 5 5 5-5M3 20h18',zap:'M14 2 4 14h7l-1 8 10-12h-7z',
 save:'M5 3h11l5 5v11q0 2-2 2H5q-2 0-2-2V5q0-2 2-2Zm2 18v-8h10v8M7 3v5h8V3',
 check:'m4 12 5 5L20 6',ok:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0m-14 0 3 3 5-6',
 up:'M12 20V4m-6 6 6-6 6 6',down:'M12 4v16m-6-6 6 6 6-6',right:'M4 12h16m-6-6 6 6-6 6',left:'M20 12H4m6-6-6 6 6 6',
 backspace:'M10 5h10q2 0 2 2v10q0 2-2 2H10l-8-7zM12 10l4 4m-4 0 4-4',
 enter:'M20 5v10H4m5-5-5 5 5 5', shift:'M12 3 2 14h6v6h8v-6h6z',
 win:'M3 5l8-1v7H3zm10-1 8-1v8h-8zM3 13h8v7l-8-1zm10 0h8v8l-8-1z',
 edit:'M4 15 16 3l5 5L9 20l-6 1zM14 5l5 5',
 folder:'M4 5h6l2 3h8q2 0 2 2v8q0 2-2 2H4q-2 0-2-2V7q0-2 2-2Z',
 trash:'M3 6h18m-13 0 1-3h6l1 3M5 6l1 15h12l1-15M10 10v7m4-7v7',
 dot:'M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',dots:'M5 12h.4m6.6 0h.4m6.6 0h.4'
}
export function icon(name){
 return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="'+(name==='dots'?3.4:1.85)+'" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+paths[name]+'"/></svg>'
}
// A cross-section of a magnetic switch. The moving mark follows the selected threshold.
export function switchArt(){
 return `<svg viewBox="0 0 142 122" class="cutaway" fill="none" aria-hidden="true">
 <g stroke="currentColor" stroke-width="1.45" stroke-linejoin="round">
 <path fill="var(--soft)" d="M37 39h67l4 13v11h-7v40H40V63h-7V52Z"/>
 <path d="M51 104v6h6v-6m27 0v6h6v-6M33 59h75M41 83h59M49 85v10h44V85"/>
 <path fill="var(--panel)" d="M59 25h23v18h7v11H52V43h7Z"/>
 <path stroke="var(--accent)" stroke-width="2.4" d="M61 56l19 4-19 4 19 4-19 4 19 4-19 4"/>
 <path fill="var(--panel)" d="M26 30 31 9q.6-3 4-3h71q3.4 0 4 3l5 21q0 2-2 2H28q-2 0-2-2Z"/>
 <path d="M34 10h73M32 29h77M45 68v9m51-9v9M46 49h-5v5h5zM95 49h5v5h-5Z"/>
 <path stroke-width="1" opacity=".65" d="M20 42h5m-3 6h3m-3 6h3m-5 6h5m-3 6h3m-3 6h3m-5 6h5m-3 6h3m-3 6h3m-5 6h5"/>
 </g>
 <g id="mark"><path d="M10 0h124" stroke="var(--accent)" stroke-width="1.8" stroke-dasharray="4 3"/><circle cx="128" r="4" fill="var(--accent)"/><path d="M9-4v8l7-4Z" fill="var(--accent)"/></g></svg>`
}
