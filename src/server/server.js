import {statistics} from './records.js'
import {operations} from './operations.js'
import QRCode from 'qrcode'
import {multiplayer} from './multiplayer.js'
import {accountTables,auth,authAllowed,cookie,identity} from './accounts.js'
import { createServer } from 'node:http'
import { BlockList } from 'node:net'
import { networkInterfaces } from 'node:os'
import { readFileSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import {openDatabase} from './database.js'


const db=openDatabase()
db.exec(`CREATE TABLE IF NOT EXISTS guests(id TEXT PRIMARY KEY,name TEXT,rp INTEGER,skill INTEGER,used INTEGER);
CREATE TABLE IF NOT EXISTS results(id TEXT PRIMARY KEY,summary TEXT);
CREATE TABLE IF NOT EXISTS latest(guest TEXT PRIMARY KEY,match TEXT,seat INTEGER)`)
accountTables(db)
function guest(id){
  return db.prepare(`SELECT g.*,a.player IS NOT NULL AS registered,a.renamed,p.avatar,p.muted,p.prompted
    FROM guests g LEFT JOIN accounts a ON a.player=g.id LEFT JOIN preferences p ON p.player=g.id WHERE g.id=?`).get(id)
}
function lastResult(id) {
  const row=db.prepare('SELECT summary,seat FROM latest JOIN results ON latest.match=results.id WHERE guest=?').get(id)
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
  '/sw.js':['../../public/sw.js','text/javascript'],
  '/manifest.webmanifest':['../../public/manifest.webmanifest','application/manifest+json'],
  '/icon-192.png':['../../public/icons/icon-192.png','image/png'],
  '/icon-512.png':['../../public/icons/icon-512.png','image/png']
}
for(const name of ['app','play','social','insights','preferences','offline'])
  files['/'+name+'.js']=['../client/'+name+'.js','text/javascript']
for(const name of ['arcade','rank']){
  files['/shared/'+name+'.js']=['../shared/'+name+'.js','text/javascript']
  // Previous app versions may still request the old module URLs.
  files['/'+name+'.js']=files['/shared/'+name+'.js']
}
async function handle(req,res) {
  const url=/^\/@[a-zA-Z0-9_]{3,16}$/.test(req.url)?'/':req.url
  res.setHeader('Cache-Control','no-store')
  res.setHeader('Referrer-Policy','no-referrer')
  if(req.headers.host!==req.socket.localAddress+':'+req.socket.localPort)
    return res.writeHead(403).end()
  if(url.startsWith('/admin'))return ops.route(req,res)
  const token=req.headers.cookie?.match(/(?:^|; *)twivlet=([a-f0-9-]+)/)?.[1]
  let id=identity(db,token)
  if(url==='/'&&!id){
    id=randomUUID()
    db.prepare('INSERT INTO guests VALUES (?,?,100,100,0)').run(id,'Guest '+randomUUID().slice(0,5).toUpperCase())
    res.setHeader('Set-Cookie',cookie(id))
  }
  if(Object.hasOwn(files,url)) {
    const [path,type]=files[url]
    return res.writeHead(200,{'Content-Type':type+'; charset=utf-8'}).end(readFileSync(new URL(path,import.meta.url)))
  }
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
  if(url.startsWith('/auth/'))return auth(req,res,db,id,busy,invalidate)
  const base='http://'+(lan??req.socket.localAddress)+':'+req.socket.localPort
  if(url.startsWith('/qr?')){
    const p=parties.seats.get(id)
    if(!p)return res.writeHead(404).end()
    const svg=await QRCode.toString(base+'/#room='+p.code,{type:'svg',margin:2})
    return res.writeHead(200,{'Content-Type':'image/svg+xml'}).end(svg)
  }
  if(url==='/events') {
    db.prepare('INSERT OR IGNORE INTO preferences(player,avatar) VALUES (?,?)').run(id,parseInt(id.slice(0,4),16)%6)
    res.writeHead(200,{'Content-Type':'text/event-stream'})
    const {device}=db.prepare('SELECT device FROM player_info WHERE player=?').get(id)
    res.write('event: config\ndata: '+JSON.stringify({device,base,auth:authAllowed(req),online:streams.size+Number(!streams.has(id))})+'\n\n')
    return connect(id,res,token,/Android|iPhone|iPad|Mobile/i.test(req.headers['user-agent']??'')?'Mobile':'Desktop')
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
      invalidate(id)
    }else{
      db.prepare('DELETE FROM sessions WHERE token=?').run(token)
      res.setHeader('Set-Cookie',cookie(''))
      invalidate(id,token)
    }
    return res.writeHead(204).end()
  }
  const error=command(id,...url.slice(1).split('/'))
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
const server=createServer(handle)
server.listen(Number(process.env.PORT||4173),'127.0.0.1',()=>{
  const {port}=server.address()
  console.log('http://127.0.0.1:'+port)
  if(lan) createServer((req,res)=>{
    if(!subnet.check(req.socket.remoteAddress)) return res.writeHead(403).end()
    handle(req,res)
  }).listen(port,lan,()=>console.log('http://'+lan+':'+port))
})
