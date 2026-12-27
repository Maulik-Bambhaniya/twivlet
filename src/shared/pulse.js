// All clocks below are milliseconds since play began, including after a reconnect.
export const hopMs=180
export const shelterMs=850
const sampleMs=12

export function buildPulse(b,shuffle){
  let route
  do{
    network(b,shuffle)
    route=plan(b)
  }while(!route)
  solutions.set(b,route)
}
function network(b,shuffle){
  const {width:w,height:h,level}=b
  const size=w*h
  b.goal=size-1
  b.links=Array.from({length:size},()=>[])
  const edges=[]
  for(let n=0;n<size;n++){
    if(n%w<w-1)edges.push([n,n+1])
    if(n+w<size)edges.push([n,n+w])
  }
  // A random spanning tree plus shortcuts. Only obstruct leaves, preserving
  // connectivity between every traversable node and the two endpoints.
  const groups=b.links.map((_,i)=>i)
  const extra=[]
  function link(a,c){b.links[a].push(c);b.links[c].push(a)}
  for(const [a,c] of shuffle(edges)){
    if(groups[a]===groups[c]){extra.push([a,c]);continue}
    const prior=groups[c]
    for(let i=0;i<size;i++)if(groups[i]===prior)groups[i]=groups[a]
    link(a,c)
  }
  const inner=shuffle(groups.map((_,i)=>i).slice(1,-1))
  b.blocked=inner.filter(n=>b.links[n].length===1).slice(0,level+2)
  const usable=n=>!b.blocked.includes(n)
  for(const [a,c] of extra.filter(([a,c])=>usable(a)&&usable(c)).slice(0,Math.ceil(size*.23)))link(a,c)
  const nodes=inner.filter(usable)
  b.items=[]
  // Spread the shards over the network, rather than clustering at the entrance.
  while(b.items.length<b.count){
    const spread=n=>Math.min(...[0,b.goal,...b.items].map(k=>Math.abs(n%w-k%w)+Math.abs(Math.floor(n/w)-Math.floor(k/w))))
    b.items.push(nodes.reduce((best,n)=>spread(n)>spread(best)?n:best))
  }
  b.patrols=[]
  for(const first of nodes){
    if(b.patrols.length>=(level>=2?2:level))break
    const route=[first]
    while(route.length<6){
      const next=shuffle(b.links[route.at(-1)]).find(n=>n!==0&&usable(n)&&!route.includes(n))
      if(next==null)break
      route.push(next)
    }
    if(route.length>=3)b.patrols.push(route)
  }
}

export const canHop=(b,from,to)=>b.links[from]?.includes(to)&&!b.blocked.includes(to)
const bounce=(t,d)=>d-Math.abs(d-t%(2*d))
export function hazards(b,t){
  const x=bounce(t/(1050-b.level*105)+.45,b.width)-.5
  const y=b.level?bounce(t/(1220-b.level*105)+b.height*.58,b.height)-.5:-2
  const patrols=b.patrols.map(route=>{
    const index=bounce(t/(940-b.level*80),route.length-1)
    const i=Math.min(route.length-2,Math.floor(index))
    return along(b,route[i],route[i+1],index-i)
  })
  return {x,y,patrols}
}
function along(b,a,c,f){
  const w=b.width
  return {x:a%w+(c%w-a%w)*f,y:Math.floor(a/w)+(Math.floor(c/w)-Math.floor(a/w))*f}
}
export function packet(b,m,t){
  return along(b,m.from,m.pos,Math.max(0,Math.min(1,(t-m.at)/hopMs)))
}
function danger(b,m,t,field,margin=0){
  if(m.pos===0&&t>=m.at+hopMs)return null
  const {x,y}=packet(b,m,t)
  if(field.patrols.some(p=>(p.x-x)**2+(p.y-y)**2<(.23+margin)**2))return 'Patrol'
  const age=t-m.at
  if(age>=hopMs&&age<hopMs+shelterMs)return null
  if(Math.abs(x-field.x)<.075+margin||Math.abs(y-field.y)<.075+margin)return 'Beam'
  return null
}
export function pulseStart(){
  return {pos:0,from:0,at:-hopMs,hops:0,trail:[],checked:0,travelling:false}
}
export function pulseHop(b,m,n,t){
  if(m.travelling||!canHop(b,m.pos,n)||t<m.at+hopMs||t+hopMs>b.time)return false
  m.from=m.pos
  m.last=m.pos=n
  m.at=t
  m.checked=t
  m.hops++
  m.travelling=true
  return true
}
export function pulseTick(b,m,elapsed,finish){
  const end=Math.min(elapsed,b.time)
  if(m.score!==null||end<=m.checked)return false
  if(!m.travelling&&m.pos===0){m.checked=end;return false}
  let changed=false
  // Sample along the wire even if a timer was late. Always evaluate arrival.
  while(m.checked<end){
    const arrival=m.at+hopMs
    const t=m.checked=Math.min(end,m.checked+sampleMs,m.travelling?arrival:Infinity)
    const cause=danger(b,m,t,hazards(b,t))
    if(cause){
      m.misses.push(m.pos)
      m.damage={at:t,cause,node:m.pos}
      m.pos=m.from=0
      m.travelling=false
      m.at=t-hopMs
      m.checked=end
      if(m.misses.length>b.errors)finish(b,m,b.time-t)
      return true
    }
    if(m.travelling&&t>=arrival){
      m.travelling=false
      if(!m.trail.some(([a,c])=>a===m.from&&c===m.pos||c===m.from&&a===m.pos))m.trail.push([m.from,m.pos])
      if(b.items.includes(m.pos)&&!m.hits.includes(m.pos))m.hits.push(m.pos)
      m.progress=b.count*m.hits.length/(b.count+1)
      changed=true
      if(m.pos===b.goal&&m.hits.length===b.count){finish(b,m,b.time-t,true);break}
    }
  }
  return changed
}

// Search safe timed hops, including waiting on a sheltered node. Local bot and
// guided practice use the same geometry and hazard clock as human players.
const solutions=new WeakMap()
const hints=new WeakMap()
const stepMs=300
function plan(b){
  const route=[]
  const targets=new Set(b.items)
  let pos=0,at=-hopMs
  while(route.length*stepMs<b.time){
    if(!targets.size)targets.add(b.goal)
    const segment=search(b,pos,at,route.length*stepMs,targets)
    if(!segment)return
    for(const n of segment){
      if(n!==pos)at=route.length*stepMs
      route.push({pos,to:n===pos?undefined:n})
      pos=n
    }
    targets.delete(pos)
    if(pos===b.goal)return route
  }
}
function search(b,pos,at,t,targets){
  let queue=[{pos,at,path:[]}]
  for(let step=0;step<40&&queue.length;step++){
    const time=t+step*stepMs
    if(time+hopMs>b.time)return
    const next=new Map()
    const fields=[0,30,60,90,120,150,179,180,210,240,270,300].map(dt=>[time+dt,hazards(b,time+dt)])
    for(const state of queue){
      for(const n of [...b.links[state.pos],state.pos]){
        if(b.blocked.includes(n))continue
        const at=n===state.pos?state.at:time
        if(next.get(n)?.at>=at)continue
        const test={from:state.pos,pos:n,at}
        // Extra clearance covers the gaps between planning samples.
        if(fields.some(([when,field])=>danger(b,test,when,field,.035)))continue
        const path=[...state.path,n]
        if(targets.has(n))return path
        next.set(n,{pos:n,at,path})
      }
    }
    queue=[...next.values()]
  }
}
export function pulseBot(b,m,t){
  if(m.score!==null||m.travelling||m.hops&&t<m.at+stepMs)return
  const planned=solutions.get(b)?.[Math.floor(t/stepMs)]
  if(planned?.pos===m.pos&&t%stepMs<15)return planned.to
  if(planned?.pos===m.pos&&planned.to==null)return
  const prior=hints.get(m)
  if(prior?.pos===m.pos&&prior.hops===m.hops&&prior.until>t)return prior.n
  const targets=new Set(b.items.filter(n=>!m.hits.includes(n)))
  if(!targets.size)targets.add(b.goal)
  const first=search(b,m.pos,m.at,t,targets)?.[0]
  const n=first===m.pos?undefined:first
  hints.set(m,{pos:m.pos,hops:m.hops,until:t+100,n})
  return n
}
