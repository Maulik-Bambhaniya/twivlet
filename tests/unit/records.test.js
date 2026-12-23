import {test} from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {accountTables} from '../../src/server/accounts.js'
import {statistics,monday,repeats} from '../../src/server/records.js'
import {Match,rating} from '../../src/server/game.js'
import {rank} from '../../src/shared/rank.js'
import {opsSchema} from '../../src/server/operations.js'

const day=86400000
const now=Date.UTC(2026,11,22,9)
function setup(){
  const db=new DatabaseSync(':memory:')
  db.exec(`CREATE TABLE guests(id TEXT PRIMARY KEY,name TEXT,rp INTEGER,skill INTEGER,used INTEGER);
    CREATE TABLE results(id TEXT PRIMARY KEY,summary TEXT);
    CREATE TABLE latest(guest TEXT PRIMARY KEY,match TEXT,seat INTEGER)`)
  accountTables(db)
  const stats=statistics(db)
  function add(name,member=true){
    const id='secret-'+name
    db.prepare('INSERT INTO guests VALUES (?,?,100,100,0)').run(id,name)
    if(member)db.prepare('INSERT INTO accounts(subject,player) VALUES (?,?)').run('auth-'+name,id)
    return id
  }
  const player=id=>db.prepare('SELECT g.*,a.player IS NOT NULL registered FROM guests g LEFT JOIN accounts a ON a.player=g.id WHERE g.id=?').get(id)
  function play(a,b,winner=0,at=now,options={},reason='complete'){
    const match=new Match([player(a),player(b)],3,at,'flash',options)
    match.started=3
    match.history=[{game:'Flash Memory',label:'Easy',scores:winner===0?[150,45]:[45,150],max:175}]
    match.total=match.history[0].scores
    match.finish(winner,reason)
    stats.save(match,at)
    return match
  }
  return {db,stats,add,play}
}
test('a failed device write rolls back the whole match',()=>{
  const {db,stats,add}=setup()
  opsSchema(db)
  const players=['Ari','Pip'].map(name=>({id:add(name),name,rp:100,skill:100,used:0}))
  const match=new Match(players,3,now,'flash')
  match.devices=['desktop','mobile']
  match.finish(0,'complete')
  db.exec("CREATE TRIGGER fail BEFORE INSERT ON devices WHEN new.seat=1 BEGIN SELECT RAISE(ABORT,'device error'); END")
  assert.throws(()=>stats.save(match,now),/device error/)
  for(const table of ['devices','puzzles','results','entries','latest'])
    assert.equal(db.prepare('SELECT count(*) n FROM '+table).get().n,0)
  db.exec('DROP TRIGGER fail')
  stats.save(match,now)
  assert.equal(db.prepare('SELECT count(*) n FROM devices').get().n,2)
  db.close()
})
test('only new eligible matches contribute to records, idempotently',()=>{
  const {db,stats,play,add}=setup()
  const a=add('Ari',false),b=add('Pip',false)
  const match=play(a,b)
  stats.save(match,now)
  play(a,b,1,now,{private:true})
  play(a,b,1,now,{rematches:2})
  play(a,b,1,now,{},'void')
  const view=stats.profile(a)
  assert.equal(view.stats.matches,1)
  assert.equal(view.stats.wins,1)
  assert.equal(view.skills.Memory,86)
  assert.equal(view.skills.Navigation,null)
  assert.equal(view.history.length,4)
  assert.equal(view.rp,view.stats.curve.at(-1))
  assert.equal(db.prepare('SELECT count(*) n FROM entries').get().n,8)
  assert.equal(stats.profile(b,'Ari'),null)
  for(let i=0;i<7;i++)play(a,b)
  assert.equal(stats.profile(a).history.length,5)
  assert.equal(stats.profile(a).stats.matches,5)
  assert.equal(stats.leaders(a,'rp','',1).total,0)
})
test('ten completed registered matches unlock standings, expiry and restoration',()=>{
  const {stats,play,add,db}=setup()
  const a=add('Alpha'),b=add('Beta')
  for(let i=0;i<9;i++)play(a,b,0,now-day)
  play(a,b,0,now-day,{},'surrender')
  assert.equal(stats.leaders(a,'rp','',1,now).total,0)
  play(a,b,-1)
  const global=stats.leaders(a,'rp','',1,now)
  assert.equal(global.mine.position,1)
  assert.equal(global.total,2)
  assert.equal(global.mine.value,stats.profile(a).rp)
  assert.equal(stats.leaders(a,'streak','',1,now).mine.value,10)
  assert.equal(stats.leaders(a,'rp','',1,now+31*day).total,0)
  play(a,b,1,now+32*day)
  assert.equal(stats.leaders(a,'rp','',1,now+32*day).total,2)
  db.prepare('UPDATE player_info SET suspended=1 WHERE player=?').run(a)
  assert.equal(stats.leaders(a,'rp','',1,now+33*day).total,1)
  assert.equal(stats.profile(b,'Alpha'),null)
})
test('Monday reset, streak draws, opt-in profile privacy and anonymous history',()=>{
  const {stats,play,add}=setup()
  const a=add('North'),b=add('South')
  for(let i=0;i<10;i++)play(a,b,0,monday(now)-100)
  assert.equal(stats.leaders(a,'weekly','',1,monday(now)).mine.value,0)
  play(a,b,-1)
  const loss=play(a,b,1)
  assert.equal(stats.leaders(a,'weekly','',1,now).mine.value,loss.view(0).change)
  play(a,b,1,now,{private:true})
  const before=stats.profile(b,'north')
  assert.equal(before.stats,undefined)
  assert.equal(before.skills,undefined)
  assert.equal(before.history,undefined)
  assert.ok(stats.privacy(a,'011'))
  const after=stats.profile(b,'NORTH')
  assert.equal(after.stats,undefined)
  assert.ok(after.skills)
  assert.equal(after.history.length,12)
  assert.ok(!/South|secret-|auth-|Private/.test(JSON.stringify(after)))
  assert.equal(stats.profile(a).stats.streak,0)
  assert.equal(stats.profile(a).stats.best,10)
})
test('50 per page, global positions preserved by filtering, movement since midnight',()=>{
  const {stats,play,add}=setup()
  const base=add('Base')
  for(let i=0;i<52;i++){
    const id=add('Player'+String(i).padStart(2,'0'))
    for(let j=0;j<10;j++)play(id,base,-1,now-day)
  }
  const target='secret-Player51'
  assert.equal(stats.leaders(base,'rp','',2,now).rows.length,3)
  assert.equal(stats.leaders(base,'rp','PLAYER51',1,now).rows[0].position,53)
  play(target,base)
  const view=stats.leaders(target,'rp','',1,now)
  assert.equal(view.mine.movement,52)
  assert.ok(!JSON.stringify(view).includes('secret-'))
  assert.equal(stats.profile(base).history.length,30)
})
test('rating caps, rank thresholds and full score breakdown',()=>{
  assert.equal(rank(99).name,'Seed')
  assert.equal(rank(100).name,'Spark')
  assert.equal(rank(2000,101).name,'Zenith')
  assert.equal(rank(2000,100).name,'Crown')
  assert.equal(rating(10,0,2500,1),50)
  assert.equal(rating(10,0,2500,.999),49)
  const m=new Match([{},{}],3,0,'flash',{level:1})
  for(let i=0;i<3;i++)m.advance(m.end)
  for(const n of m.board.targets)m.pick(0,1,n,m.end-6000)
  m.advance(m.end)
  const d=m.history[0].details[0]
  assert.equal(d.ms,6000)
  assert.equal(d.base+d.speed+d.accuracy,225)
  assert.equal(m.history[0].scores[0],225)
})
test('requeue cannot reset consecutive rematch limits, a new opponent does',()=>{
  const {db,add,play}=setup()
  const a=add('A'),b=add('B'),c=add('C')
  play(a,b)
  assert.equal(repeats(db,b,a,now),1)
  play(a,b,1,now,{private:true})
  play(b,a)
  play(a,b,1,now,{},'void')
  assert.equal(repeats(db,a,b,now),2)
  assert.equal(repeats(db,a,b,now+day+1),0)
  play(b,c)
  assert.equal(repeats(db,a,b,now),0)
})
