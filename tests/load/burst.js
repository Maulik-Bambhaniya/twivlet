// Launches only a disposable loopback server. No remote target or real player database.
import {fork} from 'node:child_process'
import {once,on} from 'node:events'
import WebSocket from 'ws'
import {mkdtempSync,statSync,unlinkSync,rmdirSync,existsSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {DatabaseSync} from 'node:sqlite'
import {setTimeout as sleep} from 'node:timers/promises'
import assert from 'node:assert/strict'

const directory=mkdtempSync(join(tmpdir(),'twivlet-burst-'))
const file=join(directory,'test.sqlite')
const server=fork(new URL('./probe.js',import.meta.url),[],{
  env:{...process.env,TWIVLET_DB:file,TWIVLET_TEST_FLASH:'1',PORT:'0'},
  stdio:['ignore','pipe','inherit','ipc']
})
let url,bytes=0,messages=0,recovered=0
const clients=[],feedback=[],requests=[],entry=[],pairing=[],startSkew=[],delivery=[]
const boards=new Map(),outcomes=new Map()
const watchdog=AbortSignal.timeout(120000)
const live=!process.argv.includes('--http')
async function* frames(iterator){
  for await(const [data] of iterator){
    bytes+=data.length
    messages++
    yield JSON.parse(data)
  }
}
function stats(values){
  const sorted=[...values].sort((a,b)=>a-b)
  const q=n=>Math.round(sorted[Math.ceil(n*sorted.length)-1])
  return {samples:values.length,p50:q(.5),p75:q(.75),p95:q(.95),p99:q(.99),max:q(1)}
}
async function* events(response){
  let buffer=''
  for await(const chunk of response.body.pipeThrough(new TextDecoderStream())){
    bytes+=Buffer.byteLength(chunk)
    buffer+=chunk
    for(let at;(at=buffer.indexOf('\n\n'))>=0;){
      const packet=buffer.slice(0,at)
      buffer=buffer.slice(at+2)
      messages++
      const [event,data]=packet.split('\n')
      yield [event.slice(7),JSON.parse(data.slice(6))]
    }
  }
}
class Player{
  async open(){
    const landing=await fetch(url,{signal:watchdog})
    assert.equal(landing.status,200)
    this.cookie=landing.headers.get('set-cookie').split(';')[0]
    await landing.arrayBuffer()
    await this.connect()
    await this.until(s=>s.phase==='home')
    const {value:[type,nonce]}=await this.events.next()
    assert.equal(type,'ping')
    await this.post('pong/'+nonce)
  }
  async connect(){
    this.stop=new AbortController()
    if(live){
      const ws=this.ws=new WebSocket(url.replace('http:','ws:')+'/live',{origin:url,headers:{cookie:this.cookie}})
      this.stop.signal.onabort=()=>ws.terminate()
      this.events=frames(on(ws,'message',{close:['close'],signal:watchdog}))
      await once(ws,'open')
      return
    }
    const res=await fetch(url+'/events',{headers:{cookie:this.cookie},signal:AbortSignal.any([watchdog,this.stop.signal])})
    assert.equal(res.status,200)
    this.events=events(res)
  }
  async post(path,status=204){
    const res=await fetch(url+'/'+path,{method:'POST',headers:{origin:url,cookie:this.cookie},signal:watchdog})
    const body=await res.text()
    assert.equal(res.status,status,path+' '+body)
    return body
  }
  async until(done){
    for(;;){
      const {value}=await this.events.next()
      assert(value,'Event stream closed')
      let [type,s]=value
      if(type==='ping'){await this.post('pong/'+s);continue}
      if(type==='move'){
        assert.equal(s.id,this.state.id)
        assert.equal(s.round,this.state.round)
        s={...this.state,...s}
      }else if(type!=='message')continue
      this.state=s
      if(s.phase==='play')assert.equal(s.board.targets,undefined)
      if(done(s))return s
      assert.notEqual(s.phase,'done','Match ended unexpectedly')
    }
  }
  async join(){
    const start=performance.now()
    const pending=this.post('join/3').then(()=>entry.push(performance.now()-start))
    const s=await this.until(s=>s.phase==='intro')
    pairing.push(performance.now()-start)
    await pending
    this.id=s.id
  }
  async play(index){
    for(let round=1;round<=3;round++){
      const reveal=await this.until(s=>s.phase==='reveal'&&s.round===round)
      const {targets}=reveal.board
      const state=await this.until(s=>s.phase==='play'&&s.round===round)
      const key=state.id+'-'+round
      const stamp=performance.now()
      delivery.push(Date.now()-state.now)
      const earlier=boards.get(key)
      if(earlier){
        assert.deepEqual(earlier.targets,targets)
        assert.equal(earlier.end,state.end)
        assert.equal(earlier.reveal,reveal.end)
        startSkew.push(stamp-earlier.stamp)
      }else boards.set(key,{targets,end:state.end,reveal:reveal.end,stamp})
      const moves=[...targets]
      if(state.i===1){
        // A distinct miss avoids tied rounds while both seats complete every board.
        let miss=0
        while(targets.includes(miss))miss++
        moves.unshift(miss)
      }
      for(const [i,n] of moves.entries()){
        const path='pick/'+state.id+'/'+round+'/'+n
        const start=performance.now()
        const pending=live?this.ws.send(path):this.post(path).then(()=>requests.push(performance.now()-start))
        await this.until(s=>s.round===round&&s.me?.last===n)
        feedback.push(performance.now()-start)
        await pending
        if(i===0&&round===2&&index%10===0){
          this.stop.abort()
          await sleep(250)
          await this.connect()
          const resumed=await this.until(s=>s.phase==='play')
          assert.equal(resumed.end,state.end)
          assert.equal(resumed.me.last,n)
          await this.post(path)
          recovered++
        }
        await sleep(90)
      }
    }
    const result=await this.until(s=>s.phase==='done')
    assert.equal(result.reason,'complete')
    assert.equal(result.history.length,3)
    assert.equal(result.id,this.id)
    const pair=outcomes.get(result.id)??[]
    pair.push(result)
    outcomes.set(result.id,pair)
  }
}
try{
  url=String((await once(server.stdout,'data',{signal:watchdog}))[0]).trim()
  assert.match(url,/^http:\/\/127\.0\.0\.1:\d+$/)
  const baseline=statSync(file).size
  const t0=performance.now()
  for(let i=0;i<101;i++)clients.push(new Player())
  await Promise.all(clients.map(p=>p.open()))
  const players=clients.slice(0,100)
  const ready=performance.now()
  await Promise.all(players.map(p=>p.join()))
  assert.equal(new Set(players.map(p=>p.id)).size,50)
  assert.match(await clients[100].post('join/3',409),/full/)
  console.log('50 matches started. Overflow rejected. Queue POST and pairing (ms)',stats(entry),stats(pairing))
  await Promise.all(players.map((p,i)=>p.play(i)))
  for(const pair of outcomes.values()){
    assert.equal(pair.length,2)
    assert.deepEqual(pair[0].total,pair[1].total)
    assert.equal(pair[0].winner,pair[1].winner)
    assert.equal(pair[0].change+pair[1].change,0)
  }
  assert.equal(recovered,10)
  assert.equal(startSkew.length,150)
  assert.equal(outcomes.size,50)
  await clients[100].post('join/3')
  await clients[100].until(s=>s.phase==='queue')
  await clients[100].post('home')
  const done=performance.now()
  server.send('metrics')
  const [metrics]=await once(server,'message',{signal:watchdog})
  const db=new DatabaseSync(file,{readOnly:true})
  try{
    assert.equal(db.prepare('SELECT count(*) AS n FROM entries WHERE completed=1').get().n,100)
    assert.equal(db.prepare('SELECT count(*) AS n FROM results').get().n,50)
    assert.equal(db.prepare('SELECT count(*) AS n FROM puzzles').get().n,50)
    assert.equal(db.prepare('SELECT count(*) AS n FROM devices').get().n,100)
    assert.equal(db.prepare('SELECT count(*) AS n FROM guests WHERE used=3').get().n,100)
    assert.equal(db.prepare('SELECT sum(rp) AS rp FROM guests').get().rp,10100)
  }finally{db.close()}
  console.log(JSON.stringify({matches:outcomes.size,recovered,setupMs:Math.round(ready-t0),runMs:Math.round(done-ready),
    transport:live?'WS':'HTTP',joinMs:stats(entry),pairedMs:stats(pairing),pickPostMs:live?undefined:stats(requests),pickToEventMs:stats(feedback),
    playDeliveryMs:stats(delivery),seatStartDifferenceMs:stats(startSkew),eventBytes:bytes,messages,
    sqliteGrowthBytes:statSync(file).size-baseline,...metrics},null,2))
}finally{
  for(const p of clients)p.stop?.abort()
  if(server.exitCode===null&&server.signalCode===null){
    const stopped=once(server,'exit')
    server.kill()
    await stopped
  }
  for(const suffix of ['','-journal','-shm','-wal'])if(existsSync(file+suffix))unlinkSync(file+suffix)
  rmdirSync(directory)
}
