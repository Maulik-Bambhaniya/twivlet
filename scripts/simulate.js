import {rating,Match} from '../src/server/game.js'
import {rank} from '../src/shared/rank.js'
import assert from 'node:assert/strict'

// Fixed seed makes tuning changes comparable. This is a scenario, not real player data.
let seed=314159
function unit(){
  seed=(Math.imul(seed,1664525)+1013904223)>>>0
  return seed/4294967296
}
const players=Array.from({length:1000},()=>({rp:100,ability:unit()*600}))
for(let season=1;season<=500;season++){
  for(let i=players.length-1;i>0;i--){
    const j=Math.floor(unit()*(i+1))
    ;[players[i],players[j]]=[players[j],players[i]]
  }
  for(let i=0;i<players.length;i+=2){
    const a=players[i],b=players[i+1]
    const [w,l]=unit()<1/(1+10**((b.ability-a.ability)/400))?[a,b]:[b,a]
    const length=[3,5,7,10][Math.floor(4*unit())]
    const gain=rating(length,w.rp,l.rp,.45+.35*w.ability/600+.19*unit())
    assert.ok(gain>=0&&gain<=50)
    w.rp+=gain
    l.rp=Math.max(0,l.rp-gain)
  }
  if([10,100,500].includes(season)){
    const sorted=players.map(p=>p.rp).sort((a,b)=>a-b)
    const ranks={}
    for(const rp of sorted){
      const key=rank(rp).name
      ranks[key]=(ranks[key]??0)+1
    }
    console.log({matchesPerPlayer:season,median:sorted[500],max:sorted.at(-1),mean:sorted.reduce((a,b)=>a+b)/1000,ranks})
  }
}
for(const mode of ['mutual','requeue','frozen opponent','early surrender','uncapped comparison']){
  let pair=[0,1].map(i=>({registered:!(i&&mode==='frozen opponent'),rp:100,skill:100,used:15}))
  for(let i=0;i<50;i++){
    const m=new Match(pair,5,0,null,{rematches:mode==='uncapped comparison'?0:i})
    m.started=mode==='early surrender'?1:5
    if(mode==='early surrender')m.surrender(1,m.exitCost(1))
    else{
      m.total=[800,0]
      m.history=[{max:1000}]
      m.finish(0,'complete')
    }
    pair=m.result.updates
  }
  console.log(mode,pair.map(p=>p.rp))
}
