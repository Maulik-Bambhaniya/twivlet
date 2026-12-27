import test from 'node:test'
import assert from 'node:assert/strict'
import {start,action,tickWave,botMove} from '../../src/shared/arcade.js'
import {packet} from '../../src/shared/pulse.js'
import {Match} from '../../src/server/game.js'

const board={kind:'runner',width:6,height:4,level:0,base:100,time:30000,errors:2,
  goal:2,items:[1],count:1,links:[[1,6],[0,2],[1]],blocked:[6],patrols:[]}

test('packet must land before collecting or changing direction',()=>{
  const m=start(board)
  assert.equal(action(board,m,6,2000),false)
  assert.equal(action(board,m,2,2000),false)
  assert.ok(action(board,m,1,2000))
  assert.deepEqual(packet(board,m,2090),{x:.5,y:0})
  assert.equal(action(board,m,2,2090),false)
  tickWave(board,m,2179)
  assert.deepEqual(m.hits,[])
  tickWave(board,m,2180)
  assert.deepEqual(m.hits,[1])
  assert.deepEqual(m.trail,[[0,1]])
  assert.ok(action(board,m,2,3000))
  tickWave(board,m,3400)
  assert.equal(m.success,true)
  assert.equal(m.ms,3180)
})

test('beam shelter expires, a late tick still catches a sweep and preserves shards',()=>{
  const m=start(board)
  // This beam crosses column zero during a long stay at IN.
  tickWave(board,m,13000)
  assert.equal(m.misses.length,0)
  assert.ok(action(board,m,1,15000))
  tickWave(board,m,26000)
  assert.equal(m.damage.cause,'Beam')
  assert.equal(m.pos,0)
  assert.deepEqual(m.hits,[1])
  assert.equal(m.misses.length,1)
  const shield=start(board)
  assert.ok(action(board,shield,1,10000))
  tickWave(board,shield,10800)
  assert.equal(shield.pos,1)
  assert.equal(shield.misses.length,0)
})

test('a patrol can catch a shielded packet on a node',()=>{
  const b={...board,patrols:[[1,2]]}
  const m=start(b)
  assert.ok(action(b,m,1,1480))
  tickWave(b,m,1660)
  assert.deepEqual(m.hits,[1])
  tickWave(b,m,1900)
  assert.equal(m.pos,0)
  assert.equal(m.damage.cause,'Patrol')
})

test('a winner watches timed rival hops, active players cannot see the other route',()=>{
  const room=new Match([{},{}],1,0,'runner',{level:2,private:true})
  room.advance(room.end)
  room.advance(room.end)
  const b=room.board,begin=room.end-b.time
  assert.deepEqual([b.width,b.height,b.count,b.time],[9,6,4,45000])
  assert.equal(room.view(0).rival,undefined)
  let t=0
  for(;t<b.time&&room.moves[0].score===null;t+=100){
    room.advance(begin+t)
    const n=botMove(b,room.moves[0],t)
    if(n!=null)room.pick(0,1,n,begin+t)
  }
  assert.ok(room.moves[0].success)
  assert.equal(room.view(1).rival,undefined)
  const n=b.links[0].find(n=>!b.blocked.includes(n))
  assert.ok(room.pick(1,1,n,begin+t))
  assert.equal(room.pick(0,1,n,begin+t),false)
  for(const dt of [0,200,1000]){
    room.advance(begin+t+dt)
    const watch=room.view(0).rival,live=room.view(1).me
    for(const key of ['pos','from','at','hops','travelling','trail','damage','hits','misses'])
      assert.deepEqual(watch[key],live[key])
    assert.deepEqual(packet(b,watch,t+dt),packet(b,live,t+dt))
  }
})
