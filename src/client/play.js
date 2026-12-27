import {games,labels,range,needle,neighbors,create,start,action,tickWave,visible,finishRound,botMove,draw,random} from '../shared/arcade.js'
import {cue,celebrate} from './preferences.js'
import {badge,icon} from './art.js'
import {runnerUI} from './runner.js'

let animation,stopRunner
export function clearPlay(){
  stopRunner?.()
  stopRunner=null
  cancelAnimationFrame(animation)
  document.onkeydown=null
}
function wire(mask,center){
  const paths=['M20 20V0','M20 20H40','M20 20V40','M20 20H0']
  return '<svg viewBox="0 0 40 40" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="5" d="'+
    paths.filter((_,i)=>mask&(1<<i)).join(' ')+'"/><circle cx="20" cy="20" r="'+(center?9:4)+'" fill="currentColor"/>'+
    (center==='ϟ'?'<path fill="var(--sheet)" d="M21 12L14 21H19L18 28L26 18H21Z"/>':
      center?'<circle cx="20" cy="20" r="5" fill="none" stroke="var(--sheet)" stroke-width="2.5"/>':'')+'</svg>'
}
// Keep a small snapshot because practice mutates a move in place and online
// play replaces it. Only confirmed changes should produce result sounds.
export function roundFeedback(){
  let previous
  return (b,m,phase)=>{
    if(phase==='prepare'){previous=null;return}
    const next={hits:m.hits.length,misses:m.misses.length,turns:m.turns,pos:m.pos,
      first:m.first,step:b.step,phase,progress:m.progress}
    const last=previous
    previous=next
    if(phase==='reveal'&&b.step!=null&&b.step!==last?.step)cue('sequence')
    if(!last||phase!=='play'||last.phase!==phase)return
    if(next.misses>last.misses)cue('wrong')
    else if(next.hits>last.hits||next.progress>last.progress)cue(b.kind==='runner'?'shard':b.kind)
    else if(next.first!==last.first||next.turns!==last.turns||next.pos!==last.pos)cue('tap')
  }
}
function describe(b,m){
  const left=b.errors+1-m.misses.length
  const mistakes=left+(left===1?' try left':' tries left')
  switch(b.kind){
    case 'fault':return 'Wave '+Math.min(b.count,m.wave+1)+' / '+b.count+' · '+left+(left===1?' life':' lives')
    case 'runner':return m.hits.length+' / '+b.count+' shards · '+left+(left===1?' life':' lives')
    case 'circuit':return m.progress+' / '+b.count+' powered · '+(b.budget-m.turns)+(b.budget-m.turns===1?' turn left':' turns left')
    default:{
      const unit={flash:'tiles',signal:'codes',echo:'pairs',sequence:'steps',lock:'locks'}[b.kind]
      return (m.progress??m.hits.length)+' / '+b.count+' '+unit+' · '+mistakes
    }
  }
}
export function boardUI(content,b,own,phase,pick,elapsed,rival){
  clearPlay()
  const m=rival||own
  const w=b.width
  const active=!rival&&phase==='play'
  const act=n=>{
    if(!active||document.querySelector('dialog[open]'))return
    if(moving&&!neighbors(w,m.pos).includes(n))return
    if(b.kind==='circuit'&&(b.fixed.includes(n)||!m.tiles[n]||m.tiles[n]===15))return
    if((b.kind==='signal'||b.kind==='flash')&&(m.hits.includes(n)||m.misses.includes(n)))return
    if(b.kind==='echo'&&m.hits.includes(n))return
    const target=locked?content.querySelector('.lock.primary'):grid.children[n]
    if(target&&!document.documentElement.classList.contains('reduce')){
      target.animate([{outline:'3px solid #9371ff',outlineOffset:'-3px'},
        {outline:'3px solid transparent',outlineOffset:'-3px'}],{duration:180})
    }
    pick(n)
  }
  const moving=m.pos!=null
  // The same container lasts for one board and one seat. Reuse its controls
  // across move events so a response cannot remove a tile under a finger.
  const nodes=content.boardNodes??=[]
  let cursor=0
  const add=(tag,cls,txt)=>{
    const old=nodes[cursor++]
    if(old){
      if(txt&&old.textContent!==txt)old.textContent=txt
      return old
    }
    const node=document.createElement(tag)
    nodes.push(node)
    node.className=cls
    node.textContent=txt
    content.append(node)
    return node
  }
  if(phase==='prepare'){
    const guide=add('p','guide',games[b.kind][1])
    guide.insertAdjacentHTML('afterbegin',badge(b.kind))
    return
  }
  if(b.kind==='runner'){
    stopRunner=runnerUI(content,b,own,rival,elapsed,pick)
    return
  }
  if(rival) add('div','watch','You +'+own.score+' pts · Live rival view')
  const reveal=phase==='reveal'
  const progress=b.kind==='fault'?m.wave:m.progress??m.hits.length
  const label=reveal?(b.kind==='sequence'?'Watch step '+(b.step+1)+' of '+b.count:'Remember '+b.count+' tiles'):describe(b,m)
  const stats=add('div','stats',label)
  stats.setAttribute('aria-live','polite')
  const meter=add('div','roundMeter','')
  if(!meter.childElementCount){
    meter.setAttribute('aria-hidden','true')
    for(let i=0;i<b.count;i++)meter.append(document.createElement('i'))
  }
  for(const [i,part] of [...meter.children].entries()){
    const lit=i<(reveal?(b.step==null?b.count:b.step+1):progress)
    part.className=lit?(m.missedWaves?.includes(i)?'lost':'filled'):''
  }
  if(b.kind==='signal'){
    const targets=add('div','codes','')
    targets.replaceChildren()
    for(const code of b.find){
      const item=document.createElement(m.hits.includes(b.codes.indexOf(code))?'s':'b')
      item.textContent=code
      targets.append(item)
    }
  }
  const locked=b.kind==='lock'
  let hand,bar
  if(locked){
    const track=add('div','track'+(rival?' rival':''),'')
    if(!track.firstChild)track.innerHTML='<div></div><i></i>'
    track.firstChild.style.left=(b.centers[m.progress]-b.band/2)+'%'
    track.firstChild.style.width=b.band+'%'
    hand=track.lastChild
    if(m.at!=null){
      let mark=track.querySelector('b')
      if(!mark){mark=document.createElement('b');track.append(mark)}
      mark.style.left=needle(b,m.at)+'%'
      mark.className=m.good?'onTarget':'offTarget'
    }
    const result=m.good?'Hit':'Miss'
    add('div','timing',rival?(m.at==null?'Waiting for the first lock':result+' · Triangle marks the last attempt'):
      m.at==null?'Aim for the center of the green band':m.good?'Hit! Follow the next band':'Miss · Try again in the green band')
    if(!rival){
      const button=add('button','primary lock','Lock')
      button.onclick=()=>act(0)
    }
  }
  if(b.kind==='fault'){
    bar=add('div','wave','')
    if(!bar.firstChild)bar.innerHTML='<i></i>'
  }
  const grid=locked?null:add('div','grid '+b.kind+(rival?' rival':''),'')
  if(grid)grid.style.setProperty('--w',w)
  if(rival&&grid) grid.setAttribute('aria-label','Live rival board')
  if(grid)for(const n of range(w*w)){
    const tile=grid.children[n]??document.createElement(rival?'div':'button')
    if(!tile.parentNode)tile.dataset.cell=n
    const hit=m.hits.includes(n),miss=m.misses.includes(n)
    let text='',cls='',label=''
    if(moving){
      const danger=b.danger?.includes(n)
      cls=danger?'hazard':''
      text=danger?'▲':''
      if(n===m.pos){text='●';cls+=' player'}
      else if(neighbors(w,m.pos).includes(n)) cls+=' near'
    }else if(b.kind==='circuit'){
      const v=m.tiles[n]
      cls=(m.powered.includes(n)?'power ':'')+(b.fixed.includes(n)?'fixed':'')
      const symbol=n===0?'ϟ':b.outputs.includes(n)?'○':''
      label=(symbol==='ϟ'?'source ':symbol?'output ':'')+['up','right','down','left'].filter((_,i)=>v&(1<<i)).join(' ')
      if(tile.mask!==v){
        const turned=tile.mask!=null
        tile.innerHTML=wire(v,symbol)
        tile.mask=v
        if(turned&&!document.documentElement.classList.contains('reduce'))
          tile.firstChild.querySelector('path').animate([{transform:'rotate(-90deg)'},{transform:'rotate(0deg)'}],{duration:135})
      }
    }else if(b.kind==='sequence'){
      cls=b.targets?.includes(n)?'lit':m.last===n?(m.good?'hit':'miss'):''
      text=String(n+1)
    }else if(b.codes){
      text=b.codes[n]
      cls=hit?'hit':m.first===n?'lit':(b.kind==='echo'?m.wrong?.includes(n):miss)?'miss':''
    }else{
      cls=b.targets?.includes(n)?'lit':hit?'hit':miss?'miss':''
      text=hit?'✓':miss?'×':''
    }
    if(rival&&m.last===n&&!moving)cls+=' last'
    if(b.kind!=='circuit'&&tile.textContent!==text)tile.textContent=text
    if(tile.className!==cls)tile.className=cls
    if(b.kind==='sequence'&&m.last===n){
      const attempt=m.hits.length+m.misses.length
      if(tile.attempt&&tile.attempt!==attempt&&!document.documentElement.classList.contains('reduce'))
        tile.animate([{transform:'scale(.87)'},{transform:'scale(1)'}],{duration:150})
      tile.attempt=attempt
    }
    const description='Row '+(1+Math.floor(n/w))+' column '+(1+n%w)+' '+label+' '+text+' '+cls
    if(tile.getAttribute('aria-label')!==description)tile.setAttribute('aria-label',description)
    if(!rival){
      tile.disabled=!active
      tile.onclick=()=>act(n)
    }
    if(!tile.parentNode)grid.append(tile)
  }
  if(!locked&&!reveal){
    const tip={
      circuit:'Rotate clockwise · Dotted tiles are fixed',
      echo:m.first==null?(m.wrong?.length?'Different codes · Try another pair':'Choose two matching codes'):'Find '+b.codes?.[m.first]+' again or tap it to cancel',
      fault:b.danger?.includes(m.pos)?'Move off the stripes!':'Stay clear when the bar empties',
      sequence:m.good===false?'Try that step again':'Repeat the pattern · Keys 1–9',
      flash:'Pick the tiles you saw in any order',
      signal:'Find the codes above in any order'
    }[b.kind]
    if(!rival&&tip)add('div','playTip',tip)
  }
  if(active) document.onkeydown=e=>{
    if(document.querySelector('dialog[open]')||e.altKey||e.metaKey||e.ctrlKey) return
    if(b.kind==='sequence'&&/^[1-9]$/.test(e.key)){
      e.preventDefault()
      if(!e.repeat)act(Number(e.key)-1)
      return
    }
    if(locked&&e.code==='Space'&&!e.target.closest?.('button:not(.lock)')){
      e.preventDefault()
      if(!e.repeat) act(0)
      return
    }
    const step={ArrowRight:1,ArrowLeft:-1,ArrowUp:-w,ArrowDown:w}[e.key]||
      (moving&&{d:1,a:-1,w:-w,s:w}[e.key.toLowerCase()])
    if(!step||locked) return
    e.preventDefault()
    const from=moving?m.pos:Number(document.activeElement?.dataset.cell??0)
    const n=from+step
    if(neighbors(w,from).includes(n)){
      if(moving) act(n)
      else grid.children[n].focus()
    }else grid.children[from]?.focus()
  }
  if(moving&&active){
    const pad=add('div','pad','')
    let index=0
    for(const [d,symbol] of [[-w,'↑'],[-1,'←'],[w,'↓'],[1,'→']]){
      const button=pad.children[index++]??document.createElement('button')
      button.textContent=symbol
      button.disabled=!neighbors(w,m.pos).includes(m.pos+d)
      button.onclick=()=>act(m.pos+d)
      button.setAttribute('aria-label',({'↑':'Up','↓':'Down','←':'Left','→':'Right'})[symbol])
      if(!button.parentNode)pad.append(button)
    }
  }
  function animate(){
    const t=elapsed()
    if(hand) hand.style.transform='translateX('+needle(b,t)+'%)'
    if(bar) bar.firstChild.style.transform='scaleX('+Math.max(0,Math.min(1,(b.impact-t)/b.warning))+')'
    if(b.interval&&phase==='reveal'&&t>=(b.step+.78)*b.interval) grid.querySelector('.lit')?.classList.remove('lit')
    if(t<(phase==='reveal'?b.preview:b.time)) animation=requestAnimationFrame(animate)
  }
  if(hand||bar||b.interval&&reveal) animate()
}

export function practice(main,home,botDefault=false,device='local',initialGame=''){
  const deck=[]
  let b,me,bot,phase,begin,paused,frame,loop,nextBot,round=1,total=0,other=0
  let kind,level,rounds,versus,demo,feedback
  const now=()=>performance.now()
  const elapsed=()=>Math.floor((paused??now())-begin)
  const bestKey=()=> [device,versus?'bot':'solo',b.kind,b.level].join('.')
  function stop(){
    clearInterval(loop)
    clearPlay()
  }
  function menu(){
    stop()
    main.innerHTML=`<section class="match setup"><small>Local play · No RP</small><h2>Practice</h2>
      <label>Game<select id="game"><option value="">Shuffle all eight</option>${Object.entries(games).map(([k,[name]])=>'<option value="'+k+'">'+name+'</option>').join('')}</select></label>
      <div id="tip" aria-live="polite"></div>
      <label>Difficulty<select id="difficulty"><option value="">Random</option>${labels.map((v,i)=>'<option value="'+i+'">'+v+'</option>').join('')}</select></label>
      <label>Rounds<select id="length">${[1,3,5,7,10].map(n=>'<option>'+n+'</option>').join('')}<option value="0">Unlimited</option></select></label>
      <label>Mode<select id="mode"><option value="">Solo</option><option value="bot">Local bot</option><option value="demo">Guided demo</option></select></label>
      <button class="primary">Start practice</button><button id="back">Lobby</button></section>`
    const get=id=>main.querySelector('#'+id)
    if(botDefault)get('mode').value='bot'
    if(initialGame)get('game').value=initialGame
    get('game').onchange=()=>{
      const selected=get('game').value
      get('tip').innerHTML=selected?badge(selected)+games[selected][1]:icon('shuffle')+'Try all eight games in random order.'
    }
    get('game').onchange()
    get('back').onclick=home
    main.querySelector('.primary').onclick=()=>{
      kind=get('game').value
      level=get('difficulty').value
      rounds=Number(get('length').value)
      versus=get('mode').value==='bot'
      demo=get('mode').value==='demo'
      total=other=0
      round=1
      launch()
    }
  }
  function launch(retry=false){
    stop()
    paused=null
    b=create(retry?b.kind:kind||draw(deck,b?.kind),retry?b.level:level===''?random(4):Number(level))
    me=start(b)
    feedback=roundFeedback()
    bot=versus?start(b):null
    phase='prepare'
    begin=now()
    nextBot=b.kind==='runner'?0:550
    frame=''
    render()
    loop=setInterval(update,20)
  }
  function render(){
    clearPlay()
    const focus=document.activeElement?.dataset.cell
    main.innerHTML=`<section class="match practice"><small>${demo?'Guided demo':'Practice'} · ${b.label} · ${round}${rounds?' / '+rounds:''}</small>
      <h2>${phase==='play'?badge(b.kind):''}${games[b.kind][0]}</h2>
      <div class="tools"><button id="pause">${paused?'Resume':'Pause'}</button><output></output><button id="retry">Retry</button></div>
      <div id="playarea"></div></section>`
    main.querySelector('#retry').onclick=()=>launch(true)
    main.querySelector('#pause').onclick=()=>{
      if(paused!=null){begin+=now()-paused;paused=null}
      else paused=now()
      render()
    }
    const area=main.querySelector('#playarea')
    if(paused!=null){
      main.querySelector('output').textContent='Paused'
      area.innerHTML='<div class="guide">'+badge(b.kind)+games[b.kind][1]+'</div><p>Resume to continue with the same board and time left.</p>'
      return
    }
    if(phase==='done'){
      stop()
      const before=Number(localStorage[bestKey()]||0)
      const best=Math.max(before,me.score)
      if(!demo){
        localStorage[bestKey()]=best
        const key=device+'.practice'
        const entries=JSON.parse(localStorage[key]||'[]')
        entries.unshift({at:Date.now(),kind:b.kind,level:b.level,score:me.score,bot:bot?.score,ms:me.ms,success:me.success})
        localStorage[key]=JSON.stringify(entries.slice(0,30))
      }
      const last=rounds===round
      main.querySelector('#pause').hidden=true
      area.innerHTML=`<h2>${me.success?'Solved!':'Round over'}</h2>
        <p>You +${me.score} pts${bot?' · Bot +'+bot.score+' pts':''}<br>${demo?'Demo scores are not saved':(best>before?'New personal best! ':'Personal best · ')+best+' pts'}</p>
        <b>Total · ${total+me.score}${bot?' vs '+(other+bot.score):''}</b>
        <button class="primary">${last?'Play again':'Next round'}</button><button id="change">Change game</button>`
      area.querySelector('.primary').onclick=()=>{
        if(last){total=other=0;round=1}
        else {total+=me.score;other+=bot?.score??0;round++}
        launch()
      }
      area.querySelector('#change').onclick=menu
      cue(me.success?'win':'loss')
      if(me.success)celebrate()
      return
    }
    if(bot) area.innerHTML='<div class="bot"></div>'
    if(demo&&phase==='play') area.innerHTML='<div class="bot">Follow the gold outline.</div>'
    drawPractice(area)
    if(focus!=null) area.querySelector('[data-cell="'+focus+'"]')?.focus({preventScroll:true})
  }
  function drawPractice(area){
    if(bot)area.querySelector('.bot').textContent='Local bot · '+(bot.score!==null?bot.score+' pts':describe(b,bot))
    const board=visible(b,phase,elapsed())
    feedback(board,me,phase)
    boardUI(area,board,me,phase,n=>{
      const t=elapsed()
      if(phase==='play') tickWave(b,me,t)
      if(phase==='play'&&action(b,me,n,t)){frame='';update()}
    },elapsed,me.score!==null?bot:null)
  }
  function update(){
    if(paused!=null||phase==='done') return
    const t=elapsed()
    const duration=phase==='prepare'?3000:phase==='reveal'?b.preview:b.time
    main.querySelector('output').textContent=(Math.max(0,duration-t)/1000).toFixed(1)+' s'
    if(phase!=='play'&&t>=duration){
      phase=phase==='prepare'&&b.preview?'reveal':'play'
      begin=now()
      render()
      return
    }
    if(phase==='play'){
      for(const m of [me,bot].filter(Boolean)){
        tickWave(b,m,t)
        if(t>=b.time) finishRound(b,m,0)
      }
      if(bot&&bot.score===null&&t>=nextBot){
        const n=botMove(b,bot,t)
        if(b.kind==='runner'){
          if(n!=null)action(b,bot,n,t)
          nextBot=t+300
        }else if(n!=null&&action(b,bot,n,t)) nextBot=t+(b.kind==='lock'?220:350+random(260))
      }
      if(me.score!==null&&(!bot||bot.score!==null)){phase='done';render();return}
    }
    const view=visible(b,phase,t)
    const key=[phase,view.step,view.impact,view.danger?.length,bot?.last,bot?.progress,bot?.turns,bot?.at,bot?.first,bot?.score,me.score,me.travelling,me.misses.length,bot?.travelling,bot?.misses.length].join('/')
    if(frame!==key){
      frame=key
      const area=main.querySelector('#playarea')
      // Reuse tiles and keyboard focus until changing phase or switching seats.
      const watching=area.querySelector('.watch')!==null
      if(phase==='play'&&watching===(me.score!==null))drawPractice(area)
      else if(phase!=='prepare')render()
    }
    if(demo&&phase==='play'){
      let n=botMove(b,me,t)
      if(b.kind==='echo'&&n===-1)n=me.first
      const next=n==null?null:main.querySelector(b.kind==='lock'?'.lock.primary':'[data-cell="'+n+'"]')
      const last=main.querySelector('.hint')
      if(last!==next){last?.classList.remove('hint');next?.classList.add('hint')}
    }
  }
  menu()
  return stop
}
