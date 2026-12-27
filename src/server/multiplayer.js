import {Parties,pair,presets} from './rooms.js'
import {Match} from './game.js'
import {repeats} from './records.js'
import {randomUUID} from 'node:crypto'

export function multiplayer(db,guest,lastResult,save,ops){
  const streams=new Map(),queue=new Map(),rooms=new Map(),finished=new Map(),parties=new Parties()
  const latency=new Map(),pings=new Map(),reactions=new Map(),lastOpp=new Map()
  const busy=id=>rooms.has(id)||queue.has(id)||parties.seats.has(id)
  const counts=()=>({matches:rooms.size/2,online:streams.size,waiting:queue.size,rooms:parties.codes.size})
  const suspension=db.prepare('SELECT suspended FROM player_info WHERE player=?')
  const suspended=id=>!!suspension.get(id)?.suspended
  const full=()=>rooms.size/2>=ops.rules().capacity
  function notices(id){
    const rules=ops.rules()
    return {announcement:rules.announcement,online:rules.online,privateRooms:rules.privateRooms,
      reactions:rules.reactions,full:full(),suspended:suspended(id),
      warning:db.prepare('SELECT body FROM warnings WHERE player=?').get(id)?.body}
  }
  function notify(player){
    for(const id of streams.keys()){
      if(!ops.rules().online||suspended(id))queue.delete(id)
      if(!rooms.has(id)&&(!player||player===id))send(id)
    }
  }
  const blocks=db.prepare('SELECT 1 FROM blocks WHERE (player=? AND other=?) OR (player=? AND other=?)')
  const blocked=(a,b)=>!!blocks.get(a,b,b,a)
  const recent=(a,b)=>lastOpp.get(a)===b&&lastOpp.get(b)===a
  const forget=id=>{
    const room=finished.get(id)
    finished.delete(id)
    db.prepare('DELETE FROM latest WHERE guest=?').run(id)
    if(room)for(const p of room.players)if(finished.get(p.id)===room)send(p.id)
  }
  function event(id,type,value){
    for(const res of streams.get(id)??[])res.deliver(type,value)
  }
  // Between phase changes only the player's moves and spectator view change.
  // Use view() so spectators never get hidden answers or the rival's private state.
  function move(room,i){
    const id=room.players[i].id
    let delta
    for(const stream of streams.get(id)??[]){
      if(!stream.compact)return send(id)
      if(!delta){
        const {me,rival,board}=room.view(i)
        delta={id:room.id,round:room.round,me,rival}
        if(board.kind==='fault')delta.board=board
      }
    }
    if(delta)event(id,'move',delta)
  }
  // A landing or hit only affects the runner and anyone watching their board.
  function runnerMoves(room,actor){
    for(const i of [0,1]){
      const watching=room.moves[i].score!==null
      if(i===actor||room.runnerUpdates[i]||watching&&(actor===1-i||room.runnerUpdates[1-i]))move(room,i)
    }
  }
  function send(id){
    if(!streams.has(id))return
    const {name,rp,avatar,muted,registered,prompted}=guest(id)
    const match=rooms.get(id)
    const previous=finished.get(id)
    const party=parties.seats.get(id)
    const result=match?null:lastResult(id)
    let state
    if(match)state=match.view(match.players.findIndex(p=>p.id===id))
    else if(result){
      state={...result,party:!!party}
      if(previous&&!result.private){
        const other=previous.players[1-result.i].id
        if(finished.get(other)===previous&&!blocked(id,other)){
          state.rematch=previous.votes.has(id)?'waiting':previous.votes.has(other)?'requested':'offer'
        }
      }
    }else if(party) state=parties.view(id,guest)
    else if(queue.has(id)) state={phase:'queue',since:queue.get(id).since,n:queue.get(id).n}
    else state={phase:'home'}
    const service=match?{reactions:match.reactions}:notices(id)
    event(id,'message',{...state,service,name,rp,registered:!!registered,avatar,muted:!!muted,prompted:!!prompted,now:Date.now()})
  }
  function refresh(p){if(p)for(const id of p.ids)send(id)}
  function publish(room){
    if(room.result){
      save(room)
      const party=parties.seats.get(room.players[0].id)
      if(party){
        if(room.result.winner>=0)party.wins[room.result.winner]++
        party.ready=false
        party.updated=Date.now()
      }
      room.votes=new Set()
      room.ended=Date.now()
      for(const [i,{id}] of room.players.entries()){
        rooms.delete(id)
        finished.set(id,room)
        if(!party){
          lastOpp.set(id,room.players[1-i].id)
          if(room.result.winner===1-i&&['forfeit','inactive'].includes(room.result.reason))
            db.prepare('INSERT INTO quits VALUES (?,?)').run(id,Date.now())
        }
      }
    }
    for(const p of room.players)send(p.id)
  }
  function start(ids,n,options={}){
    const {version,timePercent,rpPercent,kinds,reactions}=ops.rules()
    options={version,timePercent,rpPercent,kinds,...options}
    if(!options.private){
      options.rematches=Math.max(options.rematches??0,repeats(db,...ids))
      // Check every active connection again at match start, including rematches.
      const sources=ids.map(id=>new Set([...(streams.get(id)??[])].map(s=>s.network)))
      options.sharedNetwork=[...sources[0]].some(key=>sources[1].has(key))
    }
    const room=new Match(ids.map(guest),n,Date.now(),process.env.TWIVLET_TEST_FLASH==='1'?'flash':undefined,options)
    room.reactions=reactions
    room.devices=ids.map(id=>streams.get(id)?.values().next().value?.deviceType??'Unknown')
    for(const id of ids){
      queue.delete(id)
      finished.delete(id)
      db.prepare('DELETE FROM latest WHERE guest=?').run(id)
      rooms.set(id,room)
    }
    publish(room)
  }
  function search(){
    let found
    while(ops.rules().online&&!full()&&(found=pair(queue,Date.now(),blocked,recent,ops.rules().initialBand))){
      const [a,b,n]=found
      start([a,b],n)
    }
  }
  function cooldown(id){
    const now=Date.now()
    const {n,last}=db.prepare('SELECT count(*) n,max(created) last FROM quits WHERE player=? AND created>?').get(id,now-86400000)
    return Math.max(0,Math.ceil((last+[0,0,2,5,15,30,60][Math.min(6,n)]*60000-now)/1000))
  }
  function leave(id){
    const p=parties.remove(id)
    forget(id)
    send(id)
    refresh(p)
  }
  function connect(id,res,token,deviceType){
    res.deviceType=deviceType
    res.session=token
    if(!streams.has(id))streams.set(id,new Set())
    streams.get(id).add(res)
    const party=parties.seats.get(id)
    party?.absent.delete(id)
    const room=rooms.get(id)
    if(room){
      const now=Date.now()
      const changed=room.advance(now)
      const wasPaused=room.paused!==null
      room.reconnect(room.players.findIndex(p=>p.id===id),now)
      if(changed||wasPaused)publish(room)
      else send(id)
    }else if(party)refresh(party)
    else send(id)
    const nonce=randomUUID()
    pings.set(id,{nonce,at:Date.now()})
    event(id,'ping',nonce)
    res.on('close',()=>{
      const set=streams.get(id)
      if(!set||!set.delete(res)||set.size)return
      streams.delete(id)
      pings.delete(id)
      latency.delete(id)
      queue.delete(id)
      const party=parties.seats.get(id)
      const current=rooms.get(id)
      const now=Date.now()
      if(party){party.absent.set(id,now);party.ready=false}
      if(current){
        current.disconnect(current.players.findIndex(p=>p.id===id),now)
        if(current.private)publish(current)
      }else refresh(party)
    })
  }
  function handle(id,action,arg,r,c){
    const now=Date.now(),room=rooms.get(id),party=parties.seats.get(id),previous=finished.get(id)
    if(action==='pong'){
      const ping=pings.get(id)
      if(ping?.nonce===arg){latency.set(id,Math.min(1000,now-ping.at));pings.delete(id)}
      return
    }
    if(action==='mute'){
      db.prepare('UPDATE preferences SET muted=1-muted WHERE player=?').run(id)
      send(id);return
    }
    if(action==='dismiss'){
      db.prepare('UPDATE preferences SET prompted=1 WHERE player=?').run(id)
      send(id);return
    }
    if(action==='react'){
      const match=room??previous
      if(!match?.reactions||suspended(id))return
      if(!match||match.id!==arg||!['intro','prepare','recap','done'].includes(match.phase)||
        !Number.isInteger(+r)||!presets[+r]||guest(id).muted)return
      if(now-(reactions.get(id)??0)<5000)return 'Wait five seconds between reactions.'
      const other=match.players.find(p=>p.id!==id).id
      if(blocked(id,other))return
      reactions.set(id,now)
      if(!guest(other).muted&&(rooms.get(other)??finished.get(other))===match)
        event(other,'reaction',{match:arg,text:presets[+r]})
      event(id,'reaction',{match:arg,text:'You · '+presets[+r]})
      return
    }
    if(room){
      if(room.id!==arg)return
      const changed=room.advance(now)
      const i=room.players.findIndex(p=>p.id===id)
      if(action==='exit'){
        if((room.started?'rated':'early')===r&&room.surrender(i,Number(c)))publish(room)
        else if(changed)publish(room)
        else send(id)
      }else if(action==='pick'){
        const accepted=room.pick(i,+r,+c,now)
        if(changed&&room.phase==='play'&&room.runnerUpdates?.some(Boolean))runnerMoves(room,accepted?i:null)
        else if(changed||accepted&&room.phase!=='play')publish(room)
        else if(accepted){
          move(room,i)
          if(room.moves[1-i].score!==null)move(room,1-i)
        }
      }else if(changed)publish(room)
      return
    }
    if(action==='home'){
      queue.delete(id)
      forget(id)
      send(id)
      return
    }
    if(['join','rematch','create','enter','start','ready'].includes(action)){
      const network=action==='join'||action==='rematch'
      if((network&&!ops.rules().online)||(!network&&!ops.rules().privateRooms))
        return 'This mode is paused. Practice and local bots are available.'
      if(full())return 'The server is full. Practice or try a local bot.'
      if(suspended(id)||party?.ids.some(suspended))return 'Multiplayer access is suspended.'
    }
    if(['report','block'].includes(action)&&previous?.id===arg){
      const other=previous.players.find(p=>p.id!==id).id
      if(action==='report')db.prepare('INSERT OR IGNORE INTO reports VALUES (?,?,?,?)').run(id,other,arg,now)
      else{
        db.prepare('INSERT OR IGNORE INTO blocks VALUES (?,?)').run(id,other)
        if(party)leave(id)
        else {send(id);send(other)}
      }
      event(id,'notice',action==='report'?'Report saved locally.':'Player blocked.')
      return
    }
    if(action==='name'&&!busy(id)){
      if(!/^[A-Za-z0-9_]{3,16}$/.test(arg??'')||!arg||/^(admin|mod(erator)?|twivlet|support|guest|system|bot)/i.test(arg)||
        !Number.isInteger(+r)||+r<0||+r>=32)return 'Choose another name with 3–16 letters, numbers or underscores.'
      const user=guest(id)
      if(user.registered&&user.name!==arg){
        if(now-user.renamed<30*86400000)return 'Registered names can change every 30 days.'
        if(db.prepare('SELECT 1 FROM guests WHERE name=? COLLATE NOCASE AND id<>?').get(arg,id))return 'That name is taken.'
        db.prepare('UPDATE accounts SET renamed=? WHERE player=?').run(now,id)
      }
      db.prepare('UPDATE guests SET name=? WHERE id=?').run(user.registered?arg:'Guest '+arg,id)
      db.prepare('UPDATE preferences SET avatar=? WHERE player=?').run(+r,id)
      send(id);return
    }
    if(action==='rematch'&&!party&&previous?.id===arg){
      const ids=previous.players.map(p=>p.id)
      if(ids.some(k=>finished.get(k)!==previous||!streams.has(k)||busy(k)||cooldown(k)||suspended(k))||blocked(...ids))return 'Rematch unavailable.'
      if(previous.votes.has(id)) previous.votes.delete(id)
      else previous.votes.add(id)
      if(previous.votes.size===2)start(ids,previous.length,{rematches:previous.rematches+1})
      else ids.forEach(send)
      return
    }
    if(action==='join'&&!party){
      const n=Number(arg)
      if(![0,3,5,7,10].includes(n))return 'Invalid round count.'
      const wait=cooldown(id)
      if(wait)return 'Repeated disconnects. Try again in '+wait+' seconds.'
      forget(id)
      const network=streams.get(id)?.values().next().value?.network
      queue.set(id,{n,since:queue.get(id)?.since??now,skill:guest(id).skill,latency:latency.get(id)??0,network})
      search()
      if(queue.has(id))send(id)
      return
    }
    if(queue.has(id))return
    if(action==='create'&&!party){
      forget(id);parties.create(id);send(id);return
    }
    if(action==='enter'&&!party){
      const p=parties.codes.get(arg?.toUpperCase())
      if(!p||blocked(id,p.ids[0])||!parties.join(id,arg))return 'Room unavailable. Check the code or ask the host.'
      forget(id);refresh(p);return
    }
    if(!party)return
    const host=party.ids[0]===id
    if(action==='leave'){leave(id);return}
    if(action==='remove'&&host&&party.ids.length===2){
      parties.rotate(party)
      leave(party.ids[1]);return
    }
    if(action==='regenerate'&&host)parties.rotate(party)
    else if(action==='settings'&&host){
      if(!parties.change(id,+arg,+r,c))return 'Pick at least one game.'
    }else if(action==='ready'&&!host&&!party.absent.size){
      forget(id)
      party.ready=!party.ready
    }else if(action==='start'&&host&&party.ready&&party.ids.length===2&&!party.absent.size){
      start(party.ids,party.rounds,{...party,private:true});return
    }else return 'Room settings changed. Check both players are ready.'
    party.updated=now
    refresh(party)
  }
  setInterval(()=>{
    const now=Date.now()
    for(const room of new Set(rooms.values()))if(room.advance(now)){
      if(room.phase==='play'&&room.runnerUpdates?.some(Boolean))runnerMoves(room)
      else publish(room)
    }
  },25)
  setInterval(()=>{
    if(queue.size>1)search()
    const now=Date.now()
    for(const p of parties.codes.values()){
      if(p.ids.some(id=>rooms.has(id)))continue
      if(now-p.updated>=900000){for(const id of [...p.ids])leave(id);continue}
      for(const [id,at] of p.absent)if(now-at>=60000)leave(id)
    }
    for(const [id,room] of finished)if(now-room.ended>900000)finished.delete(id)
  },500)
  setInterval(()=>{
    for(const id of streams.keys())event(id,'online',streams.size)
  },5000)
  function invalidate(id,token,keep){
    for(const res of streams.get(id)??[])if(res.session!==keep&&(!token||res.session===token)){res.deliver('reset',1);res.end()}
  }
  return {handle,connect,streams,busy,parties,invalidate,counts,notify}
}
