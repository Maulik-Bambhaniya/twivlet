import {chromium} from 'playwright-core'
import {startServer} from './server.js'
import {once} from 'node:events'
import assert from 'node:assert/strict'

const server=startServer(':memory:')
let browser
try{
  const url=String((await once(server.stdout,'data'))[0]).trim()
  browser=await chromium.launch({channel:'chrome'})
  const a=await browser.newPage({viewport:{width:1366,height:768}})
  const b=await browser.newPage({viewport:{width:360,height:720},hasTouch:true,isMobile:true})
  const errors=[]
  for(const p of [a,b]){
    p.on('pageerror',e=>errors.push(e.message))
    p.setDefaultTimeout(16000)
  }
  await a.goto(url)
  await a.click('#private')
  await a.click('#create')
  await b.goto(await a.inputValue('#link'))
  await a.selectOption('#level','2')
  await b.waitForFunction(()=>document.querySelector('#level')?.value==='2')
  await a.click('#all')
  await a.click('[data-kind=runner][aria-pressed=false]')
  await a.waitForSelector('[data-kind=runner][aria-pressed=true]')
  await a.click('[data-kind=flash]')
  await b.waitForSelector('[data-kind=flash][aria-pressed=false]')
  await b.tap('#begin')
  await a.click('#begin')
  await a.waitForSelector('.pulseStage')
  await b.waitForSelector('.pulseStage')
  assert.equal(await b.locator('.ice').count(),2)
  assert.equal(await b.locator('.spark').count(),4)
  assert.equal(await a.locator('.rival').count(),0)
  await b.screenshot({path:'test-results/runner/phone.png',fullPage:true})
  assert.equal(await b.evaluate(()=>document.documentElement.scrollWidth),360)
  // Leave the packet in the beam path until all three lives are gone.
  for(let i=0;i<3;i++){
    await a.waitForSelector('.pulseStage[data-pos="0"][data-hops="'+i+'"]')
    const key=await a.locator('.pad button:enabled').first().getAttribute('aria-label')
    await a.keyboard.press('Arrow'+key)
    if(!i)await a.screenshot({path:'test-results/runner/play.png',fullPage:true})
  }
  await a.waitForSelector('.watch')
  assert.equal(await a.locator('.pad').count(),0)
  assert.equal(await a.locator('.rival').count(),1)
  await b.locator('.pad button:enabled').first().tap()
  await a.waitForSelector('.pulseStage[data-hops="1"]')
  await a.waitForTimeout(350)
  await a.screenshot({path:'test-results/runner/rival.png',fullPage:true})
  await a.reload()
  await a.waitForSelector('.pulseStage[data-hops="1"] .rival')
  assert.equal(await a.locator('.pulseStage').getAttribute('data-pos'),await b.locator('.pulseStage').getAttribute('data-pos'))
  await a.click('#options')
  await a.selectOption('[name=theme]','dark')
  await a.click('#doneSettings')
  await a.screenshot({path:'test-results/runner/dark.png',fullPage:true})
  for(const p of [a,b]){
    assert.ok(await p.locator('.packet circle').first().evaluate(el=>getComputedStyle(el).fill===getComputedStyle(document.querySelector('.telemetry .shards')).color))
  }
  assert.deepEqual(errors,[])
  console.log('Pulse Runner mobile, keyboard, lives, spectating and reconnect passed')
}finally{
  await browser?.close()
  server.kill()
}
