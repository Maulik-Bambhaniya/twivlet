// Original inline illustrations. All shapes inherit the same ink and round caps.
const drawings={
  chart:'<path d="M4 20V10h5v10m1 0V4h5v16m1 0v-7h5v7M2 20h20"/>',
  trophy:'<path d="M6 4h12v5a6 6 0 0 1-12 0zM6 6H2q0 7 6 7m10-7h4q0 7-6 7m-4 2v5m-5 1h10"/>',
  arrow:'<path d="M4 12H20m-7-7 7 7-7 7"/>',
  play:'<path d="M6 4q0-2 2-1l13 8q2 1 0 2L8 21q-2 1-2-1Z" fill="currentColor" stroke="none"/>',
  target:'<circle cx="11" cy="13" r="9"/><circle cx="11" cy="13" r="5"/><path d="m11 13 9-9m-3 3V4l3-3v3h3l-3 3Z"/>',
  friends:'<circle cx="9" cy="8" r="4"/><path d="M2 20q0-6 7-6t7 6Zm14-16q7 4 0 8m2 2q4 1 4 6h-3"/>',
  help:'<circle cx="12" cy="12" r="10"/><path d="M9 9c0-5 9-4 6 0-1 2-3 1-3 4m0 4h.01"/>',
  shuffle:'<path d="M3 6h2c6 0 7 12 13 12h3m-3-3 3 3-3 3M3 18q4 0 6-3m5-7q2-2 7-2m-3-3 3 3-3 3"/>'
}
export const icon=k=>'<svg class="glyph" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">'+drawings[k]+'</svg>'
const covers={
  flash:['#cdbaff','<g transform="rotate(-9 32 32)"><rect x="9" y="9" width="20" height="20" rx="5" fill="#fff"/><rect x="35" y="9" width="20" height="20" rx="5" fill="#8555ed"/><rect x="9" y="35" width="20" height="20" rx="5" fill="#8555ed"/><rect x="35" y="35" width="20" height="20" rx="5" fill="#fff"/><path d="M45 13v12m-6-6h12" stroke="#fff"/></g>'],
  fault:['#ffb894','<path d="M32 9Q34 9 36 13L58 50Q60 55 54 55H10Q4 55 6 50L28 13Q30 9 32 9Z" fill="#ffe26d"/><path d="M32 25v12m0 9v.1" stroke-width="6"/><path d="m9 13 5 6M54 10l-5 7"/>'],
  circuit:['#91e6cd','<path d="M10 49V30h22V12m0 18v18h19" stroke-width="10"/><path d="M10 49V30h22V12m0 18v18h19" stroke="#fff" stroke-width="4"/><g fill="#fee35b"><circle cx="10" cy="49" r="7"/><circle cx="32" cy="12" r="7"/><circle cx="51" cy="48" r="7"/></g>'],
  signal:['#96dafe','<path d="M38 40 54 56" stroke-width="12"/><path d="M38 40 54 56" stroke="#ff9f68" stroke-width="6"/><circle cx="26" cy="26" r="20" fill="#fff"/><path d="M14 27h6l4-10 6 18 3-8h5" stroke="#6741d9"/>'],
  echo:['#ffbedb','<g transform="rotate(-15 24 32)"><rect x="7" y="10" width="30" height="40" rx="5" fill="#fff"/><path d="m22 18 9 12-9 12-9-12Z" fill="#ff78a8"/></g><g transform="rotate(13 43 34)"><rect x="28" y="15" width="30" height="40" rx="5" fill="#fff"/><path d="m43 23 9 12-9 12-9-12Z" fill="#ff78a8"/></g>'],
  runner:['#ffdf80','<path d="M24 14h24l12 14-24 27L12 28Z" fill="#56dcb6"/><path d="M12 28h48M36 55l-9-27 9-14 9 14Z" fill="#aeffe4"/><path d="M5 19h7M2 37h10M7 45h12"/>'],
  sequence:['#bfc5ff','<path d="M8 16h45v32H9" stroke-dasharray="5 6"/><circle cx="14" cy="16" r="10" fill="#fff"/><circle cx="50" cy="16" r="10" fill="#aa82ff"/><circle cx="50" cy="48" r="10" fill="#ff986c"/><path d="M7 48h23m-9-8 9 8-9 8"/>'],
  lock:['#b6ec93','<circle cx="32" cy="35" r="23" fill="#fff"/><path d="M32 12V5m-7 0h14m10 13 5-5M16 35a16 16 0 0 1 32 0" fill="#69dfb0"/><path d="m32 35 9-12" stroke-width="5"/><circle cx="32" cy="35" r="4" fill="#ff9357"/>']
}
export function badge(kind){
  const [color,path]=covers[kind]
  return '<i class="badge" style="--tile:'+color+'"><svg aria-hidden="true" viewBox="0 0 64 64" stroke="#251c40" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round" fill="none">'+path+'</svg></i>'
}
