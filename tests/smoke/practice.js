import {chromium} from 'playwright-core'
import {startServer} from './server.js'
import {once} from 'node:events'
import assert from 'node:assert/strict'
import {games} from '../../src/shared/arcade.js'
const server=startServer(':memory:')
let browser
try{
  const url=String((await once(server.stdout,'data'))[0]).trim()
  browser=await chromium.launch({channel:'chrome'})
  const p=await browser.newPage({viewport:{width:360,height:720},hasTouch:true,isMobile:true})
  const errors=[]
  p.on('pageerror',e=>errors.push(e.message))
  p.setDefaultTimeout(4000)
  await p.clock.install()
  await p.addInitScript(()=>{
    window.toneCount=0
    const make=AudioContext.prototype.createOscillator
    AudioContext.prototype.createOscillator=function(){
      window.toneCount++
      return make.call(this)
    }
  })
  await p.goto(url)
  await p.tap('#practice')
  for(const kind in games){
    await p.selectOption('#game',kind)
    await p.selectOption('#difficulty','3')
    await p.selectOption('#mode','demo')
    await p.tap('main .primary')
    await p.clock.runFor(3100)
    if(kind==='flash'||kind==='sequence') await p.clock.runFor(kind==='flash'?2600:4100)
    await p.tap('#pause')
    await p.waitForSelector('text=Paused')
    await p.tap('#pause')
    await p.clock.runFor(100)
    assert.deepEqual(errors,[])
    const layout=await p.evaluate(()=>[document.documentElement.scrollWidth,document.documentElement.scrollHeight])
    console.log(kind,layout)
    assert.ok(layout[0]<=360)
    if(kind==='fault'||kind==='lock') await p.clock.runFor(900)
    if(kind==='echo'){
      const first=p.locator('.grid button').first()
      await first.tap()
      assert.equal(await p.locator('.grid .lit').count(),1)
      await p.tap('#sound')
      const before=await p.evaluate(()=>window.toneCount)
      await first.tap()
      assert.equal(await p.locator('.grid .lit').count(),0)
      assert.equal(await p.evaluate(()=>window.toneCount),before)
      await p.tap('#sound')
      await first.tap()
      assert.ok(await p.evaluate(()=>window.toneCount)>before)
    }
    else if(kind==='sequence'){
      const next=await p.textContent('.grid .hint')
      await p.keyboard.press(next)
      assert.equal(await p.locator('.roundMeter .filled').count(),1)
    }
    else if(kind==='lock'){
      await p.keyboard.press('Space')
      assert.equal(await p.locator('.track b').count(),1)
    }
    else if(kind==='fault'||kind==='runner') await p.tap('.pad button:enabled')
    else await p.tap('.hint')
    await p.tap('#retry')
    await p.waitForSelector('.guide')
    await p.tap('#exit')
    await p.tap('#practice')
  }
  await p.selectOption('#game','signal')
  await p.selectOption('#difficulty','0')
  await p.selectOption('#mode','bot')
  await p.tap('main .primary')
  await p.clock.runFor(3300)
  for(const code of await p.locator('.codes b').allTextContents())
    await p.getByText(code,{exact:true}).last().tap()
  await p.clock.runFor(2000)
  await p.waitForSelector('text=Solved!')
  assert.deepEqual(errors,[])
  console.log('Practice controls, bot and results passed')
}finally{
  await browser?.close()
  server.kill()
}
