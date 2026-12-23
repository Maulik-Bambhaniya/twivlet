import {chromium} from 'playwright-core'
import {startServer} from './server.js'
import {once} from 'node:events'
import {DatabaseSync} from 'node:sqlite'
import {mkdtempSync,unlinkSync,rmdirSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {enroll} from '../../src/server/operations.js'
import {TOTP,Secret} from 'otpauth'
import assert from 'node:assert/strict'

const dir=mkdtempSync(join(tmpdir(),'twivlet-ops-'))
const file=join(dir,'temporary.sqlite')
const db=new DatabaseSync(file)
const owner=await enroll(db,'owner')
const mod=await enroll(db,'moderator')
db.close()
const server=startServer(file)
let browser
try{
  const url=String((await once(server.stdout,'data'))[0]).trim()
  browser=await chromium.launch({channel:'chrome'})
  const a=await browser.newPage(),b=await browser.newPage({viewport:{width:360,height:740},isMobile:true,hasTouch:true})
  const errors=[]
  for(const page of [a,b]){
    page.on('pageerror',e=>errors.push(e.message))
    page.setDefaultTimeout(5500)
  }
  await b.goto(url)
  await b.waitForSelector('#play')
  await b.tap('#options')
  await b.selectOption('[name=theme]','dark')
  await b.check('[name=contrast]')
  await b.check('[name=reduce]')
  await b.selectOption('[name=hand]','left')
  await b.selectOption('[name=size]','large')
  await b.tap('#doneSettings')
  await b.tap('#sound')
  await b.reload()
  await b.waitForSelector('#play')
  assert.equal(await b.locator('html').getAttribute('data-theme'),'dark')
  assert.equal(await b.locator('#sound').getAttribute('aria-label'),'Enable sound')
  assert.ok(await b.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  await b.tap('#options')
  await b.tap('summary:has-text("appeals")')
  await b.fill('#feedback textarea','Testing feedback')
  await b.tap('#feedback button')
  await b.waitForSelector('#feedbackStatus:has-text("Saved")')
  await b.tap('#doneSettings')
  const signIn=async(role,keys)=>{
    await a.goto(url+'/admin')
    await a.selectOption('[name=role]',role)
    await a.fill('[name=password]',keys.password)
    const totp=new TOTP({secret:Secret.fromBase32(keys.secret)})
    await a.fill('[name=code]',totp.generate())
    await a.click('#login button')
    await a.waitForSelector('#heading:visible')
  }
  await signIn('moderator',mod)
  assert.equal(await a.isVisible('#settingsOps'),false)
  await a.waitForSelector('#cases:has-text("Testing feedback")')
  await a.click('#logout')
  await a.waitForSelector('#login:visible')
  await signIn('owner',owner)
  await a.uncheck('[name=online]')
  await a.fill('[name=announcement]','Maintenance check')
  await a.click('#rules button')
  a.once('dialog',d=>d.accept('Temporary maintenance test'))
  await a.click('#publish')
  await b.waitForSelector('#bulletin:has-text("Maintenance check")')
  assert.equal(await b.isDisabled('#play'),true)
  await b.tap('#practice')
  await b.waitForSelector('#game')
  await b.tap('#exit')
  a.once('dialog',d=>d.accept('Restore online play'))
  await a.click('[data-version="1"]')
  await b.waitForSelector('#play:enabled')
  await b.waitForFunction(()=>navigator.serviceWorker?.controller)
  await b.context().setOffline(true)
  await b.reload()
  await b.waitForSelector('#game')
  await b.selectOption('#game','echo')
  await b.tap('.primary')
  await b.waitForSelector('.echo button')
  assert.deepEqual(errors,[])
  console.log('Theme, access controls, feedback, maintenance, rollback and offline practice passed')
}finally{
  await browser?.close()
  const stopped=once(server,'exit')
  server.kill()
  await stopped
  unlinkSync(file)
  rmdirSync(dir)
}
