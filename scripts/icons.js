import {PNG} from 'pngjs'
import {writeFileSync} from 'node:fs'
for(const width of [192,512]){
  const image=new PNG({width,height:width})
  for(let i=0;i<width*width;i++){
    const x=(i%width+.5)/width*100,y=(Math.floor(i/width)+.5)/width*100
    let rgb=[101,56,205]
    const dot=(cx,cy,r)=>(x-cx)**2+(y-cy)**2<=r*r
    const rect=(cx,cy,w,h,r)=>Math.max(Math.abs(x-cx)-w+r,0)**2+Math.max(Math.abs(y-cy)-h+r,0)**2<=r*r
    if(rect(34,53,17,18,8))rgb=[226,210,255]
    if(dot(65,54,18))rgb=[255,176,101]
    for(const a of [31,41,58,68])if(rect(a,52,2.2,4.2,2))rgb=[38,24,65]
    if(y>=15&&y<27&&x>=48-(y-15)*.42&&x<=57-(y-15)*.5||
       y>=25&&y<37&&x>=48-(y-25)*.26&&x<=58-(y-25)*1.1)rgb=[255,231,136]
    image.data.set([...rgb,255],4*i)
  }
  writeFileSync(new URL('../public/icons/icon-'+width+'.png',import.meta.url),PNG.sync.write(image))
}
