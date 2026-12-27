import {canHop,hazards,hopMs,packet,shelterMs} from '../shared/pulse.js'

export function runnerUI(content,b,own,rival,elapsed,pick){
  const m=rival||own
  const unlocked=m.hits.length===b.count
  const w=b.width,dx=540/(w-1),dy=286/(b.height-1)
  const point=n=>[n%w*dx,Math.floor(n/w)*dy]
  const wire=([a,c])=>'M'+point(a)+'L'+point(c)
  const links=b.links.flatMap((list,a)=>list.filter(c=>c>a).map(c=>[a,c]))
  const enabled=n=>!rival&&!m.travelling&&canHop(b,m.pos,n)
  function node(n){
    const blocked=b.blocked.includes(n)
    const shard=b.items.includes(n)&&!m.hits.includes(n)
    let shape='<circle r="7" fill="var(--sheet)" stroke="var(--purple)" stroke-width="3"/>'
    if(blocked)shape='<circle r="13" fill="var(--sheet)"/><path stroke="var(--danger)" stroke-width="5" d="M-8 -8L8 8M8 -8L-8 8"/>'
    if(shard)shape='<path class="spark" fill="var(--gold)" stroke="#a6600d" stroke-width="3" d="M0 -16L12 0L0 16L-12 0Z"/><path fill="#fff9c9" d="M0 -11L0 8L-7 0Z"/>'
    if(n===0)shape='<circle r="16" stroke="var(--purple)" stroke-width="3" fill="var(--soft)"/><text y="-24">IN</text>'
    if(n===b.goal)shape=`<g fill="${unlocked?'var(--purple)':'var(--gold)'}"><rect x="-16" y="-16" width="32" height="32" rx="7"/>
      <path d="${unlocked?'M-9 0H9M2 -7L9 0L2 7':'M-6 0V-5a6 6 0 0 1 12 0V0M-7 0H7V8H-7Z'}" stroke="${unlocked?'var(--sheet)':'var(--edge)'}" stroke-width="4" fill="none"/><text y="36">OUT</text></g>`
    return `<g transform="translate(${point(n)})" data-cell="${n}" class="${enabled(n)?'reachable':''}">
      ${shape}<circle class="target" r="21" fill="transparent"/></g>`
  }
  const stage=document.createElement('div')
  stage.className='pulseStage'
  stage.dataset.pos=m.pos
  stage.dataset.hops=m.hops
  stage.innerHTML=`
    ${rival?'<div class="watch">You +'+own.score+' pts · Live rival view</div>':''}
    <div class="terminal">
      <div class="telemetry">
        <span class="shards">◆ ${m.hits.length}/${b.count} shards</span>
        <span>${unlocked?'OUT open':'OUT locked'}</span>
        <span>${b.errors+1-m.misses.length} ${m.misses.length===b.errors?'life':'lives'}</span><span>${m.hops} ${m.hops===1?'hop':'hops'}</span>
      </div>
      <svg class="network${rival?' rival':''}" viewBox="0 0 720 492" aria-label="${rival?'Live rival':'Pulse Runner'} wire maze">
        <path stroke="var(--line)" stroke-width="3" fill="none" d="M20 52V20H52M668 20H700V52M20 440V472H52M668 472H700V440"/>
        <g transform="translate(360 246) rotate(-11) skewX(9) translate(-270 -143)">
          <path stroke="var(--wire)" stroke-width="5" d="${links.map(wire).join('')}"/>
          <path stroke="var(--purple)" stroke-width="6" d="${m.trail.map(wire).join('')}"/>
          ${b.links.map((_,n)=>node(n)).join('')}
          <g pointer-events="none">
            <g stroke="var(--beam)" stroke-width="3" class="laser">
              <path d="M0 -24V310"/><path d="M-24 0H564" visibility="${b.level?'visible':'hidden'}"/>
            </g>
            ${b.patrols.map(()=>'<g class="ice"><path d="M-18 0Q0 -25 18 0Q0 25 -18 0Z" fill="var(--sheet)" stroke="var(--beam)" stroke-width="4"/><circle r="6" fill="var(--danger)"/></g>').join('')}
            <g class="packet"><circle r="12" fill="var(--purple)" stroke="var(--sheet)" stroke-width="4"/>
              <circle class="shelter" r="18" stroke="var(--purple)" stroke-width="2" fill="none"/></g>
          </g>
        </g>
      </svg>
      <div class="pulseNote" role="status"></div>
    </div>`
  content.querySelector('.pulseStage')?.remove()
  content.append(stage)
  const svg=stage.querySelector('svg')
  const [vertical,horizontal]=svg.querySelectorAll('.laser path')
  const eyes=svg.querySelectorAll('.ice')
  const runner=svg.querySelector('.packet'),shield=svg.querySelector('.shelter')
  const note=stage.querySelector('.pulseNote')
  const translate=(el,x,y)=>el.setAttribute('transform','translate('+x*dx+' '+y*dy+')')
  let frame
  function animate(){
    const t=Math.max(0,Math.min(elapsed(),b.time))
    const field=hazards(b,t)
    translate(vertical,field.x,0)
    translate(horizontal,0,field.y)
    field.patrols.forEach(({x,y},i)=>translate(eyes[i],x,y))
    const {x,y}=packet(b,m,t)
    translate(runner,x,y)
    const remaining=m.at+hopMs+shelterMs-t
    const protectedNow=t>=m.at+hopMs&&(m.pos===0||remaining>0)
    shield.style.visibility=protectedNow?'visible':'hidden'
    shield.setAttribute('stroke-dasharray',(m.pos===0?114:Math.max(0,114*remaining/shelterMs))+' 115')
    const hit=m.damage&&t-m.damage.at<1150
    const status=hit?m.damage.cause+' hit · '+(m.pos===0?'Back at IN · ':'')+'Shards kept':
      unlocked?'All shards collected · Reach OUT':m.pos===0&&!m.travelling?'Safe at IN · Collect every gold shard':
      protectedNow?'Beam shield active · Avoid patrols':'Exposed · Dodge red beams and patrols'
    if(note.textContent!==status){
      note.textContent=status
      note.classList.toggle('burn',!!hit)
    }
    frame=requestAnimationFrame(animate)
  }
  animate()
  if(!rival){
    const pad=document.createElement('div')
    pad.className='pad'
    const keys={}
    for(const [d,symbol,name,key] of [[-w,'↑','Up','w'],[-1,'←','Left','a'],[w,'↓','Down','s'],[1,'→','Right','d']]){
      const button=document.createElement('button')
      const n=m.pos+d
      button.textContent=symbol
      button.setAttribute('aria-label',name)
      button.disabled=!enabled(n)
      button.onclick=()=>pick(n)
      pad.append(button)
      keys['arrow'+name.toLowerCase()]=keys[key]=n
    }
    stage.append(pad)
    svg.onclick=e=>{
      const target=e.target.closest('.reachable')
      if(target)pick(Number(target.dataset.cell))
    }
    document.onkeydown=e=>{
      if(document.querySelector('dialog[open]')||e.altKey||e.metaKey||e.ctrlKey)return
      const n=keys[e.key.toLowerCase()]
      if(n==null)return
      e.preventDefault()
      if(enabled(n))pick(n)
    }
    stage.insertAdjacentHTML('beforeend','<div class="pulseHelp">WASD, arrows or tap a linked node · × blocked<br>Nodes briefly shield beams. Patrols can still catch you.</div>')
  }
  return ()=>cancelAnimationFrame(frame)
}
