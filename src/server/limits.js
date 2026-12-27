import {createHmac,randomBytes} from 'node:crypto'

// Equality only within this process. Do not persist network identifiers.
const salt=randomBytes(32)
export function networkKey(address='unknown'){
  return createHmac('sha256',salt).update(address.replace(/^::ffff:/i,'')).digest('base64url')
}

export function secureFlag(req){
  return req?.socket.encrypted||process.env.TWIVLET_SECURE_COOKIES==='1'?'; Secure':''
}

// Rolling windows for low-frequency actions. Denials never extend a lockout.
export function windowLimit(count,period=60000){
  const windows=new Map()
  let cleanup=0
  return (key,now=Date.now())=>{
    if(now>=cleanup){
      for(const [k,list] of windows)if(list.at(-1)<=now-period)windows.delete(k)
      cleanup=now+period
    }
    const list=windows.get(key)??[]
    while(list.length&&list[0]<=now-period)list.shift()
    if(list.length>=count)return Math.max(1,Math.ceil((list[0]+period-now)/1000))
    list.push(now)
    windows.set(key,list)
    return 0
  }
}

// Continuous refill lets real players send short bursts without timer tasks.
export function tokenBucket(rate,capacity=rate){
  let tokens=capacity,last
  return (now=performance.now())=>{
    if(last!=null)tokens=Math.min(capacity,tokens+Math.max(0,now-last)*rate/1000)
    last=now
    if(tokens<1)return false
    tokens--
    return true
  }
}

export function protections(){
  const guest=windowLimit(10,10*60000)
  const enterPlayer=windowLimit(5),enterNetwork=windowLimit(20)
  const createPlayer=windowLimit(5),createNetwork=windowLimit(15)
  const picks=new Map()
  let cleanup=0
  function pick(player,now=performance.now()){
    if(now>=cleanup){
      for(const [id,entry] of picks)if(now-entry.at>=60000)picks.delete(id)
      cleanup=now+60000
    }
    const entry=picks.get(player)??{take:tokenBucket(20)}
    entry.at=now
    picks.set(player,entry)
    return entry.take(now)
  }
  function check(action,player,network,now){
    if(action==='enter')return enterPlayer(player,now)||enterNetwork(network,now)
    if(action==='create')return createPlayer(player,now)||createNetwork(network,now)
    if(action==='pick'&&!pick(player))return 1
    return 0
  }
  return {guest,check,pick}
}
