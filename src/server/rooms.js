import {randomInt} from 'node:crypto'
import {games} from '../shared/arcade.js'

export const presets=['Good luck!','Nice move!','Wow!','Close one!','Good game!','Again?']
const alphabet='ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const code=()=>Array.from({length:6},()=>alphabet[randomInt(alphabet.length)]).join('')
export class Parties {
  codes=new Map()
  seats=new Map()
  rotate(p){
    let next
    do next=code(); while(this.codes.has(next))
    this.codes.delete(p.code)
    p.code=next
    this.codes.set(next,p)
  }
  create(id){
    if(this.seats.has(id)) return
    const p={ids:[id],wins:[0,0],ready:false,rounds:3,level:-1,kinds:Object.keys(games),updated:Date.now(),absent:new Map()}
    this.rotate(p)
    this.seats.set(id,p)
    return p
  }
  join(id,key){
    const p=this.codes.get(key?.toUpperCase())
    if(!p||this.seats.has(id)||p.ids.length!==1||p.absent.size) return
    p.ids.push(id)
    p.updated=Date.now()
    this.seats.set(id,p)
    return p
  }
  remove(id){
    const p=this.seats.get(id)
    if(!p)return
    this.seats.delete(id)
    p.absent.delete(id)
    p.ids.splice(p.ids.indexOf(id),1)
    p.ready=false
    p.wins=[0,0]
    p.updated=Date.now()
    if(!p.ids.length)this.codes.delete(p.code)
    return p
  }
  change(id,rounds,level,list){
    const p=this.seats.get(id)
    const kinds=[...new Set(list?.split(',')??[])]
    if(!p||p.ids[0]!==id||![1,3,5,7,10].includes(rounds)||![-1,0,1,2,3].includes(level)||
       !kinds.length||kinds.some(k=>!Object.hasOwn(games,k))) return false
    Object.assign(p,{rounds,level,kinds,ready:false,updated:Date.now()})
    return true
  }
  view(id,guest){
    const p=this.seats.get(id)
    const {code,wins,ready,rounds,level,kinds}=p
    return {phase:'party',code,wins,ready,rounds,level,kinds,host:p.ids[0]===id,
      members:p.ids.map(k=>({name:guest(k).name,away:p.absent.has(k)}))}
  }
}

export function pair(queue,now,blocked,recent,initial=50){
  const band=t=>t<2000?initial:t<5000?100:t<10000?200:t<25000?350:Infinity
  for(const [id,a] of queue){
    let best,score=Infinity
    for(const [other,b] of queue){
      if(id===other||a.n&&b.n&&a.n!==b.n) continue
      const gap=Math.abs(a.skill-b.skill)
      const wait=now-Math.min(a.since,b.since)
      if(gap>band(wait)||blocked(id,other)) continue
      const shared=a.network&&a.network===b.network
      const cost=gap+(shared?500:0)+(recent(id,other)?150:0)+Math.abs(a.latency-b.latency)/4-(now-b.since)/1000
      if(cost<score){best=[id,other,a.n||b.n||5];score=cost}
    }
    if(best)return best
  }
}

