import {chromium} from 'playwright-core'
import {startServer} from './server.js'
import {once} from 'node:events'
import {DatabaseSync} from 'node:sqlite'
import {mkdirSync,mkdtempSync,unlinkSync,rmdirSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {randomUUID} from 'node:crypto'
import assert from 'node:assert/strict'
import {accountTables,register} from '../../src/server/accounts.js'
import {statistics} from '../../src/server/records.js'
import {Match} from '../../src/server/game.js'

const dir=mkdtempSync(join(tmpdir(),'twivlet-stats-'))
const file=join(dir,'test.sqlite')
const db=new DatabaseSync(file)
db.exec(`CREATE TABLE guests(id TEXT PRIMARY KEY,name TEXT,rp INTEGER,skill INTEGER,used INTEGER);
  CREATE TABLE results(id TEXT PRIMARY KEY,summary TEXT);
  CREATE TABLE latest(guest TEXT PRIMARY KEY,match TEXT,seat INTEGER)`)
accountTables(db)
const stats=statistics(db)
const players=['Maple','Cloud','Peach','Daybreak'].map((name,i)=>{
  const id=randomUUID()
  db.prepare('INSERT INTO guests VALUES (?,?,100,100,0)').run(id,name)
  const token=register(db,'test-'+i,id)
  db.prepare('UPDATE guests SET name=? WHERE id=?').run(name,id)
  return {id,name,token}
})
for(let j=0;j<10;j++)for(let i=0;i<4;i+=2){
  const pair=players.slice(i,i+2).map(p=>({...db.prepare('SELECT * FROM guests WHERE id=?').get(p.id),registered:true}))
  const m=new Match(pair,3,0)
  m.started=3
  m.finish(j%3===0?1:0,'complete')
  stats.save(m)
}
db.close()
const server=startServer(file)
let browser
try{
  const url=String((await once(server.stdout,'data'))[0]).trim()
  browser=await chromium.launch({channel:'chrome'})
  const owner=await browser.newPage()
  const visitor=await browser.newPage({viewport:{width:350,height:740},hasTouch:true,isMobile:true})
  const errors=[]
  const capture=async(page,name)=>{
    if(!process.argv.includes('--screens'))return
    mkdirSync('test-results/extra',{recursive:true})
    await page.evaluate(()=>document.fonts.ready)
    await page.waitForTimeout(250)
    await page.screenshot({path:'test-results/extra/'+name+'.png',animations:'disabled'})
  }
  for(const p of [owner,visitor]){
    p.setDefaultTimeout(5000)
    p.on('pageerror',e=>errors.push(e.message))
  }
  await owner.context().addCookies([{url,name:'twivlet',value:players[0].token}])
  await owner.goto(url)
  await owner.click('#lobby')
  await owner.click('#stats')
  await owner.waitForSelector('[data-tab="Privacy"]')
  await capture(owner,'registered')
  await owner.click('[data-tab="Privacy"]')
  await capture(owner,'privacy')
  await visitor.goto(url+'/@Maple')
  await visitor.waitForSelector('text=Detailed stats and skills are private.')
  await capture(visitor,'private')
  await owner.check('[data-field="skills"]')
  await owner.click('#savePrivacy')
  await owner.waitForSelector('#saved:has-text("Saved")')
  await visitor.reload()
  await visitor.waitForSelector('.radar')
  await capture(visitor,'skills')
  assert.equal(await visitor.locator('.metrics').count(),0)
  await visitor.tap('#closeStats')
  await visitor.tap('#leaders')
  await visitor.waitForSelector('.leader')
  await capture(visitor,'podium')
  assert.equal(await visitor.locator('.leader').count(),4)
  assert.ok(await visitor.locator('#insights').evaluate(el=>el.scrollWidth<=el.clientWidth+1))
  await visitor.fill('#search input','Maple')
  await visitor.tap('#search button')
  await visitor.waitForSelector('.leader[data-player="Cloud"]',{state:'hidden'})
  await capture(visitor,'filtered')
  await visitor.tap('.leader[data-player="Maple"]')
  await visitor.tap('[data-tab="History"]')
  await visitor.waitForSelector('text=Match history is private.')
  await capture(visitor,'hidden-history')
  assert.deepEqual(errors,[])
  console.log('Public profiles, privacy, podium and search passed')
}finally{
  await browser?.close()
  const stopped=once(server,'exit')
  server.kill()
  await stopped
  unlinkSync(file)
  rmdirSync(dir)
}
