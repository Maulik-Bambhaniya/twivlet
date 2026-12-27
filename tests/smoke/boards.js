// Replay real Match views through the app's message and move handlers at a
// controlled time. Separate live socket tests exercise the network transport.
import {chromium} from 'playwright-core'
import {once} from 'node:events'
import assert from 'node:assert/strict'
import {startServer} from './server.js'
import {Match} from '../../src/server/game.js'
import {games,finishRound,botMove} from '../../src/shared/arcade.js'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {writeFileSync} from 'node:fs'

const server=startServer(':memory:')
let browser
try{
  const url=String((await once(server.stdout,'data'))[0]).trim()
  browser=await chromium.launch({channel:'chrome'})
  const errors=[],picks=[]
  const folder=resolve('test-results','boards')
  const labels=[]
  for(const mobile of [true,false]){
    const page=await browser.newPage({viewport:mobile?{width:360,height:720}:{width:1280,height:800},hasTouch:mobile,
      colorScheme:mobile?'light':'dark',reducedMotion:'reduce'})
    page.setDefaultTimeout(5000)
    page.on('pageerror',err=>errors.push(err.message))
    let socket
    await page.routeWebSocket('**/live',ws=>{
      socket=ws
      ws.onMessage(data=>picks.push(data))
      ws.send(JSON.stringify(['config',{device:'replay'}]))
    })
    await page.goto(url)
    await page.waitForFunction(()=>document.querySelector('#profile'))
    await page.clock.install()
    await page.clock.pauseAt(new Date(Date.now()+200))
    const send=(type,data)=>socket.send(JSON.stringify([type,data]))
    for(const kind in games){
      const room=new Match([{name:'Sky',rp:100},{name:'Jade',rp:100}],3,0,kind,{level:2,private:true})
      room.advance(room.end)
      room.advance(room.end)
      if(room.phase==='reveal')room.advance(room.end)
      const b=room.board,begin=room.end-b.time
      const t=kind==='fault'?Math.round(b.time/b.count)-400:600
      room.advance(begin+t)
      assert.equal(room.view(0).rival,undefined)
      const message=i=>send('message',{...room.view(i),name:room.players[i].name,avatar:i,rp:100,now:begin+t})
      const next=kind==='fault'?11:kind==='lock'?0:kind==='runner'?b.links[0].find(n=>!b.blocked.includes(n)):botMove(b,room.moves[1],t)
      assert.ok(room.pick(1,1,next,begin+t))
      message(1)
      const board=kind==='runner'?'.network':kind==='lock'?'.track':'.grid.'+kind
      await page.waitForSelector(board)
      const state=()=>page.evaluate(()=>({
        cells:[...document.querySelectorAll('[data-cell]')].map(el=>[el.textContent,el.className.baseVal??el.className.replace(' last',''),el.querySelector('path')?.getAttribute('d')]),
        stats:document.querySelector('.stats,.telemetry')?.textContent,
        codes:document.querySelector('.codes')?.textContent,
        band:document.querySelector('.track div')?.style.left,
        needle:document.querySelector('.track i')?.style.transform,
        player:document.querySelector('.packet')?.getAttribute('transform')
      }))
      const expected=await state()
      assert.ok(expected.cells.length||expected.band)
      const tag=(mobile?'phone':'desktop')+'-'+kind
      const shot=async suffix=>{
        const name=tag+suffix
        labels.push(name)
        assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),name)
        await page.screenshot({path:resolve(folder,name+'.png'),fullPage:true})
      }
      await shot('')
      // Simulate an already eliminated seat, then deliver a live move delta.
      message(0)
      await page.waitForFunction(()=>!document.querySelector('.last')&&document.querySelector('#profile').title.startsWith('Sky'))
      finishRound(b,room.moves[0],b.time-t)
      const {id,round,me,rival}=room.view(0)
      send('move',{id,round,me,rival})
      await page.waitForSelector('.rival')
      assert.deepEqual(await state(),expected,kind)
      assert.equal(await page.locator('#content button').count(),0)
      await page.keyboard.press('ArrowRight')
      await page.locator(board).click({force:true})
      await shot('-watch')
      assert.deepEqual(picks,[])
      assert.deepEqual(errors,[])
    }
    await page.close()
  }
  const gallery=await browser.newPage({viewport:{width:1200,height:600}})
  for(const platform of ['phone','desktop']){
    const html=resolve(folder,platform+'.html')
    const names=labels.filter(n=>n.startsWith(platform))
    writeFileSync(html,'<style>body{margin:0;display:grid;grid-template-columns:repeat(4,1fr);gap:2px;background:#888}img{width:100%;display:block;height:'+(platform==='phone'?480:185)+'px;object-fit:contain}</style>'+names.map(n=>'<img src="'+n+'.png">').join(''))
    await gallery.goto(pathToFileURL(html).href)
    await gallery.screenshot({path:resolve(folder,platform+'.png'),fullPage:true})
  }
  console.log('All eight active and read-only boards match on mobile and desktop')
}finally{
  await browser?.close()
  server.kill()
}
