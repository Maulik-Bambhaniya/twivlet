import {chromium} from 'playwright-core'
import {startServer} from './server.js'
import {once} from 'node:events'
import {games} from '../../src/shared/arcade.js'
import {mkdirSync,writeFileSync,unlinkSync,mkdtempSync,rmdirSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {DatabaseSync} from 'node:sqlite'
import {enroll} from '../../src/server/operations.js'
import {TOTP,Secret} from 'otpauth'
import assert from 'node:assert/strict'

const folder=resolve('test-results',process.argv[2]==='before'?'before':'after')
mkdirSync(folder,{recursive:true})
const temp=mkdtempSync(resolve(tmpdir(),'twivlet-visual-'))
const file=resolve(temp,'sample.sqlite')
const db=new DatabaseSync(file)
const owner=await enroll(db,'owner')
db.close()
const server=startServer(file,{TWIVLET_TEST_FLASH:'1'})
let browser
const issues=[],shots=[]
async function snap(p,name){
  await p.evaluate(()=>document.fonts.ready)
  const width=await p.evaluate(()=>document.documentElement.scrollWidth)
  if(width>p.viewportSize().width+1)issues.push(name+' page width '+width)
  if(await p.evaluate(()=>[...document.querySelectorAll('dialog[open]')].some(d=>d.scrollWidth>d.clientWidth+1)))issues.push(name+' dialog overflow')
  await p.screenshot({path:resolve(folder,name+'.png'),fullPage:!await p.locator('dialog[open]').count(),animations:'disabled'})
  shots.push(name)
}
try{
  const url=String((await once(server.stdout,'data'))[0]).trim()
  browser=await chromium.launch({channel:'chrome'})
  const page=async(mobile=false)=>{
    const p=await browser.newPage(mobile?{viewport:{width:375,height:812},isMobile:true,hasTouch:true}:{viewport:{width:1440,height:900}})
    p.on('pageerror',e=>issues.push(e.message))
    p.on('console',e=>{if(e.type()==='error'&&/content security policy/i.test(e.text()))issues.push(e.text())})
    p.setDefaultTimeout(6500)
    return p
  }
  async function tour(mobile){
    const p=await page(mobile)
    const shot=name=>snap(p,(mobile?'phone-':'desk-')+name)
    await p.goto(url)
    await p.waitForSelector('#play')
    await shot('home')
    for(const [button,close] of [['profile','close'],['options','doneSettings'],['private','close'],['stats','closeStats'],['leaders','closeStats']]){
      await p.click('#'+button)
      await p.waitForSelector('#'+close)
      if(button==='stats')await p.waitForSelector('[data-tab]')
      await shot(button)
      if(button==='stats')for(const tab of ['Games','History','Practice']){
        await p.click('[data-tab="'+tab+'"]')
        await shot(tab)
      }
      if(button==='options'){
        await p.click('[data-pane=audioPrefs]')
        await shot('audio')
        await p.click('[data-pane=helpPrefs]')
        await p.click('summary:has-text("Feedback")')
        await p.locator('#feedback button').scrollIntoViewIfNeeded()
        await shot('feedback')
      }
      await p.click('#'+close)
    }
    await p.click('#how')
    await shot('guide')
    await p.click('#guideClose')
    await p.click('#private')
    await p.click('#create')
    await p.waitForSelector('#link')
    await p.waitForFunction(()=>document.querySelector('.invite img')?.naturalWidth)
    await shot('room')
    await p.click('#logo')
    await p.click(mobile?'[data-n="7"]':'[data-n="5"]')
    await p.click('#play')
    await p.waitForSelector('#wait')
    await shot('queue')
    await p.click('#play')
    await p.waitForSelector('#private')
    await p.click('#options')
    await p.selectOption('[name=theme]','dark')
    await p.click('#doneSettings')
    await shot('dark')
    await p.click('#options')
    await p.selectOption('[name=theme]','light')
    await p.click('#doneSettings')
    await p.clock.install()
    await p.click('#practice')
    await shot('setup')
    for(const kind in games){
      await p.selectOption('#game',kind)
      await p.selectOption('#difficulty','2')
      await p.selectOption('#mode','demo')
      await p.click('main .primary')
      if(kind==='flash')await shot('prepare')
      await p.clock.runFor(3150)
      if(['flash','sequence'].includes(kind)){
        await shot(kind+'-preview')
        await p.clock.runFor(kind==='flash'?2600:4100)
      }
      if(kind==='fault')await p.clock.runFor(750)
      await shot(kind)
      if(kind==='runner'){
        await p.click('#pause')
        await shot('pause')
      }
      await p.click('#exit')
      await p.click('#practice')
    }
    await p.click('#exit')
    await p.waitForFunction(()=>navigator.serviceWorker?.controller)
    await p.context().setOffline(true)
    await p.reload()
    await p.waitForSelector('#game')
    await shot('offline')
    await p.context().close()
  }
  await Promise.all([tour(false),tour(true)])
  const admin=await page()
  await admin.goto(url+'/admin')
  await snap(admin,'admin-login')
  await admin.fill('[name=password]',owner.password)
  await admin.selectOption('[name=role]','owner')
  await admin.fill('[name=code]',new TOTP({secret:Secret.fromBase32(owner.secret)}).generate())
  await admin.click('#login button')
  await admin.waitForSelector('#heading:visible')
  await snap(admin,'admin-dashboard')
  const a=await page(),b=await page(true)
  for(const p of [a,b]){
    await p.goto(url)
    await p.click('[data-n="3"]')
    await p.click('#play')
  }
  await a.waitForSelector('text=Meet your rival')
  await a.waitForSelector('main small:has-text("Unrated · Shared network")')
  await snap(a,'live-intro')
  await a.waitForSelector('.lit',{timeout:12000})
  const targets=await a.locator('.lit').evaluateAll(ns=>ns.map(n=>n.dataset.cell))
  await a.waitForSelector('.grid button:enabled')
  await snap(b,'live-play')
  for(const n of targets)await a.click('[data-cell="'+n+'"]')
  await a.waitForSelector('.rival')
  await b.click('[data-cell="'+targets[0]+'"]')
  await a.waitForSelector('.last')
  await snap(a,'live-rival')
  await b.click('#exit')
  await snap(b,'live-exit')
  await b.click('#confirm')
  await a.waitForSelector('#lobby')
  for(const page of [a,b])assert.match(await page.textContent('#profile'),/100 RP/)
  await admin.click('#reload')
  await admin.waitForSelector('#cases article:has-text("Shared network")')
  await snap(admin,'admin-network-review')
  await snap(a,'live-result')
  await snap(b,'live-loss')
  await a.click('text=Score details')
  await a.waitForSelector('#closeStats')
  await snap(a,'live-breakdown')
  await a.click('#closeStats')
  await a.click('text=Share result')
  await a.waitForSelector('#download')
  await snap(a,'live-share')
}finally{
  console.log(shots.length,'screens',issues)
  if(browser){
    const gallery=await browser.newPage({viewport:{width:1200,height:800}})
    for(const prefix of ['desk','phone','live','admin']){
      const list=shots.filter(n=>n.startsWith(prefix))
      if(!list.length)continue
      const html=resolve(folder,prefix+'.html')
      writeFileSync(html,'<style>body{margin:0;background:#555;display:grid;grid-template-columns:repeat('+(prefix==='phone'?6:4)+',1fr);gap:3px}img{display:block;width:100%;height:'+(prefix==='phone'?370:190)+'px;object-fit:contain;background:#eee}div{font:13px Arial;color:white}</style>'+list.map(n=>'<div>'+n+'<img src="'+n+'.png"></div>').join(''))
      await gallery.goto(pathToFileURL(html).href)
      await gallery.screenshot({path:resolve(folder,prefix+'.jpg'),fullPage:true})
    }
    await browser.close()
  }
  if(server.exitCode===null&&server.signalCode===null){
    const stopped=once(server,'exit')
    server.kill()
    await stopped
  }
  unlinkSync(file)
  rmdirSync(temp)
}
assert.deepEqual(issues,[])
