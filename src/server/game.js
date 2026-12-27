import { randomInt, randomUUID } from 'node:crypto'
import { create, start, action, finishRound, tickWave, visible, shuffle, games } from '../shared/arcade.js'

export const challenge=level=>create('flash',level)

export function points(board,hits,misses,remaining) {
  const m={progress:hits,misses:Array(misses),score:null}
  finishRound(board,m,remaining,hits===board.count)
  return m.score
}

export function rating(length, winner, loser, performance) {
  const base = {3:10,5:15,7:20,10:25}[length]
  const expectation = 1/(1+10**((loser-winner)/400))
  const tier = [.7,.8,.9,.95,.98,.99,1].filter(x=>performance>=x).length
  const ceiling = [25,30,35,40,45,47,49,50][tier]
  return Math.min(Math.round(ceiling*base/25),
    Math.round(base*2*(1-expectation)*(.8+.5*performance**4)))
}

export class Match {
  constructor(players,length,now,only,options={}) {
    this.pool=only?[only]:options.kinds??Object.keys(games)
    this.level=options.level??-1
    this.private=!!options.private
    this.version=options.version??1
    this.rpPercent=options.rpPercent??100
    this.timePercent=options.timePercent??100
    this.rematches=options.rematches??0
    this.sharedNetwork=!this.private&&!!options.sharedNetwork
    this.rated=!this.private&&!this.sharedNetwork&&this.rematches<2
    this.idle=[0,0]
    this.paused=null
    this.deck=[]
    this.id = randomUUID()
    this.players = players
    this.length = length
    this.history = []
    this.puzzles=[]
    this.total = [0,0]
    this.phase = 'intro'
    this.end = now+4500
    this.round = 0
    this.away = [null,null]
  }
  next(now) {
    this.runnerUpdates=null
    this.round++
    const roll = randomInt(100)
    if(!this.deck.length){
      this.deck=shuffle(this.pool)
      if(this.deck.length>1&&this.deck.at(-1)===this.board?.kind)this.deck.unshift(this.deck.pop())
    }
    this.board=create(this.deck.pop(),this.round>this.length?1:this.level>=0?this.level:[25,60,85,100].findIndex(n=>roll<n))
    if(!['fault','lock'].includes(this.board.kind))this.board.time=Math.round(this.board.time*this.timePercent/100)
    this.puzzles.push(this.board)
    this.moves=this.players.map(()=>start(this.board))
    this.frame=''
    this.phase = 'prepare'
    this.end = now+3000
  }
  pick(i,round,cell,now) {
    if(this.paused!==null||this.phase!=='play'||round!==this.round||now>=this.end||
       !Number.isInteger(cell)||cell<0||cell>=this.board.width**2) return false
    const elapsed=this.board.time+now-this.end
    const m=this.moves[i]
    if(!action(this.board,m,cell,elapsed)) return false
    if(this.moves.every(x=>x.score!==null)) this.closeRound(now)
    return true
  }
  closeRound(now) {
    const scores = this.moves.map((m,i)=>{
      this.idle[i]=m.last===undefined&&this.board.kind!=='fault'?this.idle[i]+1:0
      finishRound(this.board,m,0)
      this.total[i]+=m.score
      return m.score
    })
    const details=this.moves.map(({ms,success,award})=>({ms,success,...award}))
    this.history.push({game:games[this.board.kind][0],label:this.board.label,max:Math.round(this.board.base*1.75),scores,details})
    this.phase='recap'
    this.end=now+1500
  }
  disconnect(i,now){
    if(this.result)return
    this.away[i]=now
    if(this.private)this.paused??=now
  }
  reconnect(i,now){
    this.away[i]=null
    if(this.paused!==null&&this.away.every(t=>t===null)){
      this.end+=now-this.paused
      this.paused=null
      this.now=now
    }
  }
  advance(now) {
    if(this.result) return false
    if(this.paused!==null){
      if(now-this.paused<60000)return false
      const winner=this.away.indexOf(null)
      return this.finish(winner,winner<0||!this.started?'void':'forfeit')
    }
    const expired = this.away.findIndex(t=>t!==null && now>=t+15000)
    if(expired>=0) {
      if(this.away.every(t=>t!==null)) {
        if(this.away.every(t=>now>=t+15000)) return this.finish(-1,'void')
      } else return this.finish(1-expired,this.started?'forfeit':'void')
    }
    this.now=now
    if(this.phase==='play'&&this.board.kind==='runner'){
      const elapsed=this.board.time+now-this.end
      this.runnerUpdates=this.moves.map(m=>tickWave(this.board,m,elapsed))
      if(this.moves.every(m=>m.score!==null)){this.closeRound(now);return true}
      if(now<this.end)return this.runnerUpdates.some(Boolean)
    }
    if(this.phase==='play'&&this.board.kind==='fault'){
      const elapsed=this.board.time+now-this.end
      for(const m of this.moves) tickWave(this.board,m,elapsed)
      if(this.moves.every(m=>m.score!==null)) {this.closeRound(now);return true}
      const {impact,danger}=visible(this.board,'play',elapsed)
      const frame=impact+':'+danger.length
      if(frame!==this.frame){this.frame=frame;return true}
    }
    if(now<this.end){
      if(this.phase==='reveal'&&this.board.interval){
        const step=Math.floor((this.board.preview+now-this.end)/this.board.interval)
        if(step!==this.frame){this.frame=step;return true}
      }
      return false
    }
    switch(this.phase) {
      case 'recap':
        if(!this.private&&this.idle.some(n=>n>=2)){
          const winner=this.idle.findIndex(n=>n<2)
          return this.finish(winner,winner<0?'void':'inactive')
        }
        if(this.decided())
          return this.finish(this.total[0]===this.total[1]?-1:Number(this.total[1]>this.total[0]),'complete')
        this.next(now)
        break
      case 'intro': this.next(now); break
      case 'prepare':
        if(this.board.preview){this.phase='reveal';this.end=now+this.board.preview;this.frame=0;break}
        // Games without a reveal start immediately.
        // fall through
      case 'reveal': this.started=this.round; this.phase='play'; this.end=now+this.board.time; break
      case 'play': this.closeRound(now); break
    }
    return true
  }
  decided() {
    return this.phase==='recap' && this.round>=this.length &&
      (this.total[0]!==this.total[1]||this.round>=this.length+3)
  }
  entitlement(winner) {
    const max=this.history.reduce((sum,r)=>sum+r.max,0)
    return Math.round(this.rpPercent/100*rating(this.length,this.players[winner].skill,this.players[1-winner].skill,
      max?this.total[winner]/max:0))
  }
  exitCost(i) {
    const p=this.players[i]
    return !this.rated||!this.started||(!p.registered&&p.used>=15) ? 0 : Math.min(p.rp,this.entitlement(1-i))
  }
  surrender(i,cost) {
    if(this.result||this.decided()||cost!==this.exitCost(i)) return false
    return this.finish(1-i,this.started?'surrender':'void',i)
  }
  finish(winner,reason,exited) {
    if(this.result) return false
    if(reason==='void') winner=-1
    this.phase='done'
    const delta=[0,0]
    const used=!this.rated||reason==='void'?0:Math.min(this.started||0,this.length)
    if(winner>=0 && used) {
      const gain=this.entitlement(winner)
      const fraction=reason==='complete'?1:Math.max(1,Math.ceil(4*this.history.length/this.length))/4
      delta[winner]=Math.round(gain*fraction)
      delta[1-winner]=-gain
    }
    const updates=this.players.map((p,i)=>({
      ...p, skill:Math.max(0,p.skill+delta[i]), used:p.used+used,
      rp:!p.registered&&p.used>=15?p.rp:Math.max(0,p.rp+delta[i])
    }))
    this.result={winner,reason,updates,exited}
    return true
  }
  view(i) {
    const {phase,end,round,length,total,history,id}=this
    const state={phase,end,round,length,total,history,id,i,version:this.version,names:this.players.map(p=>p.name),
      private:this.private,rated:this.rated,rematches:this.rematches}
    if(this.sharedNetwork)state.sharedNetwork=true
    if(this.result) {
      const {winner,reason,updates,exited}=this.result
      return {...state,winner,reason,exited,change:updates[i].rp-this.players[i].rp,
        eligible:this.rated&&reason!=='void'&&!!(this.players[i].registered||this.players[i].used<15),
        frozen:!updates[i].registered&&updates[i].used>=15,
        trialEnded:!updates[i].registered&&this.players[i].used<15&&updates[i].used>=15}
    }
    if(!this.decided()) state.exit={cost:this.exitCost(i),started:!!this.started}
    if(this.paused!==null)return {...state,phase:'paused',end:this.paused+60000}
    if(!this.private&&this.idle[i]===1)state.warning=true
    if(this.board) {
      const duration=phase==='reveal'?this.board.preview:this.board.time
      state.board=visible(this.board,phase,Math.max(0,duration+this.now-end))
      state.me=phase==='prepare'?{score:null}:this.moves[i]
      if(phase==='play' && state.me.score!==null) {
        const {hits,misses,last}=this.moves[1-i]
        state.rival={hits:[...hits],misses:[...misses],last}
        if(this.board.kind==='runner'){
          const {from,at,hops,trail,damage,travelling}=this.moves[1-i]
          Object.assign(state.rival,{from,at,hops,trail,damage,travelling})
        }
        if(this.board.kind!=='flash'){
          // Only visible action results. Solutions and future waves stay server-side.
          const {pos,powered,progress,turns,wave,first,tiles,wrong,good,at,missedWaves}=this.moves[1-i]
          Object.assign(state.rival,{pos,powered,progress,turns,wave,first,tiles,wrong,good,at,missedWaves})
        }
      }
    }
    return state
  }
}
