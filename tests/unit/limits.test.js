import test from 'node:test'
import assert from 'node:assert/strict'
import {networkKey,protections,windowLimit,tokenBucket,secureFlag} from '../../src/server/limits.js'
import {cookie} from '../../src/server/accounts.js'
import {pair} from '../../src/server/rooms.js'

test('guest and invite quotas roll forward without blocking other networks or extending on denial',()=>{
  const guard=protections()
  for(let i=0;i<10;i++)assert.equal(guard.guest('a',0),0)
  assert.equal(guard.guest('a',1000),599)
  assert.equal(guard.guest('b',1000),0)
  assert.equal(guard.guest('a',600000),0)
  for(let player=0;player<4;player++){
    for(let i=0;i<5;i++)assert.equal(guard.check('enter',player,'a',0),0)
    assert.equal(guard.check('enter',player,'a',100),60)
  }
  assert.equal(guard.check('enter','new','a',1000),59)
  assert.equal(guard.check('enter','friend','b',1000),0)
  assert.equal(guard.check('enter',0,'a',60000),0)
  for(let i=0;i<15;i++)assert.equal(guard.check('create',i,'a',0),0)
  assert.equal(guard.check('create',16,'a',1000),59)
})

test('socket burst budget refills continuously and the player budget spans transports',()=>{
  const take=tokenBucket(20),guard=protections()
  for(let i=0;i<20;i++){
    assert.ok(take(0))
    assert.ok(guard.pick('one',0))
  }
  assert.equal(take(49),false)
  assert.equal(guard.pick('one',49),false)
  assert.ok(guard.pick('two',49))
  assert.ok(take(50))
  assert.ok(guard.pick('one',50))
  assert.equal(take(50),false)
})

test('network equality uses opaque identifiers and preserves role isolation',()=>{
  const a=networkKey('192.0.2.1'),b=networkKey('192.0.2.2')
  assert.equal(a,networkKey('::ffff:192.0.2.1'))
  assert.notEqual(a,b)
  assert.ok(!a.includes('192.0.2.1'))
  const take=windowLimit(8)
  for(let i=0;i<8;i++)assert.equal(take('owner:'+a,0),0)
  assert.equal(take('owner:'+a,0),60)
  assert.equal(take('moderator:'+a,0),0)
  assert.equal(take('owner:'+b,0),0)
  const entry={skill:100,since:0,n:3,latency:5,network:a}
  const queue=new Map([['a',entry],['b',entry],['c',{...entry,network:b}]])
  assert.deepEqual(pair(queue,1,()=>false,()=>false),['a','c',3])
})

test('TLS marks guest, account and removal cookies Secure',()=>{
  const req={socket:{encrypted:true}}
  for(const value of [cookie('abc',false,req),cookie('def',true,req),cookie('',false,req)]){
    assert.match(value,/; Secure/)
    assert.match(value,/HttpOnly; SameSite=Lax/)
  }
  assert.equal(secureFlag(req),'; Secure')
})
