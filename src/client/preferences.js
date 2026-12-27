const get=id=>document.getElementById(id)
const root=document.documentElement
const system=matchMedia('(prefers-color-scheme: dark)')
const reduce=matchMedia('(prefers-reduced-motion: reduce)')
const defaults={theme:'system',contrast:false,reduce:false,hand:'center',size:'normal',sound:true,music:false,volume:35}
const prefs={...defaults}
try{Object.assign(prefs,JSON.parse(localStorage.getItem('twivlet.ui')))}catch{}
let context,bus,music,install,worker
function apply(){
  const dark=prefs.theme==='dark'||prefs.theme==='system'&&system.matches
  root.dataset.theme=dark?'dark':'light'
  root.dataset.hand=prefs.hand
  root.dataset.size=prefs.size
  root.classList.toggle('contrast',prefs.contrast)
  root.classList.toggle('reduce',prefs.reduce||reduce.matches)
  const mute=get('sound')
  if(mute){
    mute.setAttribute('aria-label',prefs.sound?'Mute sound':'Enable sound')
    mute.title=mute.getAttribute('aria-label')
    mute.classList.toggle('silent',!prefs.sound)
    mute.querySelector('.soundMark').setAttribute('d',prefs.sound?'M16 8q4 4 0 8m3-11q7 7 0 14':'M16 9l6 6m0-6-6 6')
  }
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content',dark?'#1b152c':'#f8f5ff')
  if(bus)bus.gain.value=prefs.sound&&!document.hidden?prefs.volume/100*.18:0
  clearInterval(music)
  if(context&&prefs.sound&&prefs.music&&!document.hidden){
    music=setInterval(()=>{if(document.querySelector('.lobby'))chord([392,494,587,740,659,494],.26,.24)},7300)
  }
}
function save(){
  try{localStorage.setItem('twivlet.ui',JSON.stringify(prefs))}catch{}
  apply()
}
function unlock(){
  if(!window.AudioContext)return
  if(!context){
    context=new AudioContext()
    bus=context.createGain()
    bus.connect(context.destination)
    apply()
  }
  if(context.state==='suspended')context.resume().catch(()=>{})
}
function chord(notes,step=.085,level=.65){
  if(!prefs.sound||!context||document.hidden)return
  notes.forEach((hz,i)=>{
    const tone=context.createOscillator(),vol=context.createGain(),t=context.currentTime+i*step
    tone.type='sine'
    tone.frequency.value=hz
    tone.connect(vol).connect(bus)
    vol.gain.setValueAtTime(.0001,t)
    vol.gain.exponentialRampToValueAtTime(level,t+.012)
    vol.gain.exponentialRampToValueAtTime(.0001,t+.2)
    tone.start(t);tone.stop(t+.22)
  })
}
export function cue(kind){
  const notes={flash:[587],sequence:[440],signal:[698],echo:[523,784],fault:[294],circuit:[659,880],runner:[392],lock:[784,988],
    tap:[350],shard:[880,1175],wrong:[220,165],win:[392,494,587,784],loss:[392,330,294],start:[392,494,587],select:[523]}
  if(kind==='tap')return chord(notes.tap,.04,.25)
  chord(notes[kind]??notes.select)
}
export function celebrate(){
  if(root.classList.contains('reduce'))return
  const fx=document.createElement('button')
  fx.className='celebrate'
  fx.textContent='Skip celebration'
  fx.onclick=()=>fx.remove()
  const parent=document.querySelector('main h2')
  if(!parent)return
  parent.after(fx)
  for(let n=0;n<22;n++){
    const dot=document.createElement('i')
    dot.style.cssText='--dx:'+Math.round((Math.random()-.5)*400)+'px;--dy:'+(-50-Math.round(Math.random()*120))+'px;--c:'+['#ff994c','#a07bea','#3aceab','#eb5c91'][n%4]
    fx.append(dot)
  }
  setTimeout(()=>fx.remove(),1500)
}
export function setupUI(){
  apply()
  for(const mq of [system,reduce])mq.addEventListener('change',apply)
  document.addEventListener('visibilitychange',apply)
  for(const key of ['pointerdown','keydown'])document.addEventListener(key,()=>{if(prefs.sound)unlock()},{capture:true})
  get('sound').onclick=()=>{prefs.sound=!prefs.sound;save();if(prefs.sound){unlock();cue('select')}}
  const panel=get('settings')
  for(const modal of document.querySelectorAll('dialog')){
    const outside=e=>{
      const r=modal.getBoundingClientRect()
      return e.target===modal&&(e.clientX<r.left||e.clientX>=r.right||e.clientY<r.top||e.clientY>=r.bottom)
    }
    let backdrop=false
    modal.addEventListener('pointerdown',e=>{backdrop=e.isPrimary&&e.button===0&&outside(e)})
    modal.addEventListener('pointercancel',()=>{backdrop=false})
    modal.addEventListener('click',e=>{
      if(backdrop&&outside(e))modal.close()
      backdrop=false
    })
  }
  const panes=panel.querySelectorAll('[data-pane]')
  for(const button of panes)button.onclick=()=>{
    for(const item of panes){
      item.setAttribute('aria-pressed',item===button)
      get(item.dataset.pane).hidden=item!==button
    }
    panel.querySelector('.sheetScroll').scrollTop=0
  }
  function audioState(){
    get('volumeValue').textContent=prefs.volume+'%'
    get('previewAudio').disabled=!prefs.sound||!prefs.volume
    get('audioNote').textContent=!prefs.sound?'Sound is off. Turn it on to hear effects and music.':
      !prefs.volume?'Raise the volume to hear sound.':'Lobby music plays between matches.'
    panel.querySelector('[name=volume]').disabled=!prefs.sound
    panel.querySelector('[name=music]').disabled=!prefs.sound
  }
  get('previewAudio').onclick=()=>{unlock();cue('start')}
  get('options').onclick=()=>{
    panes[0].click()
    for(const details of panel.querySelectorAll('details'))details.open=false
    for(const el of panel.querySelectorAll('[name]')){
      if(el.type==='checkbox')el.checked=prefs[el.name]
      else el.value=prefs[el.name]
      el.oninput=()=>{
        prefs[el.name]=el.type==='checkbox'?el.checked:el.type==='range'?Number(el.value):el.value
        save()
        audioState()
        if(el.name==='sound'&&el.checked)unlock()
        if(el.name==='music'&&el.checked)cue('start')
      }
    }
    audioState()
    get('install').hidden=!install
    get('installNote').textContent=install?'Install Twivlet on this device.':!window.isSecureContext?'Installation and offline practice need HTTPS or localhost. Browser play works here.':'Use your browser’s install or home screen option if available.'
    get('fullscreen').hidden=!document.fullscreenEnabled
    get('fullscreen').textContent=document.fullscreenElement?'Exit fullscreen':'Fullscreen'
    panel.showModal()
    panel.querySelector('.sheetScroll').scrollTop=0
  }
  get('doneSettings').onclick=()=>panel.close()
  get('fullscreen').onclick=async()=>{
    try{if(document.fullscreenElement)await document.exitFullscreen();else await root.requestFullscreen();panel.close()}catch{get('installNote').textContent='Fullscreen unavailable.'}
  }
  window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();install=e;get('install').hidden=false})
  get('install').onclick=async()=>{if(install){await install.prompt();install=null;get('install').hidden=true}}
  get('update').onclick=()=>{if(worker&&document.querySelector('.lobby #private'))worker.postMessage('activate')}
  if('serviceWorker' in navigator&&window.isSecureContext){
    const initial=navigator.serviceWorker.controller
    navigator.serviceWorker.addEventListener('controllerchange',()=>{
      if(!initial){get('update').hidden=true;return}
      if(document.querySelector('.lobby #private'))location.reload()
      else get('update').onclick=()=>location.reload()
    })
    navigator.serviceWorker.register('/sw.js',{updateViaCache:'none'}).then(reg=>{
      function ready(){if(reg.waiting&&reg.active&&navigator.serviceWorker.controller){worker=reg.waiting;get('update').hidden=false}}
      ready()
      reg.addEventListener('updatefound',()=>reg.installing?.addEventListener('statechange',ready))
    }).catch(()=>{get('installNote').textContent='Offline practice could not be set up.'})
  }
  get('feedback').onsubmit=async e=>{
    e.preventDefault()
    const form=e.target
    const content=form.querySelector('textarea')
    const status=get('feedbackStatus')
    if(content.value.trim()===content.dataset.prefix?.trim()){
      status.textContent='Add a note about the match before sending.'
      return
    }
    try{
      const res=await fetch('/feedback/'+get('category').value,{method:'POST',body:content.value})
      status.textContent=await res.text()
      if(res.ok)content.value=''
    }catch{status.textContent='Reconnect and try again.'}
  }
}

