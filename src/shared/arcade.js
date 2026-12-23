export const games={
  flash:['Flash Memory','Remember the purple tiles, then pick them in any order.'],
  fault:['Fault Zone','Move the dot one square at a time. Stay off striped tiles when the wave hits.'],
  circuit:['Circuit Shift','Tap to rotate wires clockwise. Connect the lightning bolt to every ring. Bolted tiles are fixed.'],
  signal:['Signal Hunt','Find each listed code on the board. Choose them in any order.'],
  echo:['Echo Match','Select two identical codes to pair them. Ignore codes that appear only once.'],
  runner:['Pulse Runner','Move one square at a time. Collect all diamonds, avoid spikes, then reach the flag.'],
  sequence:['Pulse Sequence','Watch the flashes, then repeat them in order. A tile can flash more than once.'],
  lock:['Phase Lock','Press Lock or Space when the needle is in the green band. Aim for the center.']
}
export const labels=['Easy','Medium','Hard','Very hard']
export const random=n=>Math.floor(crypto.getRandomValues(new Uint32Array(1))[0]*n/4294967296)
export const range=n=>Array.from({length:n},(_,i)=>i)
export function shuffle(items){
  const a=[...items]
  for(let i=a.length-1;i>0;i--){
    const j=random(i+1)
    ;[a[i],a[j]]=[a[j],a[i]]
  }
  return a
}
export function draw(deck,previous){
  if(!deck.length){
    deck.push(...shuffle(Object.keys(games)))
    if(deck.at(-1)===previous) deck.unshift(deck.pop())
  }
  return deck.pop()
}
export function neighbors(w,n){
  return [n-w,n+1,n+w,n-1].filter(k=>k>=0&&k<w*w&&
    Math.abs(k%w-n%w)+Math.abs(Math.floor(k/w)-Math.floor(n/w))===1)
}
export const rotate=x=>((x<<1)&15)|(x>>3)
const port=(a,b)=>b===a+1?2:b===a-1?8:b>a?4:1
export function connected(w,tiles){
  const seen=new Set([0])
  for(const n of seen) for(const k of neighbors(w,n))
    if((tiles[n]&port(n,k))&&(tiles[k]&port(k,n))) seen.add(k)
  return [...seen]
}
function circuit(b,cells){
  const {width:w,level:l}=b
  // Build a random tree and retain the branches leading to the right edge.
  const parent=new Map([[0,null]])
  const stack=[0]
  while(stack.length){
    const n=stack.at(-1)
    const k=shuffle(neighbors(w,n)).find(x=>!parent.has(x))
    if(k===undefined) stack.pop()
    else {parent.set(k,n);stack.push(k)}
  }
  b.outputs=shuffle(range(w)).slice(0,b.count).map(i=>i*w+w-1)
  const solution=cells.map(()=>0)
  for(let n of b.outputs) while(n!==0){
    const k=parent.get(n)
    solution[n]|=port(n,k)
    solution[k]|=port(k,n)
    n=k
  }
  b.fixed=shuffle(cells.filter(n=>solution[n]&&n!==0&&!b.outputs.includes(n))).slice(0,2*l)
  while(b.fixed.length<2*l) b.fixed.push(cells.find(n=>!b.fixed.includes(n)&&n!==0))
  b.answer=solution
  const active=cells.filter(n=>solution[n]&&!b.fixed.includes(n)&&solution[n]!==15)
  // Break at least one edge of the unique solution, even on a tiny board.
  const broken=active[0]
  let required=0
  b.tiles=solution.map((v,n)=>{
    if(!v) return [3,5,6,9,10,12][random(6)]
    if(b.fixed.includes(n)) return v
    const turns=n===broken?1:random(4)
    let tile=v
    for(let j=0;j<turns;j++) tile=rotate(tile)
    for(let t=tile;t!==v;t=rotate(t)) required++
    return tile
  })
  // Decorative wires must not accidentally solve a scrambled board.
  if(b.outputs.every(n=>connected(w,b.tiles).includes(n)))
    b.tiles=b.tiles.map((v,n)=>solution[n]?v:0)
  b.budget=required+4+l*2
}
function path(w,start,goal,blocked){
  const paths=new Map([[start,[]]])
  for(const [n,steps] of paths){
    if(n===goal) return steps
    for(const k of neighbors(w,n)) if(!blocked.includes(k)&&!paths.has(k)) paths.set(k,[...steps,k])
  }
}
function codes(size,len){
  const symbols='ABCDEFGHJKMNPQRSTUVWXYZ23456789'
  const set=new Set()
  while(set.size<size) set.add(range(len).map(()=>symbols[random(symbols.length)]).join(''))
  return [...set]
}
export function create(kind,l){
  const widths={flash:4+l,echo:4+l,signal:[4,5,5,6][l],sequence:3,runner:4+l,fault:5,circuit:3+l,lock:1}
  const counts={flash:[4,7,10,13],fault:[5,8,12,15],circuit:[1,1,2,3],runner:[1,2,3,4],
    sequence:[4,6,8,10],signal:[2,3,5,7],lock:[3,4,5,7],echo:[4,6,9,12]}
  const seconds={flash:[10,12,15,18],fault:[12,16,20,24],sequence:[8,12,15,18],lock:[10,15,20,25]}
  const errors={echo:[4,3,2,2],signal:[4,3,2,1],sequence:[2,2,1,1],lock:[4,3,2,2],runner:[2,2,1,1],fault:[2,2,1,1]}
  const w=widths[kind], cells=range(w*w), count=counts[kind][l]
  const b={kind,level:l,width:w,count,label:labels[l],base:100+50*l,preview:0,
    time:1000*(seconds[kind]??[15,20,30,40])[l],errors:(errors[kind]??[3,2,2,1])[l]}
  switch(kind){
    case 'flash':
      b.preview=4000-l*500
      b.targets=shuffle(cells).slice(0,count)
      break
    case 'sequence':
      b.interval=[800,650,500,400][l]
      b.preview=count*b.interval
      b.targets=range(count).map(()=>random(9))
      break
    case 'signal':
      b.codes=codes(cells.length,3+l)
      b.targets=shuffle(cells).slice(0,count)
      b.find=b.targets.map(n=>b.codes[n])
      break
    case 'echo':{
      const pool=codes(cells.length-count,l+2)
      b.codes=shuffle([...pool,...pool.slice(0,count)])
      break
    }
    case 'circuit':circuit(b,cells);break
    case 'runner':
      b.goal=cells.at(-1)
      b.items=shuffle(cells.slice(1,-1)).slice(0,count)
      b.spikes=[]
      for(const n of shuffle(cells.slice(1,-1))){
        if(b.items.includes(n)) continue
        if([...b.items,b.goal].every(k=>path(w,0,k,[...b.spikes,n]))) b.spikes.push(n)
        if(b.spikes.length===count) break
      }
      break
    case 'fault':
      b.warning=[1800,1500,1200,900][l]
      b.waves=range(count).map(()=>{
        const danger=[]
        for(const n of shuffle(cells)){
          const blocked=[...danger,n]
          if(blocked.every(x=>neighbors(w,x).some(k=>!blocked.includes(k)))) danger.push(n)
          if(danger.length>=10+l*2) break
        }
        return danger
      })
      break
    case 'lock':
      b.band=[30,23,16,10][l]
      b.centers=range(count).map((_,i)=>i%2?20+random(21):60+random(21))
  }
  return b
}
export function start(b){
  const m={hits:[],misses:[],score:null,progress:0}
  if(b.kind==='circuit') Object.assign(m,{tiles:[...b.tiles],powered:connected(b.width,b.tiles),turns:0})
  if(b.kind==='fault') Object.assign(m,{pos:12,wave:0})
  if(b.kind==='runner') m.pos=0
  if(b.kind==='lock') m.precision=0
  return m
}
export function needle(b,elapsed){
  const cycles=(.32+.045*b.level)*(elapsed/1000)*(1+.25*elapsed/b.time)
  return 100*Math.abs(1-(cycles*2)%2)
}
export function finishRound(b,m,left,success=false){
  if(m.score!==null) return
  m.success=success
  m.ms=b.time-left
  if(!success){
    m.score=Math.round(b.base*.30*m.progress/b.count)
    m.award={base:m.score,speed:0,accuracy:0}
    return
  }
  let speed=left/b.time, accuracy=1-m.misses.length/(b.errors+1)
  if(b.kind==='fault') speed=m.hits.length/b.count
  if(b.kind==='circuit') accuracy=Math.min(1,(b.budget-4-b.level*2)/m.turns)
  if(b.kind==='lock') accuracy=m.precision/b.count
  m.score=Math.round(b.base*(1+.5*speed+.25*accuracy))
  // Allocate the rounding remainder so the displayed parts add up exactly.
  const bonus=Math.round(b.base*.5*speed)
  m.award={base:b.base,speed:bonus,accuracy:m.score-b.base-bonus}
}
export function tickWave(b,m,elapsed){
  if(b.kind!=='fault'||m.score!==null) return false
  const before=m.wave
  while(m.wave<b.count && elapsed>=Math.round((m.wave+1)*b.time/b.count)){
    const hit=b.waves[m.wave].includes(m.pos)
    if(hit) m.misses.push(m.pos)
    else m.hits.push(m.pos)
    m.damaged=hit
    m.wave++
    if(m.misses.length>b.errors) {finishRound(b,m,b.time-Math.round(m.wave*b.time/b.count));break}
    m.progress=m.wave
    if(m.wave===b.count) finishRound(b,m,0,true)
  }
  return before!==m.wave
}
export function action(b,m,n,elapsed){
  if(m.score!==null||elapsed<0||elapsed>=b.time||!Number.isInteger(n)||n<0||n>=b.width**2) return false
  let success=false
  switch(b.kind){
    case 'flash':
    case 'signal':
      if(m.hits.includes(n)||m.misses.includes(n)) return false
      if(b.targets.includes(n)) m.hits.push(n)
      else m.misses.push(n)
      m.progress=m.hits.length
      break
    case 'echo':
      if(m.hits.includes(n)||m.first===n) return false
      m.wrong=[]
      if(m.first==null) m.first=n
      else {
        if(b.codes[m.first]===b.codes[n]) m.hits.push(m.first,n)
        else {m.wrong=[m.first,n];m.misses.push(n)}
        m.first=null
      }
      m.progress=m.hits.length/2
      break
    case 'sequence':
      m.good=n===b.targets[m.progress]
      if(m.good) {m.hits.push(n);m.progress++}
      else m.misses.push(n)
      break
    case 'runner':
    case 'fault':
      if(!neighbors(b.width,m.pos).includes(n)) return false
      if(b.kind==='runner'&&b.spikes.includes(n)) m.misses.push(n)
      else m.pos=n
      if(b.items?.includes(n)&&!m.hits.includes(n)) m.hits.push(n)
      if(b.kind==='runner'){
        m.progress=b.count*m.hits.length/(b.count+1)
        success=m.hits.length===b.count&&m.pos===b.goal
      }
      break
    case 'circuit':
      if(b.fixed.includes(n)||!m.tiles[n]||m.tiles[n]===15) return false
      m.tiles[n]=rotate(m.tiles[n])
      m.powered=connected(b.width,m.tiles)
      m.turns++
      m.progress=b.outputs.filter(k=>m.powered.includes(k)).length
      break
    case 'lock':{
      if(m.at!=null&&elapsed-m.at<180) return false
      m.at=elapsed
      const error=Math.abs(needle(b,elapsed)-b.centers[m.progress])/(b.band/2)
      m.good=error<=1
      if(m.good){m.precision+=1-error;m.hits.push(n);m.progress++}
      else m.misses.push(n)
      break
    }
  }
  m.last=n
  if(success||m.progress===b.count) finishRound(b,m,b.time-elapsed,true)
  else if(m.misses.length>b.errors||m.turns>=b.budget) finishRound(b,m,b.time-elapsed)
  return true
}
export function visible(b,phase,elapsed){
  const {targets,answer,waves,...board}=b
  if(phase==='prepare') return {kind:b.kind,label:b.label,time:b.time,preview:b.preview}
  if(phase==='reveal'){
    if(b.kind==='sequence'){
      board.step=Math.floor(elapsed/b.interval)
      board.targets=targets.slice(board.step,board.step+1)
    } else board.targets=targets
  }
  if(waves&&phase==='play'){
    const wave=Math.min(b.count-1,Math.floor((elapsed+.49)*b.count/b.time))
    board.impact=Math.round((wave+1)*b.time/b.count)
    board.danger=elapsed>=board.impact-b.warning?waves[wave]:[]
  }
  return board
}
export function botMove(b,m,elapsed){
  switch(b.kind){
    case 'fault':{
      const danger=visible(b,'play',elapsed).danger
      return danger.includes(m.pos)?neighbors(b.width,m.pos).find(k=>!danger.includes(k)):undefined
    }
    case 'runner':return path(b.width,m.pos,b.items.find(k=>!m.hits.includes(k))??b.goal,b.spikes)[0]
    case 'circuit':return b.answer.findIndex((v,k)=>v&&v!==m.tiles[k])
    case 'sequence':return b.targets[m.progress]
    case 'echo':return b.codes.findIndex((v,n)=>!m.hits.includes(n)&&(m.first==null?
      b.codes.indexOf(v)!==b.codes.lastIndexOf(v):n!==m.first&&v===b.codes[m.first]))
    case 'lock':return Math.abs(needle(b,elapsed)-b.centers[m.progress])<b.band*.45?0:undefined
    default:return b.targets.find(k=>!m.hits.includes(k))
  }
}
