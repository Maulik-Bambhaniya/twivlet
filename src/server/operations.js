import {TOTP,Secret} from 'otpauth'
import {randomBytes,randomUUID,scrypt,timingSafeEqual} from 'node:crypto'
import {promisify} from 'node:util'
import {readFileSync} from 'node:fs'
import {games} from '../shared/arcade.js'
import {secureFlag,windowLimit} from './limits.js'
const derive=promisify(scrypt)
const roles=['owner','moderator']
const defaults={online:true,privateRooms:true,reactions:true,capacity:50,timePercent:100,rpPercent:100,initialBand:50,
  announcement:'',kinds:Object.keys(games)}
const check=(ok,message='Invalid request')=>{if(!ok)throw new Error(message)}
export function validate(data){
  const {online,privateRooms,reactions,capacity,timePercent,rpPercent,initialBand,announcement,kinds}=data
  check([online,privateRooms,reactions].every(v=>typeof v==='boolean'))
  for(const [n,min,max] of [[capacity,1,500],[timePercent,75,150],[rpPercent,50,100],[initialBand,0,100]])
    check(Number.isInteger(n)&&n>=min&&n<=max,'Setting outside the allowed range')
  check(typeof announcement==='string'&&announcement.length<=160)
  check(Array.isArray(kinds)&&kinds.length&&kinds.length<=8&&new Set(kinds).size===kinds.length&&kinds.every(k=>typeof k==='string'&&Object.hasOwn(games,k)),'Choose one or more games')
  return {online,privateRooms,reactions,capacity,timePercent,rpPercent,initialBand,announcement,kinds}
}
export function opsSchema(db){
  db.exec(`CREATE TABLE IF NOT EXISTS operators(role TEXT PRIMARY KEY,salt TEXT,digest BLOB,secret TEXT,lastStep INTEGER DEFAULT -1);
  CREATE TABLE IF NOT EXISTS revisions(version INTEGER PRIMARY KEY,at INTEGER,settings TEXT);
  CREATE TABLE IF NOT EXISTS audit(at INTEGER,role TEXT,action TEXT,target TEXT,reason TEXT,request TEXT UNIQUE);
  CREATE TABLE IF NOT EXISTS inbox(at INTEGER,player TEXT,category TEXT,body TEXT);
  CREATE TABLE IF NOT EXISTS reviews(kind TEXT,item INTEGER,decision TEXT,PRIMARY KEY(kind,item));
  CREATE TABLE IF NOT EXISTS warnings(player TEXT PRIMARY KEY,body TEXT);
  CREATE TABLE IF NOT EXISTS devices(match TEXT,seat INTEGER,kind TEXT,PRIMARY KEY(match,seat));
  CREATE TABLE IF NOT EXISTS puzzles(match TEXT PRIMARY KEY,boards TEXT);`)
  db.prepare('INSERT OR IGNORE INTO revisions VALUES (1,?,?)').run(Date.now(),JSON.stringify(defaults))
}
export async function enroll(db,role,{rotate=false}={}){
  check(roles.includes(role),'Use owner or moderator')
  opsSchema(db)
  const current=db.prepare('SELECT salt FROM operators WHERE role=?').get(role)
  if(rotate)check(current,'Role has not been enrolled yet')
  else check(!current,'Role already enrolled. Use --rotate only to replace the password and authenticator.')
  const password=randomBytes(24).toString('base64url'),salt=randomBytes(16).toString('hex')
  const secret=new Secret({size:20}).base32
  const digest=await derive(password,salt,64)
  if(rotate){
    check(db.prepare('UPDATE operators SET salt=?,digest=?,secret=?,lastStep=-1 WHERE role=? AND salt=?')
      .run(salt,digest,secret,role,current.salt).changes,'Credentials changed during rotation')
  }else db.prepare('INSERT INTO operators(role,salt,digest,secret) VALUES (?,?,?,?)').run(role,salt,digest,secret)
  return {password,secret}
}
export function usage(count,limit){
  const percent=Math.floor(100*count/limit)
  const threshold=[50,70,80,90,95,100].filter(n=>percent>=n).at(-1)??0
  return {count,limit,percent,threshold}
}
export function operations(db,stats){
  opsSchema(db)
  const sessions=new Map(),attempts=windowLimit(8)
  let live
  function revision(version){
    const row=version==null?db.prepare('SELECT * FROM revisions ORDER BY version DESC LIMIT 1').get():
      db.prepare('SELECT * FROM revisions WHERE version=?').get(version)
    check(row,'Revision missing')
    return {version:row.version,...validate(JSON.parse(row.settings))}
  }
  let rules=revision()
  const player=key=>db.prepare('SELECT g.id,g.name,g.rp,g.skill,a.player IS NOT NULL AS member FROM guests g LEFT JOIN accounts a ON a.player=g.id WHERE g.rowid=?').get(key)
  const getStatus=()=>usage(live?.counts().matches??0,rules.capacity)
  function dashboard(role){
    const status=getStatus()
    return {role,rules,status,counts:live?.counts(),uptime:Math.floor(process.uptime()),
      size:db.prepare('SELECT page_count*page_size AS bytes FROM pragma_page_count(),pragma_page_size()').get().bytes,
      revisions:db.prepare('SELECT version,at FROM revisions ORDER BY version DESC LIMIT 25').all(),
      network:db.prepare(`SELECT r.rowid item,r.at,g.rowid player,g.name,r.match,'Shared network' category,
        'Unrated ' || r.reason || '. Review both players before taking action.' body
        FROM network_reviews r JOIN guests g ON r.player=g.id
        WHERE NOT EXISTS(SELECT 1 FROM reviews WHERE kind='network' AND item=r.rowid) ORDER BY r.at DESC LIMIT 50`).all(),
      report:db.prepare(`SELECT r.rowid item,r.created at,g.rowid player,g.name,r.match FROM reports r JOIN guests g ON r.other=g.id
        WHERE NOT EXISTS(SELECT 1 FROM reviews WHERE kind='report' AND item=r.rowid) ORDER BY r.created DESC LIMIT 50`).all(),
      inbox:db.prepare(`SELECT r.rowid item,r.at,g.rowid player,g.name,r.body,r.category FROM inbox r JOIN guests g ON g.id=r.player
        WHERE NOT EXISTS(SELECT 1 FROM reviews WHERE kind='inbox' AND item=r.rowid) ORDER BY r.at DESC LIMIT 50`).all(),
      audit:db.prepare('SELECT at,role,action,target,reason FROM audit ORDER BY rowid DESC LIMIT 30').all(),
      metrics:db.prepare(`SELECT coalesce(d.kind,'Unknown') device,json_extract(h.value,'$.label') level,
        count(*) rounds,round(100*avg(1.0*json_extract(h.value,'$.scores['||e.seat||']')/json_extract(h.value,'$.max')),1) pct
        FROM entries e JOIN results r ON r.id=e.match LEFT JOIN devices d ON d.match=e.match AND d.seat=e.seat,
        json_each(r.summary,'$[0].history') h WHERE e.mode='Rated' AND e.played>?
        GROUP BY device,level`).all(Date.now()-7*86400000),
      growth:db.prepare('SELECT count(*) players,sum(joined>?) recent FROM player_info').get(Date.now()-7*86400000)}
  }
  function execute(role,input){
    const {action,reason,request}=input
    check(roles.includes(role),'Access denied')
    if(['publish','rollback','correct'].includes(action))check(role==='owner','Owner only')
    if(action==='status')return dashboard(role)
    if(action==='lookup'){
      check(typeof input.name==='string'&&input.name.trim().length>=2,'Enter at least two characters')
      return db.prepare(`SELECT g.rowid player,g.name,g.rp,i.suspended FROM guests g JOIN player_info i ON i.player=g.id
        WHERE instr(lower(g.name),lower(?))>0 ORDER BY g.name LIMIT 25`).all(input.name.trim())
    }
    if(action==='match'){
      const record=db.prepare('SELECT summary FROM results WHERE id=?').get(input.match)
      check(record,'No saved match')
      const {names,history,total,reason,winner,version}=JSON.parse(record.summary)[0]
      const boards=db.prepare('SELECT boards FROM puzzles WHERE match=?').get(input.match)
      return {names,history,total,reason,winner,version,boards:boards&&JSON.parse(boards.boards)}
    }
    if(action==='preview')return validate(input.settings)
    check(typeof reason==='string'&&reason.trim().length>=4&&reason.length<=240,'Give a reason (4–240 characters)')
    check(typeof request==='string'&&/^[a-f0-9-]{36}$/.test(request))
    check(!db.prepare('SELECT 1 FROM audit WHERE request=?').get(request),'Already applied')
    let target='',refresh
    db.exec('BEGIN IMMEDIATE')
    try{
      if(action==='publish'||action==='rollback'){
        check(input.version===rules.version,'Rules changed. Refresh and review.')
        const config=validate(action==='publish'?input.settings:revision(input.restore))
        db.prepare('INSERT INTO revisions(at,settings) VALUES (?,?)').run(Date.now(),JSON.stringify(config))
        target='v'+(rules.version+1)+(action==='rollback'?' from v'+input.restore:'')
      }else if(action==='resolve'){
        check(['report','inbox','network'].includes(input.kind)&&Number.isSafeInteger(input.item))
        const table={report:'reports',inbox:'inbox',network:'network_reviews'}[input.kind]
        check(db.prepare('SELECT 1 FROM '+table+' WHERE rowid=?').get(input.item))
        db.prepare('INSERT INTO reviews VALUES (?,?,?)').run(input.kind,input.item,reason)
        target=input.kind+' #'+input.item
      }else{
        check(Number.isSafeInteger(input.player))
        const p=player(input.player)
        check(p,'Player not found')
        target='#'+input.player+' '+p.name
        refresh=p.id
        if(action==='warn')db.prepare('INSERT OR REPLACE INTO warnings VALUES (?,?)').run(p.id,reason)
        else if(action==='suspend'||action==='restore'){
          db.prepare('UPDATE player_info SET suspended=? WHERE player=?').run(Number(action==='suspend'),p.id)
        }else if(action==='correct'){
          check(!live?.busy(p.id),'Wait until this player is back in the lobby')
          const delta=input.delta
          check(Number.isInteger(delta)&&Math.abs(delta)<=50&&delta!==0&&p.rp+delta>=0,'Choose a valid correction up to 50 RP')
          db.prepare('UPDATE guests SET rp=rp+?,skill=max(0,skill+?) WHERE id=?').run(delta,delta,p.id)
          db.prepare("INSERT INTO entries VALUES (?,?,0,?,'Adjustment',?,'Adjustment',0,?,?,0)").run(p.id,randomUUID(),Date.now(),p.member,delta,p.rp+delta)
          target+=' '+(delta>0?'+':'')+delta+' RP'
        }else throw Error('Unknown operation')
      }
      db.prepare('INSERT INTO audit VALUES (?,?,?,?,?,?)').run(Date.now(),role,action,target,reason,request)
      db.exec('COMMIT')
    }catch(e){db.exec('ROLLBACK');throw e}
    rules=revision()
    stats.clear()
    live?.notify(refresh)
    return dashboard(role)
  }
  async function login({role,password,code},network){
    const now=Date.now()
    check(roles.includes(role),'Sign-in failed')
    check(!attempts(role+':'+network,now),'Wait before trying again')
    const row=db.prepare('SELECT * FROM operators WHERE role=?').get(role)
    check(row&&typeof password==='string'&&/^\d{6}$/.test(code),'Sign-in failed')
    const digest=await derive(password,row.salt,64)
    const totp=new TOTP({secret:Secret.fromBase32(row.secret)})
    const drift=totp.validate({token:code,window:1,timestamp:now})
    check(timingSafeEqual(row.digest,digest)&&drift!==null,'Sign-in failed')
    const step=Math.floor(now/30000)+drift
    check(db.prepare('UPDATE operators SET lastStep=? WHERE role=? AND lastStep<? AND salt=?').run(step,role,step,row.salt).changes,'Use a fresh code')
    const token=randomUUID()
    sessions.set(token,{role,at:now,salt:row.salt})
    db.prepare('INSERT INTO audit VALUES (?,?,?,?,?,?)').run(now,role,'login','','MFA',randomUUID())
    return token
  }
  async function route(req,res){
    if(req.socket.localAddress!=='127.0.0.1')return res.writeHead(404).end()
    res.setHeader('Content-Security-Policy',"default-src 'self'; frame-ancestors 'none'; base-uri 'none'")
    if(req.url==='/admin'||req.url==='/admin.js'){
      const js=req.url.endsWith('.js')
      return res.writeHead(200,{'Content-Type':js?'text/javascript':'text/html; charset=utf-8'}).end(readFileSync(new URL(js?'../admin/admin.js':'../admin/admin.html',import.meta.url)))
    }
    if(req.url!=='/admin/api'||req.method!=='POST'||req.headers.origin!=='http://'+req.headers.host)return res.writeHead(403).end()
    const cookie=req.headers.cookie?.match(/(?:^|; *)operator=([a-f0-9-]+)/)?.[1]
    res.setHeader('Content-Type','application/json')
    try{
      let body=''
      req.setEncoding('utf8')
      for await(const chunk of req){body+=chunk;check(body.length<=6000)}
      const data=JSON.parse(body)
      for(const [key,s] of sessions)if(Date.now()-s.at>=1800000)sessions.delete(key)
      let session=sessions.get(cookie)
      if(session&&db.prepare('SELECT salt FROM operators WHERE role=?').get(session.role)?.salt!==session.salt){
        sessions.delete(cookie)
        session=null
      }
      if(data.action==='login'){
        const token=await login(data,req.network)
        sessions.delete(cookie)
        res.setHeader('Set-Cookie','operator='+token+'; Path=/admin; HttpOnly; SameSite=Strict; Max-Age=1800'+secureFlag(req))
        session=sessions.get(token)
        data.action='status'
      }
      if(!session)return res.writeHead(401).end('{}')
      if(data.action==='logout'){sessions.delete(cookie);return res.end('{}')}
      if(!['status','lookup','match','preview'].includes(data.action)&&Date.now()-session.at>300000)
        return res.writeHead(401).end('{}')
      res.end(JSON.stringify(execute(session.role,data)))
    }catch(e){res.writeHead(400).end(JSON.stringify({error:e.code||e instanceof TypeError?'Request rejected':e.message}))}
  }
  return {route,execute,attach:value=>{live=value},rules:()=>rules,status:getStatus}
}
