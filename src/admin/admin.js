import {games} from '../shared/arcade.js'
const $=id=>document.getElementById(id)
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const date=t=>new Date(t).toLocaleString()
let dashboard,preview
function login(){
  $('actionDialog').close()
  $('signin').hidden=false
  $('console').hidden=true
  $('login').reset()
}
async function request(action,args={}){
  const res=await fetch('/admin/api',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,...args})})
  if(res.status===401){login();throw Error('Sign in with a fresh code to continue.')}
  const data=await res.json()
  if(!res.ok)throw Error(data.error||'Action failed')
  return data
}
function run(fn){
  return async e=>{
    e?.preventDefault()
    $('status').textContent=''
    try{await fn(e)}catch(err){$('status').textContent=err.message}
  }
}
const dialog=$('actionDialog'),form=$('actionForm'),amount=$('amount'),save=$('saveAction')
const labels={warn:'Send warning',suspend:'Suspend player',restore:'Restore access',correct:'Adjust RP',
  resolve:'Resolve case',publish:'Publish rules',rollback:'Roll back rules'}
let pending,saving=false
function commit(action,args,player){
  if(dialog.open||saving)return
  pending={action,args,player,request:crypto.randomUUID()}
  form.reset()
  $('actionTitle').textContent=save.textContent=labels[action]
  $('actionTarget').textContent=player?'#'+player.player+' · '+player.name+' · '+player.rp+' RP':
    action==='resolve'?'Review queue · '+args.kind+' #'+args.item:
    action==='rollback'?'Restore version '+args.restore+' for new matches.':'Apply the previewed rules to new matches.'
  $('reasonLabel').textContent=action==='warn'?'Warning shown to the player and saved in the audit log':'Reason for the audit log'
  $('correction').hidden=amount.disabled=action!=='correct'
  $('actionError').textContent=''
  updateAction()
  dialog.showModal()
  const first=action==='correct'?amount:$('reason')
  first.focus()
}
function updateAction(){
  const {player,action}=pending
  let valid=true
  if(action==='correct'){
    const delta=Number(amount.value)
    valid=/^[+-]?\d+$/.test(amount.value.trim())&&delta!==0&&Math.abs(delta)<=50&&player.rp+delta>=0
    $('balance').textContent=valid?player.rp+' → '+(player.rp+delta)+' RP':'Add or subtract 1–50 RP. The balance cannot go below zero.'
  }
  save.disabled=saving||!valid||$('reason').value.trim().length<4
}
form.oninput=updateAction
$('cancelAction').onclick=()=>dialog.close()
dialog.oncancel=e=>{if(saving)e.preventDefault()}
dialog.onclose=()=>{pending=null;form.reset()}
let outside=false
function onBackdrop(e){
  const r=dialog.getBoundingClientRect()
  return e.target===dialog&&(e.clientX<r.left||e.clientX>=r.right||e.clientY<r.top||e.clientY>=r.bottom)
}
dialog.onpointerdown=e=>{outside=onBackdrop(e)}
dialog.onclick=e=>{if(!saving&&outside&&onBackdrop(e))dialog.close();outside=false}
form.onsubmit=async e=>{
  e.preventDefault()
  if(!pending||saving||save.disabled)return
  const {action,args,request:id,player}=pending
  const payload={...args,reason:$('reason').value.trim(),request:id}
  if(action==='correct')payload.delta=Number(amount.value)
  saving=save.disabled=$('cancelAction').disabled=true
  $('actionError').textContent=''
  try{
    const data=await request(action,payload)
    dialog.close()
    render(data)
    $('status').textContent='Saved · '+labels[action]+(player?' · '+player.name:'')
    if(player)await lookup()
  }catch(err){
    $(dialog.open?'actionError':'status').textContent=err.message
  }finally{
    saving=$('cancelAction').disabled=false
    if(dialog.open)updateAction()
  }
}
async function review(match){
  $('summary').textContent=JSON.stringify(await request('match',{match}),null,2)
}
function render(data){
  dashboard=data
  const {role,rules,status,counts,growth}=data
  $('signin').hidden=true
  $('console').hidden=false
  $('heading').textContent=role+' · v'+rules.version
  $('usage').textContent=status.threshold?'Capacity alert · '+status.percent+'% of '+status.limit+' match slots in use.':'Capacity · '+status.percent+'% of '+status.limit+' match slots in use.'
  $('usage').classList.toggle('warning',!!status.threshold)
  $('cards').innerHTML=[['Online',counts.online],['Searching',counts.waiting],['Playing',counts.matches],['Private rooms',counts.rooms],['Players',growth.players],['New · 7 days',growth.recent??0],['Uptime (min)',Math.floor(data.uptime/60)],['SQLite (MB)',(data.size/1048576).toFixed(2)]].map(([k,v])=>'<div><strong>'+v+'</strong>'+k+'</div>').join('')
  $('players').replaceChildren()
  $('cases').innerHTML=['report','inbox','network'].flatMap(kind=>data[kind].map(row=>`<article><b>${esc(row.category??kind)} · #${row.player} ${esc(row.name)}</b> · ${date(row.at)}
    <p>${esc(row.body??'Player report')}</p>${row.match?'<button data-review="'+esc(row.match)+'">View match</button>':''}
    <button data-resolve="${kind}" data-item="${row.item}">Resolve</button></article>`)).join('')||'Nothing pending'
  for(const btn of document.querySelectorAll('[data-review]'))btn.onclick=run(()=>review(btn.dataset.review))
  for(const btn of document.querySelectorAll('[data-resolve]'))btn.onclick=run(()=>commit('resolve',{kind:btn.dataset.resolve,item:Number(btn.dataset.item)}))
  $('settingsOps').hidden=role!=='owner'
  for(const el of $('rules').elements){
    if(!el.name)continue
    if(el.type==='checkbox')el.checked=rules[el.name]
    else el.value=rules[el.name]
  }
  $('pool').innerHTML='<legend>Online rotation</legend>'+Object.entries(games).map(([k,[label]])=>'<label><input type="checkbox" value="'+k+'" '+(rules.kinds.includes(k)?'checked':'')+'>'+label+'</label>').join('')
  $('preview').textContent=''
  $('publish').hidden=true
  $('versions').innerHTML=data.revisions.map(r=>'<article>v'+r.version+' · '+date(r.at)+(r.version===rules.version?' · Current':' <button data-version="'+r.version+'">Roll back</button>')+'</article>').join('')
  for(const btn of document.querySelectorAll('[data-version]'))btn.onclick=run(()=>commit('rollback',{restore:Number(btn.dataset.version),version:rules.version}))
  $('audit').innerHTML=data.audit.map(a=>'<article>'+date(a.at)+' · '+esc(a.role)+' · '+esc(a.action)+' '+esc(a.target)+' · '+esc(a.reason)+'</article>').join('')
  $('metrics').innerHTML=data.metrics.map(m=>'<article>'+esc(m.device)+' · '+esc(m.level)+' · '+m.rounds+' rounds · '+m.pct+'% of possible points</article>').join('')||'No rated rounds yet'
}
const codeInput=$('login').elements.code
codeInput.oninput=()=>{
  codeInput.value=codeInput.value.replace(/\s/g,'')
  codeInput.setCustomValidity(/^[0-9]{0,6}$/.test(codeInput.value)?'':'Use the six digits from your authenticator app. The setup key belongs in the app.')
}
$('login').onsubmit=run(async()=>{
  const args=Object.fromEntries(new FormData($('login')))
  codeInput.value=''
  render(await request('login',args))
  $('login').reset()
})
$('logout').onclick=run(async()=>{await request('logout');location.reload()})
$('reload').onclick=run(async()=>render(await request('status')))
$('match').onsubmit=run(()=>review($('match').elements.match.value))
$('lookup').onsubmit=run(lookup)
async function lookup(){
  const rows=await request('lookup',Object.fromEntries(new FormData($('lookup'))))
  $('players').innerHTML=rows.map(p=>`<article>#${p.player} · ${esc(p.name)} · ${p.rp} RP
    ${['warn',p.suspended?'restore':'suspend',...(dashboard.role==='owner'?['correct']:[])].map(action=>'<button data-action="'+action+'" data-player="'+p.player+'">'+action+'</button>').join(' ')}</article>`).join('')||'No players found'
  for(const btn of document.querySelectorAll('[data-player]'))btn.onclick=run(()=>{
    const player=Number(btn.dataset.player)
    return commit(btn.dataset.action,{player},rows.find(p=>p.player===player))
  })
}
$('rules').oninput=()=>{$('publish').hidden=true;$('preview').textContent=''}
$('rules').onsubmit=run(async()=>{
  const settings={kinds:[...$('pool').querySelectorAll(':checked')].map(el=>el.value)}
  for(const el of $('rules').elements)if(el.name)settings[el.name]=el.type==='checkbox'?el.checked:el.type==='number'?Number(el.value):el.value
  preview=await request('preview',{settings})
  $('preview').textContent=JSON.stringify(preview,null,2)
  $('publish').hidden=false
})
$('publish').onclick=run(()=>commit('publish',{settings:preview,version:dashboard.rules.version}))
setInterval(async()=>{
  if($('console').hidden||document.hidden)return
  try{
    const data=await request('status')
    const {status}=data
    $('usage').classList.toggle('warning',!!status.threshold)
    $('usage').textContent=(status.threshold?'Capacity alert':'Capacity')+' · '+status.percent+'% · '+status.count+' of '+status.limit+' matches · '+data.counts.online+' online'
  }catch(e){$('status').textContent=e.message}
},15000)
request('status').then(render).catch(login)
