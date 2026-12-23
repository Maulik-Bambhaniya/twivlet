import {monitorEventLoopDelay} from 'node:perf_hooks'
import '../../src/server/server.js'

const latency=monitorEventLoopDelay({resolution:10})
latency.enable()
process.on('message',()=>{
  const cpu=process.cpuUsage()
  process.send({
    peakRssMiB:Math.round(process.resourceUsage().maxRSS/1024),
    cpuMs:Math.round((cpu.user+cpu.system)/1000),
    eventLoopP99Ms:Math.round(latency.percentile(99)/1e6),
    eventLoopMaxMs:Math.round(latency.max/1e6)
  })
})
process.on('disconnect',()=>process.exit(0))
