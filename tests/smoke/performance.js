import {chromium} from 'playwright-core'
import {startServer} from './server.js'
import {once} from 'node:events'
import assert from 'node:assert/strict'

const server=startServer()
let browser
try{
  const url=String((await once(server.stdout,'data'))[0]).trim()
  browser=await chromium.launch({channel:'chrome'})
  const cold=[],warm=[]
  for(let i=0;i<5;i++){
    const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true})
    const page=await context.newPage()
    const session=await context.newCDPSession(page)
    await session.send('Network.enable')
    await session.send('Network.emulateNetworkConditions',{offline:false,latency:80,
      downloadThroughput:1250000,uploadThroughput:375000,connectionType:'cellular4g'})
    await page.addInitScript(()=>{
      window.metrics={shift:0}
      new PerformanceObserver(list=>{
        for(const entry of list.getEntries())if(!entry.hadRecentInput)metrics.shift+=entry.value
      }).observe({type:'layout-shift',buffered:true})
      new PerformanceObserver(list=>{
        metrics.lcp=list.getEntries().at(-1).startTime
      }).observe({type:'largest-contentful-paint',buffered:true})
      function ready(){
        const play=document.querySelector('#play:enabled')
        if(play?.offsetWidth)metrics.ready=performance.now()
        else requestAnimationFrame(ready)
      }
      requestAnimationFrame(ready)
    })
    for(const batch of [cold,warm]){
      await page.goto(url)
      await page.waitForFunction(()=>metrics.ready&&metrics.lcp,null,{timeout:8000})
      await page.waitForTimeout(500)
      batch.push(await page.evaluate(()=>({
        fcp:performance.getEntriesByName('first-contentful-paint')[0].startTime,
        ...metrics,
        bytes:['navigation','resource'].flatMap(t=>performance.getEntriesByType(t))
          .reduce((sum,e)=>sum+e.encodedBodySize,0)
      })))
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
    }
    await context.close()
  }
  const summary=batch=>Object.fromEntries(Object.keys(batch[0]).map(key=>{
    const sorted=batch.map(row=>row[key]).sort((a,b)=>a-b)
    return [key,Number(sorted[Math.ceil(sorted.length*.75)-1].toFixed(3))]
  }))
  console.log('Mobile viewport, 5 sessions, p75 (ms, layout shift, encoded body bytes)',{cold:summary(cold),repeat:summary(warm)})
}finally{
  await browser?.close()
  server.kill()
}
