import {games} from '../shared/arcade.js'
const $=id=>document.getElementById(id)
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const date=t=>new Date(t).toLocaleString()
let dashboard,preview
function login(){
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
async function commit(action,args){
  const reason=prompt('Confirm '+action+' with a reason for the audit log. Warning text is shown to the player.')
  if(!reason)return
  render(await request(action,{...args,reason,request:crypto.randomUUID()}))
  $('status').textContent='Saved · '+action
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
  $('cases').innerHTML=['report','inbox'].flatMap(kind=>data[kind].map(row=>`<article><b>${esc(row.category??kind)} · #${row.player} ${esc(row.name)}</b> · ${date(row.at)}
    <p>${esc(row.body??'Player report')}</p>${kind==='report'?'<button data-review="'+esc(row.match)+'">View match</button>':''}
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
$('login').onsubmit=run(async()=>{
  const args=Object.fromEntries(new FormData($('login')))
  $('login').reset()
  render(await request('login',args))
})
$('logout').onclick=run(async()=>{await request('logout');location.reload()})
$('reload').onclick=run(async()=>render(await request('status')))
$('match').onsubmit=run(()=>review($('match').elements.match.value))
$('lookup').onsubmit=run(async()=>{
  const rows=await request('lookup',Object.fromEntries(new FormData($('lookup'))))
  $('players').innerHTML=rows.map(p=>`<article>#${p.player} · ${esc(p.name)} · ${p.rp} RP
    ${['warn',p.suspended?'restore':'suspend',...(dashboard.role==='owner'?['correct']:[])].map(action=>'<button data-action="'+action+'" data-player="'+p.player+'">'+action+'</button>').join(' ')}</article>`).join('')||'No players found'
  for(const btn of document.querySelectorAll('[data-player]'))btn.onclick=run(()=>{
    const action=btn.dataset.action
    const delta=action==='correct'?Number(prompt('Signed RP correction, from −50 to +50')):undefined
    if(action==='correct'&&!delta)return
    return commit(action,{player:Number(btn.dataset.player),delta})
  })
})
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
