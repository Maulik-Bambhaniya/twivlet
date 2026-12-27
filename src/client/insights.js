import {icons} from './avatars.js'
import {config,toast} from './social.js'
import {games,labels} from '../shared/arcade.js'
import {signed,tiers} from '../shared/rank.js'
import {badge} from './art.js'

const box=document.querySelector('#insights')
const find=q=>box.querySelector(q)
const all=q=>box.querySelectorAll(q)
const date=ms=>ms?new Date(ms).toLocaleDateString('en',{day:'numeric',month:'short',year:'numeric'}):'Earlier match'
const escape=value=>String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const pct=(n,d)=>d?Math.round(100*n/d)+'%':'—'
const fmt=ms=>(ms/1000).toFixed(2)+' s'
let practice,canPractice,request=0
box.onclose=()=>{
  request++
  if(location.pathname.startsWith('/@'))history.replaceState(null,'','/')
}
function shell(title,html,back){
  box.innerHTML=`<div class="sheetHead"><button id="backStats">${back?'← Back':'twivlet.'}</button>
    <b>${title}</b><button id="closeStats" aria-label="Close">×</button></div><div class="sheetBody">${html}</div>`
  find('#closeStats').onclick=()=>box.close()
  find('#backStats').onclick=back||(()=>box.close())
  if(!box.open)box.showModal()
  box.scrollTop=0
}
function metrics(items){
  return '<div class="metrics">'+items.map(([label,value])=>'<div><strong>'+value+'</strong><div>'+label+'</div></div>').join('')+'</div>'
}
async function load(path,render){
  const ticket=++request
  if(!box.open)shell('Twivlet','Loading…')
  try{
    const res=await fetch(path)
    if(!res.ok)throw Error()
    const data=await res.json()
    if(ticket===request&&box.open)render(data)
  }catch{
    if(ticket===request&&box.open)shell('Unavailable','<p>This profile or board could not be loaded.</p>')
  }
}
function line(values){
  if(values.length<2)return '<p>Play a rated match to start your rating graph.</p>'
  const sample=values.slice(-51)
  const lo=Math.min(...sample),hi=Math.max(...sample)
  const xy=sample.map((v,i)=>[30+i*440/(sample.length-1),hi===lo?74:121-94*(v-lo)/(hi-lo)])
  const path=xy.map(p=>p.join(',')).join(' ')
  const net=sample.at(-1)-sample[0]
  return `<div class="row"><h3>Rating history</h3><b>${signed(net)} RP · ${sample.length-1} results</b></div>
  <svg viewBox="0 0 500 150" class="curve" role="img" aria-label="From ${sample[0]} to ${sample.at(-1)} RP">
  <defs><linearGradient id="wash" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#9672ef" stop-opacity=".4"/><stop offset="1" stop-color="#9672ef" stop-opacity="0"/></linearGradient></defs>
  <path d="M30 27H470M30 74H470M30 121H470" stroke="#ded3f1" stroke-dasharray="5 5"/>
  <polygon points="30,141 ${path} 470,141" fill="url(#wash)"/>
  <polyline points="${path}" fill="none" stroke="#6840cf" stroke-linejoin="round" stroke-width="4"/>
  ${xy.map(([x,y],i)=>`<circle cx="${x}" cy="${y}" r="${i===xy.length-1?6:3}" fill="#5731b8"><title>${sample[i]} RP</title></circle>`).join('')}
  ${[0,xy.length-1].map(i=>`<text x="${xy[i][0]}" y="${xy[i][1]-12}" text-anchor="middle" font-weight="bold" fill="#271b40">${sample[i]}</text>`).join('')}</svg>`
}
function radar(skills){
  const items=Object.entries(skills)
  const point=(i,r)=>[150+r*Math.sin(i*Math.PI/3),120-r*Math.cos(i*Math.PI/3)]
  const polygon=r=>items.map(([k,v],i)=>point(i,r??(.82*v)).join(',')).join(' ')
  return `<h3>Skill profile</h3><svg class="radar" viewBox="0 0 300 240" role="img" aria-label="${items.map(([k,v])=>k+' '+(v??'unplayed')).join(', ')}">
    ${[20,41,62,82].map(r=>'<polygon points="'+polygon(r)+'" fill="none" stroke="#ded4f2"/>').join('')}
    <polygon points="${polygon()}" fill="#a086f0" fill-opacity=".4" stroke="#6840cf" stroke-width="2"/>
    ${items.map(([k,v],i)=>{
      const [x,y]=point(i,104)
      return `<text x="${x}" y="${y}" text-anchor="middle" fill="#2e2046" font-size="11" font-weight="700">${k}<tspan x="${x}" dy="13" fill="#6840cf">${v==null?'—':v+'%'}</tspan></text>`
    }).join('')}</svg>
    <p>Average share of possible points, weighted equally by game and difficulty. A dash means no rounds yet.</p>`
}
function summary(p){
  const {stats:s,skills}=p
  return `${s?metrics([['Wins',s.wins],['Losses',s.losses],['Draws',s.draws],['Win rate',pct(s.wins,s.matches)],['Streak',s.streak],['Best streak',s.best]]):''}
  <div class="graphs">${s?`<section>${line(s.curve)}
  <h3>By match length</h3>${Object.entries(s.lengths).map(([n,l])=>`<div class="length"><b>${n} rounds</b><meter min="0" max="${l.matches}" value="${l.wins}"></meter>${l.wins}/${l.matches} won</div>`).join('')||'<p>No rated matches yet.</p>'}</section>`:''}
  ${skills?'<section>'+radar(skills)+'</section>':''}</div>
  ${!s&&!skills?'<p>Detailed stats and skills are private.</p>':''}
  ${p.owner?'<p>Only rated matches count toward these stats. '+(p.member?p.qualifying+' of 10 qualifying matches completed.':'Guest profiles are private. Registered players qualify for standings after 10 completed rated matches.')+'</p>':''}
  <details><summary>Rank thresholds</summary><div class="tierList">${tiers.map(([rp,name])=>'<b>'+name+' · '+rp+'</b>').join('')}</div> Crown requires 2,000 RP and a top 100 position.</details>`
}
function gamesTable(p){
  if(!p.stats)return '<p>Game stats are private.</p>'
  return Object.entries(games).map(([kind,[name]])=>{
    const rows=p.stats.games.filter(g=>g.game===name)
    return `<section class="gameRow"><div class="row"><h3>${badge(kind)}${name}</h3>${canPractice?'<button data-train="'+kind+'">Practice</button>':''}</div>
      ${rows.length?'<table><tr><th>Level</th><th>Rounds</th><th>Avg pts</th><th>Of max</th></tr>'+labels.map(label=>{
        const g=rows.find(r=>r.label===label)
        return g?`<tr><td>${label}</td><td>${g.n}</td><td>${g.average}</td><td>${g.percent}%</td></tr>`:''
      }).join('')+'</table>':'<p>No rated rounds yet.</p>'}</section>`
  }).join('')
}
function detail(row){
  return `<p>${row.reason==='complete'?'Final score':row.reason==='void'?'Match void':'Ended by '+row.reason} · ${row.mine} – ${row.theirs} · ${signed(row.delta)} RP</p>
    ${row.rounds.map((r,i)=>{
      const d=r.detail
      return `<div class="roundLine"><div class="row"><b>${i+1}. ${r.game} · ${r.level}</b><b>${r.score} – ${r.other}</b></div>
      ${d?`<p>${fmt(d.ms)} · ${d.success?d.base+' base + '+d.speed+(r.game==='Fault Zone'?' clean waves':' speed')+' + '+d.accuracy+' accuracy':d.base+' partial credit'}</p>`:'<p>Bonus details unavailable for this earlier round.</p>'}</div>`
    }).join('')}
    ${row.id?'<p class="matchId">Match ID · '+row.id+'</p>':''}`
}
function historyList(p){
  if(!p.history)return '<p>Match history is private.</p>'
  return `<div class="filter"><label>Show <select id="filter"><option>All</option>${[...new Set(p.history.map(r=>r.mode))].map(m=>'<option>'+m+'</option>').join('')}</select></label> Latest ${p.member?30:5} matches</div>
    ${p.history.map((r,i)=>r.mode==='Adjustment'?`<div class="roundLine" data-mode="Adjustment">Rating correction · ${signed(r.delta)} RP · ${date(r.at)}</div>`:`<details data-mode="${r.mode}"><summary>${r.outcome} · ${r.mine} – ${r.theirs} · ${signed(r.delta)} RP
    <span>${r.mode} · ${date(r.at)}${r.rival?' · '+r.rival:''}</span></summary>
    ${detail(r)}${p.owner&&r.mode!=='Void'?'<button data-share="'+i+'">Share result</button>':''}</details>`).join('')||'<p>Your match history will appear here.</p>'}`
}
function localHistory(){
  const entries=JSON.parse(localStorage[config.device+'.practice']||'[]')
  const lists=['Solo','Bot'].map((label,i)=>{
    const rows=entries.filter(r=>Number(r.bot!=null)===i)
    return '<h3>'+label+'</h3>'+ (rows.map(r=>`<div class="roundLine"><b>${games[r.kind]?.[0]} · ${labels[r.level]}</b>
      <p>${date(r.at)} · ${fmt(r.ms)} · ${Number(r.score)} pts${i?' vs '+Number(r.bot)+' pts':''} · Best ${Number(localStorage[[config.device,i?'bot':'solo',r.kind,r.level].join('.')])}</p></div>`).join('')||'<p>No rounds recorded.</p>')
  })
  return '<p>The last 30 practice rounds on this device. Guided demos are excluded.</p>'+lists.join('')
}
function privacy(p){
  return '<h3>Public profile</h3><p>Your name, avatar, rank, account date, peak and current RP are public. Choose what else to show. Private rooms and opponents’ names stay hidden.</p>'+
    ['stats','skills','history'].map((k,i)=>`<label class="switch"><input type="checkbox" data-field="${k}" ${p.preferences[k]?'checked':''}> ${['Detailed statistics and rating graph','Skill profile','Rated match history since registration'][i]}</label>`).join('')+
    '<button id="savePrivacy">Save privacy settings</button> <b id="saved"></b>'
}
function showProfile(name,back){
  load('/data/profile'+(name?'?name='+encodeURIComponent(name):''),p=>{
    const r=p.rank
    const tabs=['Overview','Games','History',...(p.owner?['Practice']:[]),...(p.owner&&p.member?['Privacy']:[])]
    shell(p.owner?'My stats':'Player profile',`<div class="identity">
      <div class="avatar">${icons[p.avatar]}</div>
      <div><small>${r.name} · ${p.position?'#'+p.position:p.member?'Unplaced':'Guest'}</small>
      <h2>${p.name}</h2>${p.joined?'<div>Joined '+date(p.joined)+'</div>':''}</div>
      <div class="rating"><strong>${p.rp} RP</strong><div>Peak ${p.peak} RP</div></div></div>
      ${r.next?`<progress max="${r.target-r.floor}" value="${p.rp-r.floor}"></progress><div class="row"><b>${r.name}</b><span>${r.target-p.rp} RP to ${r.next}</span></div>`:''}
      <div class="tabs">${tabs.map(t=>'<button data-tab="'+t+'">'+t+'</button>').join('')}</div>
      <div id="tabContent"></div>
      ${p.member?'<button id="copyProfile">Share profile</button>':''}`,back)
    const switchTab=t=>{
      for(const btn of all('[data-tab]'))btn.setAttribute('aria-pressed',btn.dataset.tab===t)
      find('#tabContent').innerHTML=({Overview:summary,Games:gamesTable,History:historyList,Practice:localHistory,Privacy:privacy})[t](p)
      for(const b of all('[data-train]'))b.onclick=()=>{box.close();practice(b.dataset.train)}
      if(find('#filter'))find('#filter').onchange=e=>{
        for(const d of all('[data-mode]'))d.hidden=e.target.value!=='All'&&d.dataset.mode!==e.target.value
      }
      for(const btn of all('[data-share]'))btn.onclick=()=>share(p.history[btn.dataset.share],()=>showProfile(name,back))
      if(find('#savePrivacy'))find('#savePrivacy').onclick=async()=>{
        const fields=[...all('[data-field]')]
        const flags=fields.map(el=>+el.checked).join('')
        const res=await fetch('/privacy/'+flags,{method:'POST'})
        if(res.ok)fields.forEach(el=>p.preferences[el.dataset.field]=el.checked)
        if(find('#saved'))find('#saved').textContent=res.ok?'Saved':'Could not save'
      }
    }
    for(const btn of all('[data-tab]'))btn.onclick=()=>switchTab(btn.dataset.tab)
    if(find('#copyProfile'))find('#copyProfile').onclick=()=>copy(config.base+'/@'+p.name,find('#copyProfile'))
    switchTab('Overview')
  })
}
function leaders(key='rp',q='',page=1){
  load('/data/leaders?'+new URLSearchParams({sort:key,q,page}),d=>{
    const unit=key==='streak'?'wins':'RP'
    const value=r=>(key==='weekly'?signed(r.value):r.value)+' '+unit
    const podium=d.podium.map(r=>`<button data-player="${r.name}"><div>${icons[r.avatar]}</div>#${r.position} · ${r.name}<br><b>${value(r)}</b></button>`).join('')
    shell('Leaderboard',`<div class="tabs">${Object.entries({rp:'Global RP',weekly:'Weekly gain',streak:'Best streak'}).map(([k,label])=>'<button data-sort="'+k+'" aria-pressed="'+(k===key)+'">'+label+'</button>').join('')}</div>
      <p>${key==='weekly'?'Net RP since Monday, 00:00 UTC.':key==='rp'?'Active players in the last 30 days.':'Longest rated win streak. Draws preserve streaks.'} Movement since midnight UTC.</p>
      <div class="podium">${podium}</div>
      <form class="row" id="search"><input maxlength="16" placeholder="Find a username" aria-label="Username" value="${escape(q)}"><button>Search</button></form>
      ${d.mine?'<p>You · #'+d.mine.position+' · '+value(d.mine)+'</p>':''}
      ${d.rows.map(r=>`<button class="leader" data-player="${r.name}"><b>#${r.position}</b><b>${icons[r.avatar]} ${r.name}</b><span>${r.movement==null?'New':r.movement===0?'—':signed(r.movement)}</span><b>${value(r)}</b></button>`).join('')||(d.total?'<p>No matching players.</p>':'<h3>No qualifying players yet</h3><p>Registered players enter after 10 completed rated matches. Guests and abandoned matches do not count.</p>')}
      ${d.pages>1?`<div class="row"><button id="prev" ${d.page===1?'disabled':''}>Previous</button> ${d.page} / ${d.pages}<button id="next" ${d.page===d.pages?'disabled':''}>Next</button></div>`:''}`)
    for(const b of all('[data-sort]'))b.onclick=()=>leaders(b.dataset.sort,q)
    for(const b of all('[data-player]'))b.onclick=()=>showProfile(b.dataset.player,()=>leaders(key,q,page))
    find('#search').onsubmit=e=>{e.preventDefault();leaders(key,find('#search input').value.trim())}
    if(find('#prev')){
      find('#prev').onclick=()=>leaders(key,q,d.page-1)
      find('#next').onclick=()=>leaders(key,q,d.page+1)
    }
  })
}
async function copy(text,button){
  try{
    if(navigator.share){await navigator.share({text});return}
    if(navigator.clipboard)await navigator.clipboard.writeText(text)
    else {
      const area=document.createElement('textarea')
      area.value=text;button.after(area);area.select()
      if(!document.execCommand('copy')){button.textContent='Copy selected text';return}
      area.remove()
    }
    button.textContent='Copied!'
  }catch(e){if(e.name!=='AbortError')button.textContent='Sharing unavailable'}
}
function share(row,back){
  const title={Win:'Victory!',Loss:'Defeat',Draw:'A draw',Void:'Match void'}[row.outcome]
  const caption=row.mode+' · '+row.rounds.length+' rounds played · '+signed(row.delta)+' RP'
  const text='twivlet. '+title+' '+row.mine+' – '+row.theirs+' · '+caption
  const svg=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 840 480" width="840" height="480">
    <rect width="840" height="480" rx="42" fill="#281b45"/>
    <circle cx="70" cy="430" r="140" fill="#7651d8"/><circle cx="813" cy="55" r="148" fill="#ffad6e"/>
    <path d="M680 270h68l-38 46h42l-86 96 19-63h-39Z" fill="#ffe476"/>
    <g font-family="system-ui,sans-serif" text-anchor="middle" fill="white" font-weight="800">
    <text x="420" y="82" font-size="42" letter-spacing="-2">twivlet.</text>
    <text x="420" y="170" font-size="40" fill="#d0bbff">${title}</text>
    <text x="420" y="297" font-size="102">${row.mine} – ${row.theirs}</text>
    <text x="420" y="380" font-size="24">${caption}</text></g></svg>`
  shell('Share result',`<div class="shareCard">${svg}</div><div class="row"><button id="copyResult">Share text</button><button id="download">Save PNG</button></div><p>This card omits player names and the match ID.</p>`,back)
  find('#copyResult').onclick=()=>copy(text,find('#copyResult'))
  find('#download').onclick=async()=>{
    const img=new Image()
    img.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg)
    await img.decode()
    const canvas=document.createElement('canvas')
    canvas.width=1680;canvas.height=960
    canvas.getContext('2d').drawImage(img,0,0,1680,960)
    const link=document.createElement('a')
    link.href=canvas.toDataURL('image/png')
    link.download='twivlet-result.png'
    link.click()
  }
}
export function open(page,arg,train,canTrain){
  practice=train;canPractice=canTrain
  if(page==='stats')return showProfile(arg)
  if(page==='leaders')return leaders()
  const s=arg,i=s.i
  const row={id:s.id,mine:s.total[i],theirs:s.total[1-i],delta:s.change,reason:s.reason,
    outcome:s.reason==='void'?'Void':s.winner<0?'Draw':s.winner===i?'Win':'Loss',
    mode:s.private?'Private':s.eligible?'Rated':'Unrated',
    rounds:s.history.map(r=>({game:r.game??'Flash Memory',level:r.label,score:r.scores[i],other:r.scores[1-i],detail:r.details?.[i]}))}
  if(page==='share')return share(row)
  shell('Score details',detail(row))
}
