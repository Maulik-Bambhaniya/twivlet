import {statistics} from './records.js'
import {operations} from './operations.js'
import QRCode from 'qrcode'
import {multiplayer} from './multiplayer.js'
import {accountTables,auth,loginMethods,cookie,identity,sessionToken} from './accounts.js'
import { createServer } from 'node:http'
import { BlockList } from 'node:net'
import { networkInterfaces } from 'node:os'
import { readFileSync } from 'node:fs'
import {gzipSync} from 'node:zlib'
import {WebSocketServer} from 'ws'
import { createHash,randomUUID } from 'node:crypto'
import {openDatabase} from './database.js'
import {networkKey,protections,tokenBucket} from './limits.js'

const limits=protections()
function throttled(res,seconds){
  return res.writeHead(429,{'Retry-After':String(seconds),'Content-Type':'text/plain; charset=utf-8'})
    .end('Too many requests. Try again in '+seconds+' seconds.')
}
const db=openDatabase()
db.exec(`CREATE TABLE IF NOT EXISTS guests(id TEXT PRIMARY KEY,name TEXT,rp INTEGER,skill INTEGER,used INTEGER);
CREATE TABLE IF NOT EXISTS results(id TEXT PRIMARY KEY,summary TEXT);
CREATE TABLE IF NOT EXISTS latest(guest TEXT PRIMARY KEY,match TEXT,seat INTEGER)`)
accountTables(db)
const playerQuery=db.prepare(`SELECT g.*,a.player IS NOT NULL AS registered,a.renamed,p.avatar,p.muted,p.prompted
  FROM guests g LEFT JOIN accounts a ON a.player=g.id LEFT JOIN preferences p ON p.player=g.id WHERE g.id=?`)
const guest=id=>playerQuery.get(id)
const latestQuery=db.prepare('SELECT summary,seat FROM latest JOIN results ON latest.match=results.id WHERE guest=?')
function lastResult(id) {
  const row=latestQuery.get(id)
  return row && JSON.parse(row.summary)[row.seat]
}

const stats=statistics(db)
const ops=operations(db,stats)
const save=stats.save
const live=multiplayer(db,guest,lastResult,save,ops)
ops.attach(live)
const {handle:command,connect,streams,busy,parties,invalidate}=live
// Serve only the listed browser assets. Admin files stay on the loopback-only route.
const files={
  '/':['../client/index.html','text/html'],
  '/offline.html':['../client/offline.html','text/html'],
  '/style.css':['../client/styles/style.css','text/css'],
  '/theme.css':['../client/styles/theme.css','text/css'],
  '/polish.css':['../client/styles/polish.css','text/css'],
  '/nunito.woff2':['../../node_modules/@fontsource-variable/nunito/files/nunito-latin-wght-normal.woff2','font/woff2'],
  '/sw.js':['../../public/sw.js','text/javascript'],
  '/manifest.webmanifest':['../../public/manifest.webmanifest','application/manifest+json'],
  '/favicon.png':['../../public/icons/favicon.png','image/png'],
  '/icon-192.png':['../../public/icons/icon-192.png','image/png'],
  '/icon-512.png':['../../public/icons/icon-512.png','image/png']
}
for(const name of ['app','play','social','insights','preferences','offline','art','arena','runner','avatars'])
  files['/'+name+'.js']=['../client/'+name+'.js','text/javascript']
for(const name of ['arcade','rank','pulse']){
  files['/shared/'+name+'.js']=['../shared/'+name+'.js','text/javascript']
  // Previous app versions may still request the old module URLs.
  files['/'+name+'.js']=files['/shared/'+name+'.js']
}
const assets=new Map(Object.entries(files).map(([path,[file,type]])=>{
  const body=readFileSync(new URL(file,import.meta.url))
  const etag='W/"'+createHash('sha256').update(body).digest('base64url')+'"'
  return [path,{body,type,etag,gzip:type==='image/png'||type==='font/woff2'?null:gzipSync(body)}]
}))
function asset(url,req,res){
  const {body,type,gzip,etag}=assets.get(url)
  if(url!=='/'){
    res.setHeader('Cache-Control','public, no-cache')
    res.setHeader('ETag',etag)
    res.setHeader('Vary','Accept-Encoding')
    if(req.headers['if-none-match']===etag)return res.writeHead(304).end()
  }
  const compress=gzip && /(?:^|,)\s*gzip\s*(?:,|$)/i.test(req.headers['accept-encoding']||'')
  const bytes=compress?gzip:body
  if(compress)res.setHeader('Content-Encoding','gzip')
  res.writeHead(200,{'Content-Type':type,'Content-Length':bytes.length,'Vary':'Accept-Encoding'}).end(bytes)
}
const preference=db.prepare('INSERT OR IGNORE INTO preferences(player,avatar) VALUES (?,?)')
const deviceQuery=db.prepare('SELECT device FROM player_info WHERE player=?')
function subscribe(req,stream,id,token){
  stream.network=req.network
  preference.run(id,parseInt(id.slice(0,4),16)%6)
  const {device}=deviceQuery.get(id)
  const base='http://'+(lan??req.socket.localAddress)+':'+req.socket.localPort
  const methods=loginMethods(req)
  stream.deliver('config',{device,base,auth:methods.length>0,methods,online:streams.size+Number(!streams.has(id))})
  connect(id,stream,token,/Android|iPhone|iPad|Mobile/i.test(req.headers['user-agent']??'')?'Mobile':'Desktop')
}
async function handle(req,res) {
  const url=/^\/@[a-zA-Z0-9_]{3,16}$/.test(req.url)?'/':req.url
  res.setHeader('Cache-Control','no-store')
  res.setHeader('Referrer-Policy','no-referrer')
  if(req.headers.host!==req.socket.localAddress+':'+req.socket.localPort)
    return res.writeHead(403).end()
  res.setHeader('X-Content-Type-Options','nosniff')
  if(url.startsWith('/admin'))return ops.route(req,res)
  if(url==='/'||url==='/offline.html'||url==='/sw.js'){
    const ws=req.socket.encrypted?'wss':'ws'
    res.setHeader('Content-Security-Policy',[
      "default-src 'self'","script-src 'self'","style-src 'self'","style-src-attr 'unsafe-inline'",
      "img-src 'self' data: blob:","object-src 'none'","frame-ancestors 'none'","base-uri 'none'",
      "form-action 'self'","connect-src 'self' "+ws+'://'+req.headers.host
    ].join('; '))
  }
  if(url!=='/'&&Object.hasOwn(files,url))return asset(url,req,res)
  const token=sessionToken(req.headers)
  let id=identity(db,token)
  if(url==='/'&&!id){
    if(req.method==='HEAD')return asset(url,req,res)
    if(req.method!=='GET')return res.writeHead(405).end()
    const retry=limits.guest(req.network)
    if(retry)return throttled(res,retry)
    id=randomUUID()
    db.prepare('INSERT INTO guests VALUES (?,?,100,100,0)').run(id,'Guest '+randomUUID().slice(0,5).toUpperCase())
    res.setHeader('Set-Cookie',cookie(id,false,req))
  }
  if(url==='/')return asset(url,req,res)
  if(url.startsWith('/auth/'))return auth(req,res,db,id,busy,invalidate)
  if(!id)return res.writeHead(401).end()
  if(req.method==='GET'&&url.startsWith('/data/')){
    const endpoint=new URL(url,'http://'+req.headers.host)
    const params=endpoint.searchParams
    let data
    if(endpoint.pathname==='/data/leaders')
      data=stats.leaders(id,params.get('sort'),(params.get('q')??'').slice(0,16),params.get('page'))
    if(endpoint.pathname==='/data/profile')data=stats.profile(id,params.get('name'))
    if(!data)return res.writeHead(404).end()
    return res.writeHead(200,{'Content-Type':'application/json'}).end(JSON.stringify(data))
  }
  const base='http://'+(lan??req.socket.localAddress)+':'+req.socket.localPort
  if(url.startsWith('/qr?')){
    const p=parties.seats.get(id)
    if(!p)return res.writeHead(404).end()
    const svg=await QRCode.toString(base+'/#room='+p.code,{type:'svg',margin:2})
    return res.writeHead(200,{'Content-Type':'image/svg+xml'}).end(svg)
  }
  if(url==='/events') {
    res.writeHead(200,{'Content-Type':'text/event-stream','X-Accel-Buffering':'no'})
    res.deliver=(type,value)=>res.write('event: '+type+'\ndata: '+JSON.stringify(value)+'\n\n')
    return subscribe(req,res,id,token)
  }
  if(req.method!=='POST'||req.headers.origin!=='http://'+req.headers.host||!streams.has(id))
    return res.writeHead(403).end()
  if(['/feedback/feedback','/feedback/appeal'].includes(url)){
    let message=''
    req.setEncoding('utf8')
    for await(const chunk of req){message+=chunk;if(message.length>500)return res.writeHead(400).end('Message too long.')}
    if(!message.trim())return res.writeHead(400).end('Please write a message.')
    if(db.prepare('SELECT count(*) AS n FROM inbox WHERE player=? AND at>?').get(id,Date.now()-60000).n>=3)
      return res.writeHead(429).end('Wait a minute before submitting again.')
    db.prepare('INSERT INTO inbox VALUES (?,?,?,?)').run(Date.now(),id,url.split('/')[2],message.trim())
    return res.end('Saved for the local server operator.')
  }
  if(url.startsWith('/privacy/'))return res.writeHead(stats.privacy(id,url.slice(9))?204:403).end()
  if(url==='/logout'||url==='/revoke'){
    if(busy(id))return res.writeHead(409).end('Finish your current game first.')
    if(url==='/revoke'){
      db.prepare('DELETE FROM sessions WHERE player=? AND token<>?').run(id,token)
      invalidate(id,undefined,token)
    }else{
      db.prepare('DELETE FROM sessions WHERE token=?').run(token)
      res.setHeader('Set-Cookie',cookie('',false,req))
      invalidate(id,token)
    }
    return res.writeHead(204).end()
  }
  const parts=url.slice(1).split('/')
  const retry=limits.check(parts[0],id,req.network)
  if(retry)return throttled(res,retry)
  const error=command(id,...parts)
  if(error)return res.writeHead(409).end(error)
  res.writeHead(204).end()
}
const lan=process.argv[2]
const subnet=new BlockList()
if(lan) {
  const adapter=Object.values(networkInterfaces()).flat().find(a=>a.address===lan && a.family==='IPv4')
  if(!adapter?.cidr || !/^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(lan))
    throw Error('Choose a private IPv4 address assigned to this PC')
  subnet.addSubnet(lan,Number(adapter.cidr.split('/')[1]))
}
const sockets=new WebSocketServer({noServer:true,maxPayload:128,perMessageDeflate:false})
setInterval(()=>{
  for(const ws of sockets.clients){
    if(ws.awaitingPong)ws.terminate()
    else if(ws.readyState===ws.OPEN){
      ws.awaitingPong=true
      ws.ping()
    }
  }
},5000).unref()
function listener(local,addressOf){
  const allowed=socket=>local||subnet.check(socket.remoteAddress)
  const http=createServer((req,res)=>{
    if(!allowed(req.socket))return res.writeHead(403).end()
    if(!Object.hasOwn(files,req.url)||req.url==='/')req.network=networkKey(addressOf(req))
    return handle(req,res)
  })
  http.on('upgrade',(req,socket,head)=>{
    const host=socket.localAddress+':'+socket.localPort
    if(!allowed(socket)||req.url!=='/live'||req.headers.host!==host||
      req.headers.origin!=='http://'+host)return socket.destroy()
    const token=sessionToken(req.headers),id=identity(db,token)
    if(!id)return socket.destroy()
    req.network=networkKey(addressOf(req))
    sockets.handleUpgrade(req,socket,head,ws=>{
      const take=tokenBucket(20)
      ws.on('error',()=>ws.terminate())
      ws.on('pong',()=>{ws.awaitingPong=false})
      ws.compact=true
      ws.end=()=>ws.close()
      ws.deliver=(type,value)=>{
        if(ws.bufferedAmount>262144)return ws.terminate()
        if(ws.readyState===ws.OPEN)ws.send(JSON.stringify([type,value]))
      }
      ws.on('message',(data,binary)=>{
        if(ws.readyState!==ws.OPEN)return
        if(!take()||!limits.pick(id))return ws.close(1008,'Move limit exceeded')
        const path=data.toString()
        if(binary||!/^pick\/[a-f0-9-]{36}\/\d{1,2}\/\d{1,3}$/.test(path))return ws.close(1008)
        if(identity(db,token)!==id)return ws.close(1008)
        command(id,...path.split('/'))
      })
      subscribe(req,ws,id,token)
    })
  })
  return http
}
export function serve(addressOf=req=>req.socket.remoteAddress){
  const server=listener(true,addressOf)
  server.listen(Number(process.env.PORT||4173),'127.0.0.1',()=>{
    const {port}=server.address()
    console.log('http://127.0.0.1:'+port)
    if(lan)listener(false,addressOf).listen(port,lan,()=>console.log('http://'+lan+':'+port))
  })
}
if(import.meta.main)serve()
