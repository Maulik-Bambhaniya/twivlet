import {randomUUID} from 'node:crypto'
import {createClient} from '@supabase/supabase-js'

const pending=new Map()
// Cookies share a host across ports. Keep beta guest identities independent.
const cookieName=process.env.TWIVLET_BETA==='1'?'twivlet_beta':'twivlet'
const sessionPattern=new RegExp('(?:^|; *)'+cookieName+'=([a-f0-9-]+)')
export const sessionToken=headers=>headers.cookie?.match(sessionPattern)?.[1]
const ttl=15*60*1000
const site=process.env.SUPABASE_URL
const key=process.env.SUPABASE_PUBLISHABLE_KEY
export const configured=!!(site&&key)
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
export function register(db,subject,id,link=false){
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
  const token=randomUUID()
  db.prepare('INSERT INTO sessions VALUES (?,?,?)').run(token,player,Date.now()+30*86400000)
  return token
}
export function cookie(token){
  return cookieName+'='+token+'; HttpOnly; SameSite=Lax; Path=/; Max-Age='+(token?31536000:0)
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
  const fail=()=>res.writeHead(400).end('Sign-in unavailable or expired. Return to the lobby and try again.')
  if(!authAllowed(req)||!id||busy(id))return fail()
  for(const [k,v] of pending) if(Date.now()-v.at>ttl)pending.delete(k)
  try{
    if(url.pathname==='/auth/return'){
      const flow=pending.get(id)
      if(!flow||req.method!=='GET')return fail()
      pending.delete(id)
      const client=providerClient(flow)
      const {data,error}=await client.auth.exchangeCodeForSession(url.searchParams.get('code')??'')
      if(error||!data.user?.id||!data.user.email_confirmed_at||busy(id))return fail()
      const token=register(db,data.user.id,id,flow.link)
      invalidate(id)
      return res.writeHead(303,{'Set-Cookie':cookie(token),Location:'/'}).end()
    }
    if(req.method!=='POST'||req.headers.origin!==url.origin)return fail()
    const link=!!db.prepare('SELECT 1 FROM accounts WHERE player=?').get(id)
    if(link!==(url.searchParams.get('link')==='1'))return fail()
    const provider=url.pathname.split('/')[2]
    if(!['discord','google','email'].includes(provider))return fail()
    const flow={data:new Map(),at:Date.now(),link}
    const client=providerClient(flow)
    const redirectTo=url.origin+'/auth/return'
    if(provider==='email'){
      let email=''
      for await(const chunk of req){email+=chunk;if(email.length>254)return fail()}
      const {error}=await client.auth.signInWithOtp({email,options:{emailRedirectTo:redirectTo}})
      if(error)return fail()
      pending.set(id,flow)
      return res.end('Check your email and open the link in this browser.')
    }
    const {data,error}=await client.auth.signInWithOAuth({provider,options:{redirectTo,skipBrowserRedirect:true}})
    if(error||!data.url)return fail()
    pending.set(id,flow)
    res.end(data.url)
  }catch{return fail()}
}
