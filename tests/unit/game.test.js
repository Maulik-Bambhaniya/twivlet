import {test} from 'node:test'
import assert from 'node:assert/strict'
import {challenge,points,Match} from '../../src/server/game.js'

const match=()=>new Match([13,15].map(used=>({used,rp:100,skill:100})),3,0,'flash')
test('Medium examples and unique boards',()=>{
  const b=challenge(1)
  assert.equal(points(b,7,0,6000),225)
  assert.equal(points(b,4,0,0),26)
  for(let level=0;level<4;level++){
    const board=challenge(level)
    assert.equal(new Set(board.targets).size,board.count)
    assert.ok(board.targets.every(n=>n>=0&&n<board.width**2))
  }
})
test('reveal expires, repeated and late actions have no effect',()=>{
  const m=match()
  m.advance(m.end)
  m.advance(m.end)
  const [n,k]=m.view(0).board.targets
  assert.equal(m.pick(0,1,n,m.end-1),false)
  m.advance(m.end)
  assert.equal(m.view(0).board.targets,undefined)
  assert.ok(m.pick(0,1,n,m.end-1))
  assert.equal(m.pick(0,1,n,m.end-1),false)
  assert.equal(m.pick(0,1,k,m.end),false)
  assert.equal(m.pick(0,2,k,m.end-1),false)
  assert.deepEqual(m.view(0).me.hits,[n])
  assert.equal(m.view(1).rival,undefined)
})
test('exit quote is enforced, charged once and respects a frozen guest',()=>{
  const m=match()
  assert.equal(m.view(0).exit.cost,0)
  m.started=1
  const cost=m.view(0).exit.cost
  assert.ok(cost>0)
  assert.equal(m.surrender(0,0),false)
  assert.equal(m.surrender(0,cost),true)
  assert.equal(m.surrender(0,cost),false)
  assert.equal(m.view(0).change,-cost)
  assert.equal(m.view(1).winner,1)
  assert.equal(m.view(1).change,0)
  assert.equal(m.result.updates[1].skill,100+Math.round(cost/4))
  const early=match()
  early.surrender(0,0)
  assert.equal(early.view(0).reason,'void')
  assert.equal(early.view(0).change,0)
})
test('failed players can watch picks but never receive untouched answers',()=>{
  const m=match()
  for(let j=0;j<3;j++) m.advance(m.end)
  const {targets,errors,width}=m.board
  const wrong=Array.from({length:width**2},(_,i)=>i).filter(n=>!targets.includes(n))
  for(const cell of wrong.slice(0,errors+1)) m.pick(0,1,cell,m.end-5)
  m.pick(1,1,targets[0],m.end-3)
  m.pick(1,1,wrong[0],m.end-1)
  assert.deepEqual(m.view(0).rival,{hits:[targets[0]],misses:[wrong[0]],last:wrong[0]})
  assert.equal(m.view(0).board.targets,undefined)
  assert.equal(m.view(1).rival,undefined)
  m.advance(m.end)
  assert.equal(m.view(0).rival,undefined)
})
test('trial eligibility locks at start, results settle once',()=>{
  const m=match()
  m.started=3
  m.finish(0,'complete')
  const [a,b]=m.result.updates
  assert.equal(a.used,16)
  assert.ok(a.rp>100)
  assert.equal(b.rp,100)
  assert.ok(b.skill<100)
  assert.equal(m.finish(1,'complete'),false)
  assert.equal(m.result.winner,0)
})
test('draw after three extra Medium rounds',()=>{
  const m=match()
  for(let j=0;j<30&&!m.result;j++){
    if(m.phase==='play')for(const i of [0,1])m.pick(i,m.round,m.board.targets[0],m.end-1)
    m.advance(m.end)
  }
  assert.equal(m.history.length,6)
  assert.ok(m.history.slice(3).every(r=>r.label==='Medium'))
  assert.equal(m.result.winner,-1)
  assert.equal(m.result.updates[0].used,16)
  assert.equal(m.result.updates[0].rp,100)
})
test('grace leaves original deadline intact, one disconnect forfeits, two void',()=>{
  for(const both of [false,true]){
    const m=match()
    m.advance(m.end)
    m.advance(m.end)
    m.advance(m.end)
    const deadline=m.end
    m.away=[10000,both?10000:null]
    m.advance(11000)
    assert.equal(m.end,deadline)
    m.advance(25000)
    assert.equal(m.result.reason,both?'void':'forfeit')
    assert.equal(m.result.updates[0].used,both?13:14)
  }
})
