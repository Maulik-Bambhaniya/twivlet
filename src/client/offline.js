import {practice} from './play.js'
const root=document.documentElement
const p=JSON.parse(localStorage.getItem('twivlet.ui')||'{}')
root.dataset.theme=p.theme==='dark'||p.theme!=='light'&&matchMedia('(prefers-color-scheme:dark)').matches?'dark':'light'
root.classList.toggle('reduce',!!p.reduce||matchMedia('(prefers-reduced-motion:reduce)').matches)
root.classList.toggle('contrast',!!p.contrast)
root.dataset.size=p.size
root.dataset.hand=p.hand
const retry=()=>location.reload()
document.getElementById('retryOnline').onclick=retry
practice(document.querySelector('main'),retry,false,'offline')
