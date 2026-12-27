import {test} from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {accountTables} from '../../src/server/accounts.js'
import {statistics} from '../../src/server/records.js'
import {operations,usage,enroll} from '../../src/server/operations.js'
import {randomUUID} from 'node:crypto'
import {Match} from '../../src/server/game.js'

function setup(){
  const db=new DatabaseSync(':memory:')
  db.exec(`CREATE TABLE guests(id TEXT PRIMARY KEY,name TEXT,rp INTEGER,skill INTEGER,used INTEGER);
    CREATE TABLE results(id TEXT PRIMARY KEY,summary TEXT);
    CREATE TABLE latest(guest TEXT PRIMARY KEY,match TEXT,seat INTEGER)`)
  accountTables(db)
  const stats=statistics(db)
  const ops=operations(db,stats)
  db.exec("INSERT INTO guests VALUES ('a','Alpha',100,100,0),('b','Beta',100,100,0); INSERT INTO accounts(subject,player) VALUES ('A','a'),('B','b')")
  const action=(action,args={},role='owner')=>ops.execute(role,{action,reason:'Test review',request:randomUUID(),...args})
  return {db,stats,ops,action}
}
test('shared network departures are unrated, recorded once and reviewable',()=>{
  const {db,stats,action}=setup()
  const players=db.prepare('SELECT * FROM guests ORDER BY id').all()
  const room=new Match(players,3,0,'flash',{sharedNetwork:true})
  room.started=1
  assert.equal(room.rated,false)
  assert.equal(room.exitCost(0),0)
  assert.ok(room.surrender(0,0))
  stats.save(room)
  stats.save(room)
  for(const p of room.result.updates)assert.deepEqual([p.rp,p.skill,p.used],[100,100,0])
  assert.equal(db.prepare("SELECT count(*) n FROM entries WHERE mode='Unrated'").get().n,2)
  const cases=action('status').network
  assert.equal(cases.length,1)
  assert.equal(cases[0].match,room.id)
  action('resolve',{kind:'network',item:cases[0].item},'moderator')
  assert.equal(action('status').network.length,0)
  db.close()
})
test('explicit rotation replaces both owner factors and preserves the other role',async()=>{
  const {db}=setup()
  const old=await enroll(db,'owner')
  await enroll(db,'moderator')
  const mod=db.prepare("SELECT salt FROM operators WHERE role='moderator'").get()
  await assert.rejects(enroll(db,'owner'),/already enrolled/)
  db.exec("UPDATE operators SET lastStep=123 WHERE role='owner'")
  const next=await enroll(db,'owner',{rotate:true})
  assert.notEqual(next.secret,old.secret)
  assert.notEqual(next.password,old.password)
  assert.equal(db.prepare("SELECT lastStep FROM operators WHERE role='owner'").get().lastStep,-1)
  assert.deepEqual(db.prepare("SELECT salt FROM operators WHERE role='moderator'").get(),mod)
  db.close()
})
test('owner preview, revision pinning, rollback and invalid settings',()=>{
  const {db,ops,action}=setup()
  const rules=ops.rules()
  const match=new Match(db.prepare('SELECT * FROM guests').all(),3,0,'flash',rules)
  const settings={...rules,timePercent:140,initialBand:60,rpPercent:85,online:false}
  assert.equal(action('preview',{settings}).timePercent,140)
  assert.throws(()=>action('preview',{settings:{...settings,capacity:-1}}))
  assert.equal(action('publish',{settings,version:1}).rules.version,2)
  assert.equal(match.version,1)
  assert.equal(match.rpPercent,100)
  assert.equal(ops.rules().online,false)
  assert.throws(()=>action('publish',{settings,version:1}))
  assert.equal(action('rollback',{version:2,restore:1}).rules.version,3)
  assert.equal(ops.rules().online,true)
  assert.equal(action('status').audit.length,2)
})
test('access boundaries and compensating corrections',()=>{
  const {db,stats,ops,action}=setup()
  const m=new Match(db.prepare('SELECT *,1 registered FROM guests').all(),3,0,'flash')
  m.started=3
  m.finish(0,'complete')
  stats.save(m)
  const previous=stats.profile('a').rp
  for(const op of ['correct','publish','rollback'])assert.throws(()=>action(op,{player:1,delta:10},'moderator'),/Owner only/)
  assert.throws(()=>action('lookup',{name:'Ari'},'guest'))
  const request=randomUUID()
  action('correct',{request,player:1,delta:-5})
  assert.throws(()=>action('correct',{request,player:1,delta:-5}))
  const p=stats.profile('a')
  assert.equal(p.rp,previous-5)
  assert.equal(p.stats.curve.at(-1),p.rp)
  assert.equal(p.stats.matches,1)
  assert.equal(p.history[0].mode,'Adjustment')
  action('suspend',{player:1},'moderator')
  assert.equal(stats.profile('b','Alpha'),null)
  action('restore',{player:1},'moderator')
  assert.equal(stats.profile('b','Alpha').name,'Alpha')
  ops.attach({busy:()=>true})
  assert.throws(()=>action('correct',{player:1,delta:5}),/lobby/)
})
test('alerts cross 50, 70, 80, 90, 95 and admission limit',()=>{
  for(const n of [50,70,80,90,95,100])assert.equal(usage(n,100).threshold,n)
  assert.equal(usage(49,100).threshold,0)
})
