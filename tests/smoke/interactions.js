import {chromium} from 'playwright-core'
import {once} from 'node:events'
import {startServer} from './server.js'
import assert from 'node:assert/strict'
import {games} from '../../src/shared/arcade.js'

const server=startServer()
let browser
try{
  const url=String((await once(server.stdout,'data'))[0]).trim()
  browser=await chromium.launch({channel:'chrome'})
  const p=await browser.newPage({hasTouch:true,isMobile:true,viewport:{width:320,height:640}})
  const errors=[]
  p.on('pageerror',e=>errors.push(e.message))
  p.setDefaultTimeout(6500)
  await p.goto(url)
  await p.waitForSelector('#play')
  const fits=async()=>assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth&&
    [...document.querySelectorAll('dialog[open]')].every(el=>el.scrollWidth<=el.clientWidth+1)))
  for(const [width,height] of [[320,640],[390,844],[720,500],[768,1024],[820,950],[1024,768],[1366,768]]){
    await p.setViewportSize({width,height})
    await fits()
    assert.ok(await p.evaluate(()=>document.querySelector('.launch').getBoundingClientRect().right<=innerWidth))
  }
  await p.setViewportSize({width:320,height:640})
  await p.tap('#profile')
  await fits()
  assert.ok(await p.locator('.avatars').evaluate(el=>el.children[0].offsetTop===el.children[4].offsetTop))
  await p.fill('#nickname','A_ReallyLongName')
  await p.tap('[data-icon="5"]')
  assert.equal(await p.locator('.avatars .animal').count(),32)
  assert.equal(await p.textContent('#animalName'),'Penguin')
  assert.equal(await p.innerHTML('#portrait'),await p.innerHTML('[data-icon="5"]'))
  assert.ok(await p.locator('#rename .primary').evaluate(el=>el.getBoundingClientRect().bottom<=innerHeight))
  if(process.argv.includes('--screens')){
    await p.screenshot({path:'test-results/avatars/mobile.png'})
    await p.setViewportSize({width:1280,height:900})
    await p.locator('#panel').screenshot({path:'test-results/avatars/light.png'})
    await p.evaluate(()=>document.documentElement.dataset.theme='dark')
    await p.locator('#panel').screenshot({path:'test-results/avatars/dark.png',animations:'disabled'})
    await p.setViewportSize({width:320,height:640})
  }
  await p.tap('#rename button.primary')
  await p.waitForSelector('#panel',{state:'hidden'})
  await fits()
  await p.tap('#private')
  await p.locator('#code').evaluate(el=>{
    const clipboardData=new DataTransfer()
    clipboardData.setData('text/plain','http://127.0.0.1:4173/#room=abc123')
    el.dispatchEvent(new ClipboardEvent('paste',{clipboardData,cancelable:true}))
  })
  assert.equal(await p.inputValue('#code'),'ABC123')
  await p.tap('#joinRoom button')
  await p.waitForSelector('#error:not(:empty)')
  await p.keyboard.press('Escape')
  await p.focus('[data-n="0"]')
  await p.keyboard.press('ArrowRight')
  assert.equal(await p.getAttribute('[data-n="3"]','aria-pressed'),'true')
  let joins=0
  p.on('request',r=>{if(r.url().includes('/join/'))joins++})
  await p.evaluate(()=>{for(let i=0;i<10;i++)document.querySelector('#play').click()})
  await p.waitForSelector('#wait')
  assert.equal(joins,1)
  await p.tap('#play')
  await p.waitForSelector('#private')
  for(const kind in games){
    await p.tap('[data-game="'+kind+'"]')
    assert.equal(await p.inputValue('#game'),kind)
    await fits()
    if(kind==='signal'){
      await p.selectOption('#difficulty','3')
      await p.tap('main .primary')
      await p.tap('#options')
      await p.keyboard.press('Escape')
      await p.waitForSelector('text=Paused')
      await p.tap('#pause')
      await p.waitForSelector('.grid.signal')
      assert.ok(await p.locator('.signal button').evaluateAll(nodes=>nodes.every(n=>n.scrollWidth<=n.clientWidth+1)))
      await fits()
    }
    await p.tap('#exit')
  }
  await p.tap('#how')
  await p.tap('#guideGames [aria-label="Phase Lock"]')
  assert.match(await p.textContent('#guideHint'),/needle/)
  await p.tap('#guidePractice')
  assert.equal(await p.inputValue('#game'),'lock')
  await p.tap('#exit')
  await p.tap('#options')
  await p.tap('[data-pane=audioPrefs]')
  const slider=await p.locator('[name=volume]').boundingBox()
  await p.mouse.move(slider.x+15,slider.y+5)
  await p.mouse.down()
  await p.mouse.move(2,2)
  await p.mouse.up()
  assert.ok(await p.isVisible('#settings'))
  await p.mouse.click(2,2)
  await p.waitForSelector('#settings',{state:'hidden'})
  await p.tap('#stats')
  await p.tap('[data-tab="Games"]')
  await fits()
  assert.deepEqual(errors,[])
  console.log('Passed seven layouts, long name, avatars, malformed room, invite paste, rapid Play, keyboard, game shortcuts and pause')
}finally{
  await browser?.close()
  server.kill()
}
