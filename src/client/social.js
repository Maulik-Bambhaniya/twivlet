import {games,labels} from '../shared/arcade.js'
import {icons,avatarNames} from './avatars.js'
import {badge} from './art.js'
const panel=document.querySelector('#panel')
const main=document.querySelector('main')
const get=id=>document.getElementById(id)

export const config={online:1,base:location.origin}
let timeout
export function toast(message){
  const box=get('toast')
  clearTimeout(timeout)
  box.hidden=false
  box.textContent=message
  timeout=setTimeout(()=>box.hidden=true,3000)
}
function modal(title,html){
  panel.innerHTML='<button id="close" aria-label="Close">×</button><h2>'+title+'</h2>'+html+'<div id="error" role="alert"></div>'
  get('close').onclick=()=>panel.close()
  if(!panel.open)panel.showModal()
}
export function privateMenu(post){
  modal('Private room',`<p>Invite one rival. No RP changes.</p>
    <button class="primary" id="create">Create room</button>
    <form id="joinRoom"><label for="code">Have a room code?</label><input required id="code" aria-label="Six-character code" placeholder="6 characters" pattern="[A-Z0-9]{6}" minlength="6" maxlength="6" autocapitalize="characters" autocomplete="off">
    <button>Join</button></form>`)
  const code=get('code')
  const clean=value=>value.toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,6)
  code.oninput=()=>{code.value=clean(code.value);get('error').textContent=''}
  code.onpaste=e=>{
    const text=e.clipboardData.getData('text')
    const invite=text.match(/#room=([a-z0-9]{6})/i)
    if(invite||clean(text).length===6){
      e.preventDefault()
      code.value=invite?invite[1].toUpperCase():clean(text)
      get('error').textContent=''
    }
  }
  const enter=async path=>{
    const buttons=[get('create'),get('joinRoom').querySelector('button')]
    if(buttons[0].disabled)return
    for(const btn of buttons)btn.disabled=true
    if(!await post(path))for(const btn of buttons)btn.disabled=false
  }
  get('create').onclick=()=>enter('create')
  get('joinRoom').onsubmit=e=>{e.preventDefault();enter('enter/'+code.value)}
}
export function profile(s,post){
  const edit=s.phase==='home'
  modal(s.registered?'Account':'Guest profile',`<div class="profilePreview"><div id="portrait">${icons[s.avatar]}</div><div><strong>${s.name}</strong><br>${s.rp} RP</div></div>
    ${edit?`<form id="rename"><label for="nickname">Display name</label><input aria-label="Display name" id="nickname" required pattern="[a-zA-Z0-9_]{3,16}" maxlength="16" value="${s.name.replace(/^Guest /,'')}">
      <div class="avatarLabel">Avatar <span id="animalName" aria-live="polite">${avatarNames[s.avatar]}</span></div>
      <div class="avatars" role="group" aria-label="Avatar">${icons.map((a,i)=>'<button type="button" data-icon="'+i+'" aria-label="'+avatarNames[i]+'" title="'+avatarNames[i]+'" aria-pressed="'+(s.avatar===i)+'">'+a+'</button>').join('')}</div>
      <button class="primary">Save profile</button></form><button id="seeStats">View stats and history</button>`:'<p>Return to the lobby to edit your profile.</p>'}
    <button id="mute">${s.muted?'Enable':'Mute'} reactions</button>
    ${edit&&s.registered?'<button id="revoke">Sign out other devices</button><button id="logout">Sign out</button>':''}
    ${edit&&config.auth?`<details><summary>${s.registered?'Link another sign-in':'Sign in or create an account'}</summary>
      <p>${s.registered?'Choose a method you own. It will also give access to this account.':'New accounts keep this guest’s progress. Existing accounts keep their own progress.'}</p>
      <button id="google">Google</button> <button id="discord">Discord</button>
      <form id="email"><input type="email" required placeholder="Email address" aria-label="Email address"><button>Send link</button></form></details>`:''}`)
  get('mute').onclick=()=>{panel.close();post('mute')}
  if(!edit)return
  get('seeStats').onclick=()=>{panel.close();get('stats')?.click()}
  let selected=s.avatar
  for(const btn of panel.querySelectorAll('[data-icon]'))btn.onclick=()=>{
    selected=Number(btn.dataset.icon)
    get('portrait').innerHTML=icons[selected]
    get('animalName').textContent=avatarNames[selected]
    for(const el of panel.querySelectorAll('[data-icon]'))el.setAttribute('aria-pressed',el===btn)
  }
  get('rename').onsubmit=async e=>{
    e.preventDefault()
    if(await post('name/'+encodeURIComponent(get('nickname').value)+'/'+selected))panel.close()
  }
  if(s.registered){
    for(const id of ['logout','revoke'])get(id).onclick=async()=>{if(await post(id))location.reload()}
  }else if(config.auth){
    async function login(provider,body){
      try{
        const response=await fetch('/auth/'+provider+(s.registered?'?link=1':''),{method:'POST',body})
        const text=await response.text()
        if(response.ok&&provider!=='email')location.assign(text)
        else get('error').textContent=text
      }catch{get('error').textContent='Could not reach sign-in.'}
    }
    for(const id of ['google','discord'])get(id).onclick=()=>login(id)
    get('email').onsubmit=e=>{e.preventDefault();login('email',get('email').querySelector('input').value)}
  }
}
export function setProfile(s,post){
  const button=get('profile')
  button.innerHTML='<span class="face"></span> <span class="displayName"></span><span class="divider"> · </span><span class="points"></span>'
  button.querySelector('.face').innerHTML=icons[s.avatar]
  button.querySelector('.displayName').textContent=s.name
  button.querySelector('.points').textContent=s.rp+' RP'
  button.title=s.name+' · '+s.rp+' RP'
  button.setAttribute('aria-label','Profile · '+button.title)
  button.onclick=()=>profile(main.querySelector('.setup,.practice')?{...s,phase:'practice'}:s,post)
}
export function party(s,post){
  const link=config.base+'/#room='+s.code
  const both=s.members.length===2&&!s.members.some(m=>m.away)
  main.innerHTML=`<section class="party">
    <div class="invite"><small>Private room · No RP</small><h2>${s.code}</h2><button id="codeCopy">Copy code</button>
    <img width="140" height="140" src="/qr?${s.code}" alt="Scan to join this room">
    <input readonly id="link" aria-label="Invitation link" value="${link}">
    <div class="row"><button id="share">Share link</button>${s.host?'<button id="regenerate">New code</button>':''}</div>
    <div class="seats">${[0,1].map(i=>'<div><b>'+(s.members[i]?.name??'Open seat')+'</b><span>'+(s.members[i]?.away?'Reconnecting':i===0?'Host':s.ready?'Ready':'Waiting')+'</span></div>').join('')}</div>
    <b>Wins &nbsp; ${s.wins[0]} – ${s.wins[1]}</b></div>
    <div><h2>Match settings</h2>
    <fieldset ${s.host?'':'disabled'}>
    <label>Rounds<select id="rounds">${[1,3,5,7,10].map(n=>'<option '+(s.rounds===n?'selected':'')+'>'+n+'</option>').join('')}</select></label>
    <label>Difficulty<select id="level">${['Random',...labels].map((v,i)=>'<option value="'+(i-1)+'" '+(s.level===i-1?'selected':'')+'>'+v+'</option>').join('')}</select></label>
    <div class="row"><b>Games</b><button id="all">${s.kinds.length===8?'Keep first only':'Select all'}</button></div>
    <div class="pool">${Object.entries(games).map(([k,[name]])=>'<button data-kind="'+k+'" aria-pressed="'+s.kinds.includes(k)+'">'+badge(k)+name+'</button>').join('')}</div>
    </fieldset>
    <button class="primary" id="begin" ${!both||s.host&&!s.ready?'disabled':''}>${!both?'Waiting for rival':s.host?s.ready?'Start match':'Waiting for ready':s.ready?'Cancel ready':'Ready'}</button>
    <div class="row"><button id="leave">Leave room</button>${s.host&&s.members[1]?'<button id="remove">Remove rival</button>':''}</div></div></section>`
  get('link').onclick=e=>e.target.select()
  get('codeCopy').onclick=async()=>{
    try{
      await navigator.clipboard.writeText(s.code)
      toast('Room code copied')
    }catch{
      const selection=getSelection()
      selection.selectAllChildren(main.querySelector('.invite h2'))
      toast(document.execCommand('copy')?'Room code copied':'Copy the selected room code')
    }
  }
  get('share').onclick=async()=>{
    try{
      if(navigator.share)await navigator.share({title:'Twivlet',url:link})
      else if(navigator.clipboard){await navigator.clipboard.writeText(link);toast('Link copied')}
      else {get('link').select();toast(document.execCommand('copy')?'Link copied':'Copy the selected link')}
    }catch(e){if(e.name!=='AbortError')get('link').select()}
  }
  for(const action of ['leave','regenerate','remove'])if(get(action))get(action).onclick=()=>post(action)
  get('begin').onclick=()=>post(s.host?'start':'ready')
  const settings=list=>post('settings/'+get('rounds').value+'/'+get('level').value+'/'+list.join(','))
  get('rounds').onchange=get('level').onchange=()=>settings(s.kinds)
  get('all').onclick=()=>settings(s.kinds.length===8?['flash']:Object.keys(games))
  for(const button of main.querySelectorAll('[data-kind]'))button.onclick=()=>{
    const k=button.dataset.kind
    const next=s.kinds.includes(k)?s.kinds.filter(n=>n!==k):[...s.kinds,k]
    if(next.length)settings(next)
    else toast('Choose at least one game.')
  }
}
export function social(s,post){
  if(!s.id||!['intro','prepare','recap','done'].includes(s.phase))return
  const aside=document.createElement('section')
  aside.className='social'
  if(!s.muted&&s.service?.reactions!==false){
    const items=['Good luck!','Nice move!','Wow!','Close one!','Good game!','Again?']
    for(const [i,label] of items.entries()){
      const button=document.createElement('button')
      button.textContent=label
      button.onclick=()=>post('react/'+s.id+'/'+i)
      aside.append(button)
    }
  }
  if(s.phase==='done'){
    for(const action of ['report','block']){
      const button=document.createElement('button')
      button.textContent=action==='report'?'Report':'Block'
      button.onclick=()=>{if(confirm(button.textContent+' this rival?'))post(action+'/'+s.id)}
      aside.append(button)
    }
  }
  main.append(aside)
}
