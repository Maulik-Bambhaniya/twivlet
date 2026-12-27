import {games} from '../shared/arcade.js'
import {boardUI,clearPlay,practice,roundFeedback} from './play.js'
import {config,toast,privateMenu,setProfile,party,social,signIn} from './social.js'
import {icon,badge} from './art.js'
import {arena} from './arena.js'
import {setupUI,cue,celebrate} from './preferences.js'
setupUI()
const insights=document.querySelector('#insights')
const openStats=async (page,name)=>{
  const module=await import('./insights.js')
  if(!['home','done'].includes(state.phase)||stopPractice)return
  module.open(page,name,kind=>{if(state.phase==='home')startPractice(false,kind)},state.phase==='home')
}
const panel=document.querySelector('#panel')
let botPending=false
let stopPractice
const main=document.querySelector('main')
// Use one ordered channel for live moves. Never replay an unconfirmed move
// after a disconnect. The fallback stream starts with an authoritative view.
let socket,source,heartbeat
function fallback(){
  if(source)return
  clearTimeout(heartbeat)
  socket?.close()
  socket=null
  source=new EventSource('/events')
  source.onerror=connectionError
  for(const type of Object.keys(handlers)){
    source.addEventListener(type,e=>handlers[type](JSON.parse(e.data)))
  }
}
function startLive(){
  try{
    socket=new WebSocket(new URL('/live',location.href).href.replace(/^http/,'ws'))
  }catch{return fallback()}
  heartbeat=setTimeout(fallback,2000)
  socket.onclose=()=>{if(!source){connectionError();fallback()}}
  socket.onmessage=e=>{
    if(source)return
    clearTimeout(heartbeat)
    heartbeat=setTimeout(fallback,12000)
    const [type,data]=JSON.parse(e.data)
    handlers[type]?.(data)
  }
}
function pick(id,round,n){
  const path='pick/'+id+'/'+round+'/'+n
  if(socket?.readyState===1)socket.send(path)
  else post(path)
}
let state, offset, timer, choice=Number(localStorage.rounds??5)
if(![0,3,5,7,10].includes(choice))choice=5
document.querySelector('#stats').insertAdjacentHTML('afterbegin',icon('chart'))
document.querySelector('#leaders').insertAdjacentHTML('afterbegin',icon('trophy'))
async function post(path){
  try{
    const res=await fetch('/'+path,{method:'POST'})
    if(res.ok)return true
    const msg=await res.text()||'Reconnect to try again.'
    if(panel.open)panel.querySelector('#error').textContent=msg
    else toast(msg)
  }catch{toast('Connection lost. Refresh to reconnect.')}
  return false
}
let reconnectTimer
function connectionError(){
  clearTimeout(reconnectTimer)
  reconnectTimer=setTimeout(()=>document.querySelector('#offline').textContent='Reconnecting…',2000)
}
const handlers={
  config(data){Object.assign(config,data);clearTimeout(reconnectTimer)},
  ping:nonce=>post('pong/'+nonce),
  notice:toast,
  reset:()=>setTimeout(()=>location.reload(),250),
  online(count){
    config.online=count
    const n=document.querySelector('#online')
    if(n)n.textContent=count+' online'
  },
  reaction({match,text}){
    if(match===state?.id&&state.phase!=='play')toast(text)
  },
  move(data){
    if(state?.phase!=='play'||state.id!==data.id||state.round!==data.round)return
    const next={...state,...data}
    if(!state.rival&&next.rival)return render(next,true)
    state=next
    drawBoard(next)
  }
}
const dialog=document.querySelector('dialog[aria-labelledby="question"]')
const exit=document.querySelector('#exit')
const logo=document.querySelector('#logo')
function pausePractice(){
  const pause=main.querySelector('#pause:not([hidden])')
  if(stopPractice&&pause?.textContent==='Pause')pause.click()
}
document.addEventListener('visibilitychange',()=>{if(document.hidden)pausePractice()})
for(const button of document.querySelectorAll('#options,#profile')){
  button.addEventListener('click',pausePractice,true)
}
logo.onclick=exit.onclick=()=>{
  if(stopPractice){
    stopPractice()
    stopPractice=null
    render(state)
    return
  }
  if(!state?.exit) {
    if(state?.phase==='party')return post('leave')
    if(['done','queue'].includes(state?.phase)) post('home')
    return
  }
  const {id,exit:{cost,started}}=state
  document.querySelector('#warning').textContent=!started
    ? 'Play hasn’t started. Leaving now cancels the match for both players without changing RP.'
    : 'Your rival will win. '+(cost?'You’ll lose '+cost+' RP.':'Your visible RP won’t change.')+(state.phase==='paused'?'':' The timer keeps running.')
  document.querySelector('#confirm').onclick=()=>{
    dialog.close()
    post('exit/'+id+'/'+(started?'rated':'early')+'/'+cost)
  }
  dialog.showModal()
}

function startPractice(bot=false,kind=''){
  if(stopPractice)return
  exit.hidden=false
  clearInterval(timer)
  window.scrollTo(0,0)
  stopPractice=practice(main,()=>exit.click(),bot,config.device,kind)
}
function lobby(waiting) {
  const deck=Object.entries(games).map(([kind,[name,guide]])=>
    `<button data-game="${kind}" title="${guide}" aria-label="Practice ${name}">${badge(kind)}<b>${name}</b></button>`).join('')
  main.innerHTML=`<section class="lobby ${waiting?'waiting':''}">
  <div class="launch">
  <div class="eyebrow"><span id="online">${config.online} online</span> <b>1 vs 1</b> <b>8 games</b></div>
  <h1>${waiting?'Finding a<br><span>rival…</span>':'Two minds.<br><span>One winner.</span>'}</h1>
  <p>${waiting?'Stay here or warm up in practice. Your match starts as soon as we find a rival.':'Same puzzles, same clock. Beat your rival with quick thinking and accurate moves.'}</p>
  ${waiting?'<div id="wait" role="timer"></div>':`<div class="roundLabel"><b>Rounds</b><span id="duration"></span></div>
  <div class="choices" role="group" aria-label="Match rounds">${[3,5,7,10,0].map(n=>`<button data-n="${n}" aria-pressed="${choice===n}">${n||'Any'}</button>`).join('')}</div>`}
  <button class="primary" id="play">${waiting?'Cancel':icon('play')+'Play now'}</button>
  <div class="modes"><button id="practice">${icon('target')}${waiting?'Practice while waiting':'Practice'}</button>${waiting?'<button id="any">Try Any</button><button id="bot" hidden>Local bot · No RP</button>':`<button id="private">${icon('friends')}Private room</button>`}</div></div>
  <aside>${arena}</aside></section>
  ${waiting?'':`<section class="arcade"><div class="row"><h2>Warm up</h2><button id="how">${icon('help')}How to play</button></div>
  <div class="shelf">${deck}</div></section>`}`
  const duration=()=>{
    if(!waiting)main.querySelector('#duration').textContent=({3:'Quick match',5:'Standard match',7:'Long match',10:'Marathon',0:'First available match'})[choice]
  }
  duration()
  for(const btn of main.querySelectorAll('[data-game]'))btn.onclick=()=>startPractice(false,btn.dataset.game)
  if(!waiting)main.querySelector('#how').onclick=openGuide
  for(const [i,mascot] of main.querySelectorAll('.mascot').entries()){
    mascot.onclick=()=>{
      cue(i?'echo':'start')
      if(!document.documentElement.classList.contains('reduce'))
        mascot.animate([{translate:'0 0'},{translate:'0 -24px'},{translate:'0 0'}],{duration:380})
      toast(i?'Go Tuck!':'Go Pip!')
    }
    mascot.onkeydown=e=>{if(['Enter',' '].includes(e.key)){e.preventDefault();mascot.onclick()}}
  }
  for(const button of main.querySelectorAll('[data-n]')) button.onclick=()=>{
    choice=Number(button.dataset.n)
    localStorage.rounds=choice
    duration()
    for(const b of main.querySelectorAll('[data-n]')) b.setAttribute('aria-pressed',b===button)
  }
  if(!waiting)main.querySelector('.choices').onkeydown=e=>{
    const direction={ArrowLeft:-1,ArrowRight:1}[e.key]
    if(!direction)return
    e.preventDefault()
    const buttons=[...e.currentTarget.children]
    const next=buttons[(buttons.indexOf(e.target)+direction+buttons.length)%buttons.length]
    next.focus()
    next.click()
  }
  main.querySelector('#practice').onclick=()=>startPractice()
  if(!waiting){
    const service=state.service??{}
    const notice=document.querySelector('#bulletin')
    const text=[service.announcement,service.warning&&'Moderator · '+service.warning,
      service.suspended?'Multiplayer suspended. You can appeal in Settings.':
      service.full?'Server full. Practice and local bots are available.':
      service.online===false?'Matchmaking paused. Try Practice or a local bot.':''].filter(Boolean).join(' · ')
    notice.textContent=text
    notice.hidden=!text
    main.querySelector('#play').disabled=service.suspended||service.online===false
    main.querySelector('#private').disabled=service.suspended||service.privateRooms===false
    document.querySelector('#stats').onclick=()=>openStats('stats')
    document.querySelector('#leaders').onclick=()=>openStats('leaders')
    const login=document.querySelector('#signIn')
    login.hidden=state.registered||!config.auth
    login.onclick=()=>signIn(state)
    main.querySelector('#private').onclick=()=>privateMenu(post)
    if(botPending){botPending=false;startPractice(true)}
  }else{
    const any=main.querySelector('#any'),bot=main.querySelector('#bot'),wait=main.querySelector('#wait')
    any.hidden=!state.n
    any.onclick=()=>post('join/0')
    bot.onclick=()=>{botPending=true;post('home')}
    const update=()=>{
      const seconds=Math.floor((performance.now()+offset-state.since)/1000)
      wait.textContent=(state.n?state.n+' rounds':'Any length')+' · '+seconds+' s'
      bot.hidden=seconds<15
    }
    update()
    timer=setInterval(update,500)
  }
  const play=main.querySelector('#play')
  if(play)play.onclick=async()=>{
    play.disabled=true
    await post(waiting?'home':'join/'+choice)
    if(play.isConnected)play.disabled=false
  }
}
const guide=document.querySelector('#guideBook')
function openGuide(){
  const picker=guide.querySelector('#guideGames')
  const practiceButton=guide.querySelector('#guidePractice')
  const fromLobby=!!main.querySelector('#private')
  practiceButton.hidden=!fromLobby
  picker.replaceChildren()
  for(const [kind,[name,tip]] of Object.entries(games)){
    const button=document.createElement('button')
    button.innerHTML=badge(kind)
    button.title=name
    button.setAttribute('aria-label',name)
    button.onclick=()=>{
      for(const item of picker.children)item.setAttribute('aria-pressed',item===button)
      guide.querySelector('#guideHint').innerHTML='<b>'+name+'</b>'+tip
      practiceButton.textContent='Practice '+name
      practiceButton.onclick=()=>{
        guide.close()
        document.querySelector('#settings').close()
        if(main.querySelector('#private'))startPractice(false,kind)
      }
    }
    picker.append(button)
  }
  picker.firstChild.click()
  guide.showModal()
  guide.querySelector('.sheetScroll').scrollTop=0
}
document.querySelector('#guideClose').onclick=()=>guide.close()
document.querySelector('#openGuide').onclick=openGuide
function render(s,keepClock=false) {
  const changed=state?.phase!==s.phase||state?.id!==s.id
  if(changed&&!stopPractice)window.scrollTo(0,0)
  if(changed&&s.phase==='intro')cue('start')
  if(changed&&s.phase==='done'&&s.winner>=0)cue(s.winner===s.i?'win':'loss')
  if(changed&&s.phase==='intro'){guide.close();document.querySelector('#settings').close()}
  if(stopPractice){
    if(s.phase==='home'||s.phase==='queue'){state=s;return}
    stopPractice()
    stopPractice=null
  }
  clearPlay()
  if(!['home','done'].includes(s.phase))insights.close()
  if(s.phase!=='home')panel.close()
  if(s.phase==='play')document.querySelector('#toast').hidden=true
  if(dialog.open && (s.id!==state.id || s.exit?.cost!==state.exit.cost ||
      s.exit?.started!==state.exit.started)) dialog.close()
  exit.hidden=!s.exit
  logo.setAttribute('aria-label',s.exit?'Twivlet · Exit match':'Twivlet home')
  const focus=document.activeElement?.dataset.cell
  clearInterval(timer)
  state=s
  if(!keepClock)offset=s.now-performance.now()
  document.querySelector('#offline').textContent=''
  setProfile(s,post)
  if(s.phase==='party')return party(s,post)
  if(['home','queue'].includes(s.phase)) return lobby(s.phase==='queue')
  const {i,phase,board:b,me:m}=s
  const done=phase==='done'
  const title=done?(s.reason==='void'?'Match void':s.winner===-1?'Draw':s.winner===i?'You win!':'You lost'):
    ({paused:'Waiting for your rival',intro:'Meet your rival',prepare:games[b?.kind]?.[0],reveal:b?.kind==='sequence'?'Watch the order':'Remember the tiles',play:games[b?.kind]?.[0],recap:'Round complete'})[phase]
  main.innerHTML=`<section class="match" data-phase="${phase}">
  <div class="scores"><div>You <strong>${s.total[i]}</strong></div>vs<div>${s.names[1-i]} <strong>${s.total[1-i]}</strong></div></div>
  <small>${s.private?'Private · ':s.sharedNetwork?'Unrated · Shared network · ':s.rated===false?'Unrated · ':''}${done?'Match results':phase==='paused'?'Paused':s.round>s.length?'Tiebreak '+(s.round-s.length):s.round?'Round '+s.round+' / '+s.length+' · '+b.label:s.length+' rounds'}</small>
  ${s.warning?'<div class="warning">Play this round to avoid an inactivity loss.</div>':''}
  <h2 aria-live="polite">${phase==='play'?badge(b.kind):''}${title}</h2><div id="content"></div></section>`
  const content=main.querySelector('#content')
  if(phase==='intro')content.insertAdjacentHTML('beforebegin','<div class="versus" inert>'+arena+'</div>')
  social(s,post)
  if(done) {
    if(changed&&s.winner===i)celebrate()
    const exited=s.exited??(s.reason==='surrender'?1-s.winner:null)
    const reason=s.reason==='forfeit'?'Disconnect · ':s.reason==='inactive'?'Inactivity · ':''
    content.innerHTML=`<b>${reason}${s.change>0?'+':''}${s.change} RP</b>
    <table><tr><th>Round</th><th>You</th><th>Rival</th></tr>${s.history.map((r,k)=>`<tr><td>${k+1} · ${r.game??"Flash Memory"}<br>${r.label}</td><td>${r.scores[i]}</td><td>${r.scores[1-i]}</td></tr>`).join('')}</table>
    ${s.trialEnded&&!s.prompted&&!s.registered?'<p id="trial">Your guest rating is frozen. You can keep playing.'+(config.auth&&!s.party?' <button id="trialLogin">Sign in to earn RP</button>':'')+' <button id="dismiss">Dismiss</button></p>':''}
    <button class="primary">${s.party?'Back to room':'Play again'}</button>
    ${s.rematch?'<button id="rematch">'+({waiting:'Cancel request',requested:'Accept rematch',offer:'Rematch'})[s.rematch]+(s.sharedNetwork||s.rematches>=1?' · No RP':'')+'</button> ':''}
    <button id="lobby">Lobby</button>`

    if(exited!==null) {
      const notice=document.createElement('p')
      notice.className='exit-notice'
      notice.setAttribute('role','status')
      notice.textContent=exited===i?'You exited the match':'Player exited · '+s.names[exited]
      content.prepend(notice)
    }
    if(!s.history.length) content.querySelector('table').remove()
    const tools=document.createElement('div')
    tools.className='matchTools'
    tools.innerHTML='<button>Score details</button><button>Share result</button>'
    tools.firstChild.onclick=()=>openStats('result',s)
    tools.lastChild.onclick=()=>openStats('share',s)
    const feedback=document.createElement('button')
    feedback.textContent='Give feedback'
    feedback.onclick=()=>{
      document.querySelector('#options').click()
      document.querySelector('[data-pane="helpPrefs"]').click()
      const form=document.querySelector('#feedback')
      form.closest('details').open=true
      const message=form.querySelector('textarea')
      if(!message.value||message.value===message.dataset.prefix){
        document.querySelector('#category').value='feedback'
        message.dataset.prefix='Match '+s.id+' · '
        message.value=message.dataset.prefix
        document.querySelector('#feedbackStatus').textContent='How did it feel? Mention lag, controls or anything that felt unfair.'
      }else{
        document.querySelector('#feedbackStatus').textContent='You have an unsent draft. Check the match ID before sending.'
      }
      message.focus()
      message.scrollIntoView({block:'center'})
    }
    tools.append(feedback)
    content.append(tools)
    if(s.rematch)content.querySelector('#rematch').onclick=()=>post('rematch/'+s.id)
    if(content.querySelector('#dismiss'))content.querySelector('#dismiss').onclick=()=>post('dismiss')
    if(content.querySelector('#trialLogin'))content.querySelector('#trialLogin').onclick=()=>signIn(s)
    content.querySelector('.primary').onclick=()=>post(s.party?'home':'join/'+choice)
    content.querySelector('#lobby').onclick=()=>post(s.party?'leave':'home')
    return
  }
  content.innerHTML='<output></output>'
  const clock=content.querySelector('output')
  function tick(){
    const left=Math.max(0,(s.end-performance.now()-offset)/1000)
    const label=phase==='intro'?(left>3?'VS':String(Math.ceil(left))):left.toFixed(1)+' s'
    if(clock.textContent!==label)clock.textContent=label
    clock.classList.toggle('urgent',phase==='play'&&left<3)
    if(!left&&phase==='reveal') content.querySelector('.grid')?.remove()
  }
  tick()
  timer=setInterval(tick,40)
  if(!m) return
  if(phase==='recap') {
    content.insertAdjacentHTML('beforeend',`<h2>+${m.score} points</h2><p>Rival +${s.history.at(-1).scores[1-i]} points</p>`)
    return
  }
  drawBoard(s)
  if(phase==='play'&&focus!==undefined) content.querySelector('[data-cell="'+focus+'"]')?.focus({preventScroll:true})
}
let feedback,feedbackRound
function drawBoard(s){
  const round=s.id+'/'+s.round
  if(feedbackRound!==round){feedbackRound=round;feedback=roundFeedback()}
  feedback(s.board,s.me,s.phase)
  const duration=s.phase==='reveal'?s.board.preview:s.board.time
  boardUI(main.querySelector('#content'),s.board,s.me,s.phase,n=>pick(s.id,s.round,n),
    ()=>duration+performance.now()+offset-s.end,s.rival)
}
let invite=location.hash.match(/^#room=([a-z0-9]{6})$/i)?.[1]
let publicName=location.pathname.match(/^\/@([A-Za-z0-9_]{3,16})$/)?.[1]
handlers.message=s=>{
  render(s)
  const result={'#auth-failed':'Sign-in failed or expired. Retry in the browser where you started.','#auth-linked':'Sign-in method linked.','#auth-signed-in':'Signed in as '+s.name}[location.hash]
  if(result){
    history.replaceState(null,'','/')
    toast(result)
  }
  if(publicName){openStats('stats',publicName);publicName=null}
  if(invite&&['home','done','party'].includes(s.phase)){
    if(!s.party&&s.phase!=='party')post('enter/'+invite)
    invite=null
    history.replaceState(null,'','/')
  }
}
startLive()
