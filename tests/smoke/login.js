import {chromium} from 'playwright-core'
import {createServer} from 'node:http'
import {createHash,randomUUID} from 'node:crypto'
import {once} from 'node:events'
import assert from 'node:assert/strict'
import {startServer} from './server.js'

// Test only the SDK boundary. No external accounts or mail are involved.
const codes=new Map()
let emailLink
function authorize(method,redirect,challenge){
  const code=randomUUID()
  codes.set(code,{method,challenge})
  return redirect+'?code='+code
}
const provider=createServer(async(req,res)=>{
  const url=new URL(req.url,'http://localhost')
  const params=url.searchParams
  let raw=''
  for await(const chunk of req)raw+=chunk
  const body=raw?JSON.parse(raw):{}
  res.setHeader('Content-Type','application/json')
  if(url.pathname==='/auth/v1/settings')return res.end(JSON.stringify({external:{google:true,discord:true,email:true}}))
  if(url.pathname==='/auth/v1/authorize'){
    const location=authorize(params.get('provider'),params.get('redirect_to'),params.get('code_challenge'))
    return res.writeHead(302,{Location:location}).end()
  }
  if(url.pathname==='/auth/v1/otp'){
    emailLink=authorize('email',params.get('redirect_to'),body.code_challenge)
    return res.end('{}')
  }
  if(url.pathname==='/auth/v1/token'){
    const flow=codes.get(body.auth_code)
    codes.delete(body.auth_code)
    if(!flow||flow.challenge!==createHash('sha256').update(body.code_verifier??'').digest('base64url'))
      return res.writeHead(400).end('{}')
    return res.end(JSON.stringify({access_token:'test-only',refresh_token:'test-only',token_type:'bearer',expires_in:3600,
      user:{id:'test-'+flow.method,email_confirmed_at:new Date().toISOString()}}))
  }
  res.writeHead(404).end('{}')
})
provider.listen(0,'127.0.0.1')
await once(provider,'listening')
const server=startServer(':memory:',{SUPABASE_URL:'http://127.0.0.1:'+provider.address().port,
  SUPABASE_PUBLISHABLE_KEY:'sb_publishable_test',TWIVLET_AUTH_PROVIDERS:'email,google,discord'})
let browser
try{
  const url=String((await once(server.stdout,'data'))[0]).trim()
  browser=await chromium.launch({channel:'chrome'})
  const a=await browser.newPage(),b=await browser.newPage({viewport:{width:360,height:720},hasTouch:true,isMobile:true,colorScheme:'dark'})
  const errors=[]
  for(const p of [a,b]){
    p.setDefaultTimeout(6000)
    p.on('pageerror',e=>errors.push(e.message))
    await p.goto(url)
    await p.click('#signIn')
    await p.waitForSelector('#google:enabled')
    assert.ok(await p.isEnabled('#discord'))
    assert.ok(await p.locator('#panel').evaluate(el=>el.scrollWidth<=el.clientWidth+1))
    await p.locator('#panel').screenshot({path:'test-results/login/'+(p===a?'desktop':'phone')+'.png',animations:'disabled'})
  }
  await a.fill('#loginEmail','tester@example.test')
  await a.click('#email button')
  await a.waitForSelector('#loginStatus:has-text("inbox")')
  assert.ok(emailLink)
  await b.goto(emailLink)
  await b.waitForSelector('#signIn')
  await a.goto(emailLink)
  await a.waitForSelector('#profile[title^="Player_"]')
  const name=await a.getAttribute('#profile','title')
  await a.reload()
  await a.waitForSelector('#profile[title^="Player_"]')
  await a.click('#profile')
  await a.click('#accountLogin')
  await a.click('#google')
  await a.waitForSelector('#profile[title^="Player_"]')
  assert.equal(await a.getAttribute('#profile','title'),name)
  await b.click('#signIn')
  await b.click('#google')
  await b.waitForSelector('#profile[title^="Player_"]')
  assert.equal(await b.getAttribute('#profile','title'),name)
  await a.click('#profile')
  await a.click('#revoke')
  await b.waitForSelector('#signIn')
  await a.click('#profile')
  await a.click('#logout')
  await a.waitForSelector('#signIn')
  await a.click('#signIn')
  await a.click('#discord')
  await a.waitForSelector('#profile[title^="Player_"]')
  assert.notEqual(await a.getAttribute('#profile','title'),name)
  assert.deepEqual(errors,[])
  console.log('Passwordless email, browser binding, Google linking, session restore, revocation, logout and Discord passed')
}finally{
  await browser?.close()
  server.kill()
  provider.close()
}
