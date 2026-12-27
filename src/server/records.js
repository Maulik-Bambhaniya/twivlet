import {axes,rank} from '../shared/rank.js'

const day=86400000
export function monday(time){
  return Math.floor(time/day)*day-((new Date(time).getUTCDay()+6)%7)*day
}
// Count the shared tail of both players' online histories, including requeues.
export function repeats(db,a,b,now=Date.now()){
  const recent=db.prepare(`SELECT match FROM entries WHERE player=? AND played>=?
    AND mode IN ('Rated','Unrated') ORDER BY played DESC,rowid DESC LIMIT 2`)
  const left=recent.all(a,now-day),right=recent.all(b,now-day)
  let count=0
  while(count<left.length&&left[count].match===right[count]?.match)count++
  return count
}
export function schema(db){
  db.exec(`CREATE TABLE IF NOT EXISTS player_info(
      player TEXT PRIMARY KEY,joined INTEGER,registered INTEGER,suspended INTEGER DEFAULT 0,
      stats INTEGER DEFAULT 0,history INTEGER DEFAULT 0,skills INTEGER DEFAULT 0,
      device TEXT DEFAULT (lower(hex(randomblob(12)))));
    CREATE TRIGGER IF NOT EXISTS new_guest AFTER INSERT ON guests BEGIN
      INSERT OR IGNORE INTO player_info(player,joined) VALUES(new.id,unixepoch()*1000);
    END;
    CREATE TRIGGER IF NOT EXISTS new_member AFTER INSERT ON accounts BEGIN
      UPDATE player_info SET registered=unixepoch()*1000 WHERE player=new.player;
    END;
    INSERT OR IGNORE INTO player_info(player) SELECT id FROM guests;
    CREATE TABLE IF NOT EXISTS entries(
      player TEXT,match TEXT,seat INTEGER,played INTEGER,mode TEXT,registered INTEGER,
      outcome TEXT,completed INTEGER,delta INTEGER,rp INTEGER,streak INTEGER,
      PRIMARY KEY(player,match));
    CREATE TABLE IF NOT EXISTS network_reviews(match TEXT PRIMARY KEY,at INTEGER,player TEXT,reason TEXT);
    CREATE INDEX IF NOT EXISTS player_time ON entries(player,played);
    CREATE INDEX IF NOT EXISTS ranked_time ON entries(mode,played);`)
  // Legacy summaries lack stable player identifiers. Recover only explicit links.
  const old=db.prepare(`SELECT l.*,r.summary,g.rp FROM latest l JOIN results r ON l.match=r.id
    JOIN guests g ON g.id=l.guest LEFT JOIN entries e ON e.player=l.guest AND e.match=l.match
    WHERE e.match IS NULL`).all()
  for(const row of old){
    const s=JSON.parse(row.summary)[row.seat]
    record(db,row.guest,row.rp,false,s,null)
  }
}
export function record(db,id,rp,registered,s,played){
  const mode=s.reason==='void'?'Void':s.private?'Private':s.eligible===false||s.rated===false?'Unrated':played==null?'Legacy':'Rated'
  const outcome=s.reason==='void'?'Void':s.winner<0?'Draw':s.winner===s.i?'Win':'Loss'
  let streak=0
  if(mode==='Rated'&&outcome!=='Loss'){
    const last=db.prepare("SELECT streak FROM entries WHERE player=? AND mode='Rated' ORDER BY played DESC,rowid DESC LIMIT 1").get(id)
    streak=(last?.streak??0)+Number(outcome==='Win')
  }
  db.prepare('INSERT OR IGNORE INTO entries VALUES (?,?,?,?,?,?,?,?,?,?,?)')
    .run(id,s.id,s.i,played,mode,Number(registered),outcome,Number(s.reason==='complete'),s.change,rp,streak)
}
export function saveResult(db,room,now=Date.now()){
  db.exec('BEGIN')
  try{
    const views=room.players.map((_,i)=>room.view(i))
    const inserted=db.prepare('INSERT OR IGNORE INTO results VALUES (?,?)').run(room.id,JSON.stringify(views))
    if(inserted.changes)for(const [i,p] of room.result.updates.entries()){
      db.prepare('UPDATE guests SET rp=?,skill=?,used=? WHERE id=?').run(p.rp,p.skill,p.used,p.id)
      db.prepare('INSERT OR REPLACE INTO latest VALUES (?,?,?)').run(p.id,room.id,i)
      record(db,p.id,p.rp,!!p.registered,views[i],now)
    }
    if(inserted.changes&&room.sharedNetwork&&room.started&&['forfeit','surrender','inactive'].includes(room.result.reason)&&room.result.winner>=0){
      db.prepare('INSERT INTO network_reviews VALUES (?,?,?,?)').run(room.id,now,room.players[1-room.result.winner].id,room.result.reason)
    }
    if(inserted.changes&&room.devices){
      db.prepare('INSERT INTO puzzles VALUES (?,?)').run(room.id,JSON.stringify(room.puzzles))
      const device=db.prepare('INSERT INTO devices VALUES (?,?,?)')
      room.devices.forEach((kind,i)=>device.run(room.id,i,kind))
    }
    db.exec('COMMIT')
    return !!inserted.changes
  }catch(e){db.exec('ROLLBACK');throw e}
}

function boardRows(db,until){
  return db.prepare(`SELECT g.id,g.name,p.avatar,
    (SELECT x.rp FROM entries x WHERE x.player=g.id AND x.played<? AND x.mode IN ('Rated','Adjustment')
      ORDER BY x.played DESC,x.rowid DESC LIMIT 1) rp,
    SUM(CASE WHEN e.played>=? THEN e.delta ELSE 0 END) weekly,MAX(e.streak) streak,
    MAX(CASE WHEN e.completed THEN e.played END) active
    FROM accounts a JOIN guests g ON a.player=g.id JOIN player_info info ON info.player=g.id
    LEFT JOIN preferences p ON p.player=g.id JOIN entries e ON e.player=g.id
    WHERE e.mode IN ('Rated','Adjustment') AND e.registered=1 AND e.played<? AND info.suspended=0
    GROUP BY g.id HAVING SUM(e.completed)>=10`).all(until,monday(until-1),until)
}
function ordered(rows,key,time){
  return rows.filter(r=>key!=='rp'||r.active>=time-30*day)
    .sort((a,b)=>b[key]-a[key]||b.rp-a.rp||a.name.localeCompare(b.name))
}
function totals(rows){
  const lengths={},groups=new Map()
  let wins=0,draws=0
  for(const {outcome,view:s,seat} of rows){
    const bucket=lengths[s.length]??={matches:0,wins:0}
    bucket.matches++
    if(outcome==='Win'){wins++;bucket.wins++}
    if(outcome==='Draw')draws++
    for(const r of s.history){
      const game=r.game??'Flash Memory',key=game+'|'+r.label
      if(!groups.has(key))groups.set(key,{game,label:r.label,n:0,points:0,ratio:0})
      const item=groups.get(key)
      item.n++
      item.points+=r.scores[seat]
      item.ratio+=r.scores[seat]/r.max
    }
  }
  const games=[...groups.values()].map(g=>({game:g.game,label:g.label,n:g.n,percent:Math.round(100*g.ratio/g.n),average:Math.round(g.points/g.n)}))
  // Give each played difficulty equal weight within its game, then each game within an axis.
  const mean=values=>values.length?Math.round(values.reduce((x,y)=>x+y,0)/values.length):null
  const skills=Object.fromEntries(Object.entries(axes).map(([axis,list])=>[axis,
    mean(list.map(game=>mean(games.filter(g=>g.game===game).map(g=>g.percent))).filter(x=>x!==null))]))
  const start=rows[0]
  const curve=rows.map(r=>r.rp)
  if(start)curve.unshift(start.rp-start.delta)
  return {matches:rows.length,wins,draws,losses:rows.length-wins-draws,lengths,games,skills,curve,
    streak:rows.at(-1)?.streak??0,best:rows.reduce((n,r)=>Math.max(n,r.streak),0)}
}
function matchData(row,owner){
  if(row.mode==='Adjustment')return {mode:'Adjustment',outcome:'Rating correction',at:row.played,delta:row.delta,rp:row.rp}
  const {view:s,seat:i}=row
  return {id:owner?s.id:undefined,at:row.played,mode:row.mode,outcome:row.outcome,reason:s.reason,
    rival:owner?s.names[1-i]:undefined,mine:s.total[i],theirs:s.total[1-i],delta:row.delta,
    rounds:s.history.map(r=>({game:r.game??'Flash Memory',level:r.label,score:r.scores[i],other:r.scores[1-i],detail:r.details?.[i]}))}
}
export function statistics(db){
  schema(db)
  let cache
  function boards(now){
    if(cache&&now-cache.at<30000&&Math.floor(cache.at/day)===Math.floor(now/day))return cache
    const midnight=Math.floor(now/day)*day
    const current=boardRows(db,now+1),prior=boardRows(db,midnight)
    cache={at:now}
    for(const key of ['rp','weekly','streak']){
      const past=new Map(ordered(prior,key,midnight).map((r,i)=>[r.id,i+1]))
      cache[key]=ordered(current,key,now).map((r,i)=>({
        id:r.id,name:r.name,avatar:r.avatar??0,position:i+1,value:r[key],
        movement:past.has(r.id)&&!(key==='weekly'&&midnight===monday(now))?past.get(r.id)-i-1:null
      }))
    }
    return cache
  }
  function leaders(id,key,query,page,now=Date.now()){
    const board=boards(now)
    const list=board[['weekly','streak'].includes(key)?key:'rp']
    const strip=({id,...r})=>r
    const mine=list.find(r=>r.id===id)
    const filtered=list.filter(r=>r.name.toLowerCase().includes(query.toLowerCase()))
    const pages=Math.max(1,Math.ceil(filtered.length/50))
    const number=Math.min(pages,Math.max(1,Math.floor(Number(page))||1))
    return {mine:mine&&strip(mine),podium:list.slice(0,3).map(strip),pages,page:number,
      total:list.length,rows:filtered.slice((number-1)*50,number*50).map(strip)}
  }
  function profile(id,name,now=Date.now()){
    const person=db.prepare(`SELECT g.name,g.id,g.rp,p.avatar,i.*,a.player IS NOT NULL member
      FROM guests g JOIN player_info i ON i.player=g.id LEFT JOIN accounts a ON a.player=g.id
      LEFT JOIN preferences p ON p.player=g.id WHERE `+(name?
        'a.player IS NOT NULL AND i.suspended=0 AND g.name=? COLLATE NOCASE':'g.id=?')).get(name||id)
    if(!person)return null
    const owner=!name
    const rows=db.prepare(`SELECT e.*,r.summary FROM entries e LEFT JOIN results r ON e.match=r.id
      WHERE e.player=? ORDER BY e.played,e.rowid`).all(person.id).map(r=>({...r,view:r.summary&&JSON.parse(r.summary)[r.seat]}))
    const rated=rows.filter(r=>r.mode==='Rated')
    const stats=totals(rated)
    const changes=rows.filter(r=>['Rated','Adjustment'].includes(r.mode))
    if(changes.length)stats.curve=[changes[0].rp-changes[0].delta,...changes.map(r=>r.rp)]
    const position=person.member?boards(now).rp.find(r=>r.id===person.id)?.position:null
    const data={owner,name:person.name,member:!!person.member,avatar:person.avatar??0,
      rp:person.rp,position,joined:person.member?person.registered:person.joined,
      rank:rank(person.rp,position),peak:rows.reduce((n,r)=>Math.max(n,r.rp,r.rp-r.delta),person.rp)}
    if(owner){
      data.preferences={stats:!!person.stats,skills:!!person.skills,history:!!person.history}
      data.qualifying=rated.filter(r=>r.completed&&r.registered).length
    }
    if(owner||person.skills)data.skills=stats.skills
    delete stats.skills
    if(owner||person.stats)data.stats=stats
    if(owner||person.history)data.history=(owner?rows:rated.filter(r=>r.registered)).slice(person.member?-30:-5).reverse().map(r=>matchData(r,owner))
    return data
  }
  function privacy(id,flags){
    if(!/^[01]{3}$/.test(flags))return false
    return !!db.prepare('UPDATE player_info SET stats=?,skills=?,history=? WHERE player=? AND EXISTS (SELECT 1 FROM accounts WHERE player=?)')
      .run(...flags.split('').map(Number),id,id).changes
  }
  return {leaders,profile,privacy,clear:()=>{cache=null},save:(room,now)=>{if(saveResult(db,room,now))cache=null}}
}
