import {test} from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {accountTables,register,identity} from '../../src/server/accounts.js'
import {Match} from '../../src/server/game.js'
import {Parties,pair} from '../../src/server/rooms.js'

const players=()=>[14,15].map((used,i)=>({used,id:String(i),name:'Guest '+i,rp:100,skill:100}))
test('one transfer, multiple sign-ins, no mergers, revocation',()=>{
  const db=new DatabaseSync(':memory:')
  db.exec("CREATE TABLE guests(id TEXT PRIMARY KEY,name TEXT,rp INTEGER); INSERT INTO guests VALUES ('a','A',130),('b','B',201),('c','C',456)")
  accountTables(db)
  const a=register(db,'subject1','a')
  assert.equal(identity(db,'a'),undefined)
  assert.equal(identity(db,a),'a')
  register(db,'subject2','a',true)
  assert.equal(identity(db,register(db,'subject2','b')),'a')
  assert.equal(db.prepare('SELECT rp FROM guests WHERE id=?').get('a').rp,130)
  register(db,'subject3','c')
  assert.throws(()=>register(db,'subject3','a',true))
  db.prepare('DELETE FROM sessions WHERE token=?').run(a)
  assert.equal(identity(db,a),undefined)
  db.close()
})
test('private pool, fixed difficulty, disconnect freeze and no trial consumption',()=>{
  const p=players(),m=new Match(p,1,0,null,{private:true,kinds:['flash'],level:2})
  m.advance(m.end);m.advance(m.end);m.advance(m.end)
  const now=m.end-4000
  m.disconnect(1,now)
  assert.equal(m.view(0).phase,'paused')
  assert.equal(m.view(0).board,undefined)
  assert.equal(m.advance(now+55000),false)
  assert.equal(m.pick(0,1,0,now+100),false)
  m.reconnect(1,now+55000)
  assert.equal(m.end-(now+55000),4000)
  assert.equal(m.board.kind,'flash')
  assert.equal(m.board.level,2)
  m.surrender(1,0)
  assert.deepEqual(m.result.updates,p)
})
test('private grace ends at 60 seconds and awards the remaining player',()=>{
  const m=new Match(players(),1,0,null,{private:true})
  m.started=1;m.disconnect(0,5000)
  m.advance(65000)
  assert.equal(m.result.winner,1)
  assert.deepEqual(m.result.updates,players())
})
test('room restrictions and replacement code',()=>{
  const rooms=new Parties(),p=rooms.create('a'),old=p.code
  assert.equal(rooms.join('b',old.toLowerCase()),p)
  assert.equal(rooms.join('c',old),undefined)
  assert.equal(rooms.change('b',1,2,'echo'),false)
  p.ready=true
  assert.equal(rooms.change('a',10,-1,'echo,flash'),true)
  assert.equal(p.ready,false)
  rooms.rotate(p)
  rooms.remove('a')
  assert.equal(p.ids[0],'b')
  assert.equal(rooms.join('c',old),undefined)
  assert.equal(rooms.join('c',p.code),p)
})
test('queue respects lengths, blocks, skill bands and wait time',()=>{
  const queue=new Map([['a',{n:3,since:0,skill:100,latency:20}],['b',{n:5,since:0,skill:180,latency:30}]])
  const search=(t,blocked=false)=>pair(queue,t,()=>blocked,()=>false)
  assert.equal(search(20000),undefined)
  queue.get('a').n=0
  assert.equal(search(1900),undefined)
  assert.equal(search(2100,true),undefined)
  assert.deepEqual(search(2100),['a','b',5])
})
test('first rematch counts, second is unrated, registered players continue past round 15',()=>{
  for(const rematches of [1,2]){
    const p=players()
    p[1].registered=true
    const m=new Match(p,3,0,null,{rematches})
    m.started=3
    m.finish(0,'complete')
    assert.equal(m.view(0).trialEnded,rematches===1)
    assert.equal(m.view(1).frozen,false)
    assert.equal(m.view(1).change<0,rematches===1)
    if(rematches===2)assert.deepEqual(m.result.updates,p)
  }
})
test('inactivity warns once and forfeits the second inactive round',()=>{
  const m=new Match(players(),3,0,'flash')
  for(let j=0;j<2;j++){
    while(m.phase!=='play')m.advance(m.end)
    m.pick(0,m.round,0,m.end-1)
    m.advance(m.end)
    if(!j)assert.equal(m.view(1).warning,true)
    m.advance(m.end)
  }
  assert.equal(m.result.reason,'inactive')
  assert.equal(m.result.winner,0)
})
