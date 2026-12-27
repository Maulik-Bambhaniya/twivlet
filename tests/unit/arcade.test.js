import test from 'node:test'
import assert from 'node:assert/strict'
import {games,range,create,start,action,botMove,tickWave,visible,connected,neighbors,draw} from '../../src/shared/arcade.js'
import {Match} from '../../src/server/game.js'

for(const kind in games) test(kind+' has a legal solution at all four levels',()=>{
  for(const level of range(4)) for(let run=0;run<50;run++){
    const b=create(kind,level), m=start(b)
    assert.equal(visible(b,'play',0).answer,undefined)
    assert.equal(visible(b,'play',0).targets,undefined)
    assert.equal(visible(b,'play',0).waves,undefined)
    assert.equal(action(b,m,0,b.time),false)
    if(kind==='circuit'){
      assert.equal(b.fixed.length,2*level)
      assert.ok(b.outputs.some(n=>!m.powered.includes(n)))
      assert.ok(b.outputs.every(n=>connected(b.width,b.answer).includes(n)))
      for(const n of b.fixed) assert.equal(action(b,m,n,0),false)
    }
    if(kind==='fault') for(const wave of b.waves)
      assert.ok(wave.every(n=>neighbors(b.width,n).some(k=>!wave.includes(k))))
    for(let t=0;t<=b.time&&m.score===null;t+=kind==='lock'?20:100){
      tickWave(b,m,t)
      if(m.score!==null) break
      const n=botMove(b,m,t)
      if(n!=null) action(b,m,n,t)
    }
    assert.equal(m.success,true,JSON.stringify({b,m}))
    assert.ok(m.score<=Math.round(1.75*b.base))
    assert.equal(action(b,m,0,1),false)
  }
})
test('each deck uses every game and never repeats across decks',()=>{
  const deck=[]
  let previous
  for(let set=0;set<100;set++){
    const kinds=new Set()
    for(const _ of range(8)){
      const kind=draw(deck,previous)
      assert.notEqual(kind,previous)
      previous=kind
      kinds.add(kind)
    }
    assert.equal(kinds.size,8)
  }
})
test('two seats share boards and deadlines and can finish every game',()=>{
  for(const kind in games){
    const room=new Match([{},{}],3,0,kind)
    room.advance(room.end)
    room.advance(room.end)
    if(room.phase==='reveal') room.advance(room.end)
    const end=room.end,begin=end-room.board.time
    assert.deepEqual(room.view(0).board,room.view(1).board)
    for(let t=begin;t<=end&&room.phase==='play';t+=20){
      room.advance(t)
      for(const i of [0,1]){
        if(room.phase!=='play'||room.moves[i].score!==null) continue
        const n=botMove(room.board,room.moves[i],t-begin)
        if(n!=null) room.pick(i,1,n,t)
      }
    }
    assert.equal(room.phase,'recap')
    assert.ok(room.moves.every(m=>m.success),kind)
  }
})

test('a late sequence viewer gets only the current flash and the original deadline',()=>{
  const room=new Match([{},{}],3,0,'sequence')
  room.advance(room.end)
  assert.equal(room.view(0).board.targets,undefined)
  room.advance(room.end)
  const deadline=room.end
  room.advance(deadline-room.board.preview+room.board.interval*2+25)
  const view=room.view(1)
  assert.equal(view.end,deadline)
  assert.deepEqual(view.board.targets,[room.board.targets[2]])
  room.advance(deadline)
  assert.equal(room.view(1).board.targets,undefined)
})
test('a missed Fault Zone timer processes each crossed wave once',()=>{
  const b=create('fault',0),m=start(b)
  b.waves=[[12],[0],[12],[0],[0]]
  tickWave(b,m,7200)
  tickWave(b,m,7200)
  assert.equal(m.wave,3)
  assert.deepEqual(m.missedWaves,[0,2])
  assert.equal(m.misses.length,2)
  assert.equal(m.hits.length,1)
  tickWave(b,m,b.time)
  assert.equal(m.success,true)
  assert.ok(m.score<175)
})
test('a movement cannot wrap across the edge or jump to the exit',()=>{
  for(const kind of ['fault','runner']){
    const b=create(kind,1),m=start(b)
    m.pos=b.width-1
    assert.equal(action(b,m,b.width,5),false)
    assert.equal(action(b,m,b.width**2-1,10),false)
    assert.equal(m.pos,b.width-1)
  }
})
test('Echo Match can cancel a selection without a penalty or replaying a pair',()=>{
  const b=create('echo',2),m=start(b)
  const n=botMove(b,m,0)
  assert.ok(action(b,m,n,0))
  assert.ok(action(b,m,n,1))
  assert.equal(m.first,null)
  assert.equal(m.misses.length,0)
  assert.ok(action(b,m,n,2))
  assert.ok(action(b,m,botMove(b,m,3),3))
  assert.equal(action(b,m,n,4),false)
  assert.equal(m.progress,1)
})
test('Phase Lock ignores duplicate presses without changing the attempt',()=>{
  const b=create('lock',2),m=start(b)
  assert.ok(action(b,m,0,500))
  const before=structuredClone(m)
  assert.equal(action(b,m,0,679),false)
  assert.deepEqual(m,before)
  assert.ok(action(b,m,0,680))
})
test('consecutive sequence repeats count once per press and mistakes keep the step',()=>{
  const b=create('sequence',0),m=start(b)
  b.targets=[4,4,2,1]
  for(const n of [4,4,4])assert.ok(action(b,m,n,100))
  assert.equal(m.progress,2)
  assert.deepEqual(m.misses,[4])
  assert.equal(botMove(b,m,101),2)
})
