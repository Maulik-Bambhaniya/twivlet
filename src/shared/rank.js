export const tiers=[
  [0,'Seed'],[100,'Spark'],[250,'Ember'],[500,'Flare'],[750,'Blaze'],
  [1000,'Comet'],[1250,'Nova'],[1500,'Aurora'],[1750,'Orbit'],[2000,'Zenith']
]
export function rank(rp,position){
  const i=tiers.findLastIndex(([n])=>rp>=n)
  const [floor,name]=tiers[i]
  const [target,next]=tiers[i+1]??[]
  return {floor,name:rp>=2000&&position>0&&position<=100?'Crown':name,target,next}
}
export const axes={
  Memory:['Flash Memory','Pulse Sequence'],Reflexes:['Fault Zone','Phase Lock'],
  Logic:['Circuit Shift'],Recognition:['Signal Hunt','Echo Match'],
  Precision:['Phase Lock','Pulse Sequence'],Navigation:['Pulse Runner','Fault Zone']
}
export const signed=n=>(n>0?'+':'')+n

