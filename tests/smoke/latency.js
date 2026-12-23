import {chromium} from 'playwright-core'
import {startServer} from './server.js'
import {once} from 'node:events'
import assert from 'node:assert/strict'

const server=startServer(':memory:',{TWIVLET_TEST_FLASH:'1'})
let browser
try{
  const url=String((await once(server.stdout,'data'))[0]).trim()
  const asset=await fetch(url+'/app.js')
  const etag=asset.headers.get('etag')
  assert.ok(etag)
  await asset.arrayBuffer()
  assert.equal((await fetch(url+'/app.js',{headers:{'If-None-Match':etag}})).status,304)
  browser=await chromium.launch({channel:'chrome'})
  const a=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true,reducedMotion:'no-preference'})
  const b=await browser.newPage()
  const errors=[]
  // Hold one outgoing pick until after checking the next animation frame.
  await a.addInitScript(()=>{
    window.WebSocket=class extends WebSocket{
      send(data){
        if(!data.startsWith('pick/'))return super.send(data)
        window.release=()=>super.send(data)
        window.drop=()=>this.close()
      }
    }
  })
  for(const page of [a,b]){
    page.on('pageerror',error=>errors.push(error.message))
    page.setDefaultTimeout(16000)
    await page.goto(url)
    await page.click('[data-n="3"]')
    await page.click('#play')
  }
  await a.waitForSelector('.lit')
  const cells=await a.locator('.lit').evaluateAll(nodes=>nodes.map(n=>n.dataset.cell))
  const tile=n=>a.locator('[data-cell="'+n+'"]')
  await a.waitForSelector('.grid button:enabled')
  await a.evaluate(()=>{
    document.addEventListener('click',event=>{
      const start=performance.now()
      requestAnimationFrame(()=>{
        window.frame={ms:performance.now()-start,active:event.target.getAnimations().length>0}
      })
    },{capture:true,once:true})
  })
  await tile(cells[0]).tap()
  await a.waitForFunction(()=>window.frame&&window.release)
  const frame=await a.evaluate(()=>window.frame)
  assert.equal(frame.active,true)
  await a.waitForTimeout(180)
  assert.equal(await a.locator('.hit').count(),0)
  await a.evaluate(()=>window.release())
  await a.waitForSelector('.hit')
  const fallback=a.waitForResponse(response=>response.url()===url+'/events')
  await a.evaluate(()=>window.drop())
  await fallback
  await a.waitForSelector('.grid button.hit')
  const posted=a.waitForRequest(request=>request.url().startsWith(url+'/pick/'))
  await tile(cells[1]).tap()
  await posted
  await a.waitForSelector('.grid button.hit:nth-of-type('+(Number(cells[1])+1)+')')
  assert.equal(await a.locator('.hit').count(),2)
  assert.deepEqual(errors,[])
  console.log('Tap to next animation frame (ms)',Math.round(frame.ms),'· delayed confirmation, cache and live fallback passed')
}finally{
  await browser?.close()
  server.kill()
}
