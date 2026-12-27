import {randomUUID} from 'node:crypto'
import {createClient} from '@supabase/supabase-js'
import {readFileSync,watchFile} from 'node:fs'
import {parseEnv} from 'node:util'
import {secureFlag,windowLimit} from './limits.js'

const envFile=new URL('../../.env',import.meta.url)
const pending=new Map()
const loginPlayer=windowLimit(5),loginNetwork=windowLimit(30)
// Cookies share a host across ports. Keep beta guest identities independent.
const cookieName=process.env.TWIVLET_BETA==='1'?'twivlet_beta':'twivlet'
const sessionPattern=new RegExp('(?:^|; *)'+cookieName+'=([a-f0-9-]+)')
export const sessionToken=headers=>headers.cookie?.match(sessionPattern)?.[1]
const ttl=15*60*1000
let site,key,providers=[],revision=0
let discovery
export let configured=false
function configure(settings={}){
  site=process.env.SUPABASE_URL??settings.SUPABASE_URL
  key=process.env.SUPABASE_PUBLISHABLE_KEY??settings.SUPABASE_PUBLISHABLE_KEY
  const enabled=(process.env.TWIVLET_AUTH_PROVIDERS??settings.TWIVLET_AUTH_PROVIDERS??'email,google,discord').split(',').map(s=>s.trim())
  providers=['google','discord','email'].filter(p=>enabled.includes(p))
  configured=!!(site&&key&&providers.length&&
    /^https:\/\/[a-z0-9.-]+\/?$|^http:\/\/127\.0\.0\.1:\d+\/?$/i.test(site)&&
    /^sb_publishable_[\w-]+$/.test(key))
  revision++
  discovery=null
  pending.clear()
}
function loadSettings(){
  try{configure(parseEnv(readFileSync(envFile,'utf8')))}
  catch{configure()}
}
// Load only auth settings. Never inject unrelated .env values into the server.
if(process.env.TWIVLET_BETA!=='1'){
  if(process.env.SUPABASE_URL!=null&&process.env.SUPABASE_PUBLISHABLE_KEY!=null)configure()
  else{
    loadSettings()
    watchFile(envFile,{persistent:false,interval:1000},loadSettings)
  }
}
export function loginMethods(req){
  return authAllowed(req)?providers:[]
}
// OAuth URL creation is local to the SDK. Verify provider availability before
// sending players away from Twivlet. Keep discovery off the game startup path.
function socialMethods(){
  if(!discovery||Date.now()>=discovery.until){
    const request=fetch(new URL('/auth/v1/settings',site),{
      headers:{apikey:key},redirect:'error',signal:AbortSignal.timeout(5000)
    }).then(async response=>{
      if(!response.ok)return []
      const {external}=await response.json()
      return providers.filter(p=>p!=='email'&&external?.[p]===true)
    }).catch(()=>[])
    discovery={request,until:Date.now()+15000}
  }
  return discovery.request
}
export function accountTables(db){
  db.exec(`CREATE TABLE IF NOT EXISTS accounts(subject TEXT PRIMARY KEY,player TEXT UNIQUE,renamed INTEGER DEFAULT 0);
    CREATE TABLE IF NOT EXISTS linked(subject TEXT PRIMARY KEY,player TEXT);
    CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY,player TEXT,expires INTEGER);
    CREATE TABLE IF NOT EXISTS preferences(player TEXT PRIMARY KEY,avatar INTEGER,muted INTEGER DEFAULT 0,prompted INTEGER DEFAULT 0);
    CREATE TABLE IF NOT EXISTS blocks(player TEXT,other TEXT,PRIMARY KEY(player,other));
    CREATE TABLE IF NOT EXISTS reports(player TEXT,other TEXT,match TEXT,created INTEGER,PRIMARY KEY(player,match));
    CREATE TABLE IF NOT EXISTS quits(player TEXT,created INTEGER);
    CREATE INDEX IF NOT EXISTS quits_recent ON quits(player,created)`)
}
const lookups=new WeakMap()
export function identity(db,token){
  if(!token)return
  if(!lookups.has(db))lookups.set(db,db.prepare(`SELECT player FROM sessions WHERE token=? AND expires>?
    UNION ALL SELECT id FROM guests WHERE id=? AND NOT EXISTS(SELECT 1 FROM accounts WHERE player=guests.id)
    LIMIT 1`))
  return lookups.get(db).get(token,Date.now(),token)?.player
}
export function register(db,subject,id,link=false,previous){
  db.exec('BEGIN IMMEDIATE')
  try{
    const token=issueSession(db,subject,id,link)
    if(previous)db.prepare('DELETE FROM sessions WHERE token=? AND player=?').run(previous,id)
    db.exec('COMMIT')
    return token
  }catch(error){
    db.exec('ROLLBACK')
    throw error
  }
}
function issueSession(db,subject,id,link){
  const existing=db.prepare('SELECT player FROM accounts WHERE subject=? UNION SELECT player FROM linked WHERE subject=?').get(subject,subject)
  const player=existing?.player??id
  if(link){
    if(!db.prepare('SELECT 1 FROM accounts WHERE player=?').get(id)||player!==id)
      throw Error('Cannot merge accounts')
    if(!existing)db.prepare('INSERT INTO linked VALUES (?,?)').run(subject,id)
  }else if(!existing){
    if(db.prepare('SELECT 1 FROM accounts WHERE player=?').get(id)) throw Error('Already linked')
    const name='Player_'+randomUUID().slice(0,8)
    db.prepare('INSERT INTO accounts(subject,player) VALUES (?,?)').run(subject,id)
    db.prepare('UPDATE guests SET name=? WHERE id=?').run(name,id)
  }
  db.prepare('DELETE FROM sessions WHERE expires<=?').run(Date.now())
  const token=randomUUID()
  db.prepare('INSERT INTO sessions VALUES (?,?,?)').run(token,player,Date.now()+30*86400000)
  return token
}
export function cookie(token,member=false,req){
  return cookieName+'='+token+'; HttpOnly; SameSite=Lax; Path=/; Max-Age='+(token?(member?2592000:31536000):0)+secureFlag(req)
}
export function authAllowed(req){
  return configured&&req.socket.localAddress==='127.0.0.1'
}
function providerClient(flow){
  const storage={
    getItem:k=>flow.data.get(k)??null,
    setItem:(k,v)=>flow.data.set(k,v),
    removeItem:k=>flow.data.delete(k)
  }
  return createClient(site,key,{auth:{flowType:'pkce',storage,detectSessionInUrl:false,autoRefreshToken:false}})
}
export async function auth(req,res,db,id,busy,invalidate){
  const url=new URL(req.url,'http://'+req.headers.host)
  const returning=url.pathname==='/auth/return'
  const session=sessionToken(req.headers)
  const back=status=>res.writeHead(303,{Location:'/#auth-'+status}).end()
  const fail=(message='Could not start sign-in. Please try again.',status=400)=>
    returning?back('failed'):res.writeHead(status,{'Content-Type':'text/plain; charset=utf-8'}).end(message)
  if(!authAllowed(req)||!id)return fail('Sign-in is unavailable on this server.',403)
  if(busy(id))return fail('Return to the lobby before signing in.',409)
  for(const [k,v] of pending)if(Date.now()-v.at>ttl)pending.delete(k)
  const started=revision
  const current=()=>started===revision&&identity(db,session)===id&&!busy(id)
  try{
    if(url.pathname==='/auth/methods'&&req.method==='GET'){
      const methods=await socialMethods()
      return res.writeHead(200,{'Content-Type':'application/json'}).end(JSON.stringify(current()?methods:[]))
    }
    if(returning){
      const flow=pending.get(session)
      const code=url.searchParams.get('code')
      if(!flow||flow.id!==id||req.method!=='GET'||!code)return fail()
      pending.delete(session)
      const client=providerClient(flow)
      const {data,error}=await client.auth.exchangeCodeForSession(code)
      if(error||!data.user?.id||!data.user.email_confirmed_at||!current()||Date.now()-flow.at>ttl)return fail()
      const token=register(db,data.user.id,id,flow.link,session)
      res.setHeader('Set-Cookie',cookie(token,true,req))
      back(flow.link?'linked':'signed-in')
      invalidate(id,session)
      return
    }
    if(req.method!=='POST'||req.headers.origin!==url.origin)return fail('Invalid request.',403)
    const provider=url.pathname.slice('/auth/'.length)
    if(!providers.includes(provider))return fail('That sign-in method is unavailable.',404)
    const link=!!db.prepare('SELECT 1 FROM accounts WHERE player=?').get(id)
    if(link!==(url.searchParams.get('link')==='1'))return fail('Reload your profile first.',409)
    if(loginPlayer(id)||loginNetwork(req.network))
      return fail('Too many requests. Wait a minute and try again.',429)
    const flow={id,data:new Map(),at:Date.now(),link}
    const client=providerClient(flow)
    const redirectTo=url.origin+'/auth/return'
    if(provider==='email'){
      let email=''
      req.setEncoding('utf8')
      for await(const chunk of req){email+=chunk;if(email.length>254)return fail('Email address too long.')}
      email=email.trim()
      if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))return fail('Enter a valid email address.')
      if(!current())return fail()
      const {error}=await client.auth.signInWithOtp({email,options:{emailRedirectTo:redirectTo}})
      if(error)return fail(error.status===429?'Email limit reached. Wait before requesting another link.':'Email delivery failed. Check your address or try another sign-in method.',error.status===429?429:400)
      if(!current())return fail()
      pending.set(session,flow)
      return res.end('Check your inbox. Open the latest link in this browser within 15 minutes.')
    }
    if(!(await socialMethods()).includes(provider)||!current())return fail('This provider is currently unavailable.',503)
    const {data,error}=await client.auth.signInWithOAuth({provider,options:{redirectTo,skipBrowserRedirect:true}})
    if(error||!data.url||new URL(data.url).origin!==new URL(site).origin||!current())return fail()
    pending.set(session,flow)
    res.end(data.url)
  }catch{return fail()}
}
