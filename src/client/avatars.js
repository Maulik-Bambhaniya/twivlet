// The order matches the avatar IDs stored in player preferences.
const ink='#2b2044',cream='#fff6e0',white='#fffdf9',pink='#ff95ab',gold='#ffca43'
const path=(d,fill='none',width=3)=>`<path d="${d}" fill="${fill}" stroke-width="${width}"/>`
const dot=(x,y,r,fill,ry=r,width=0)=>`<ellipse cx="${x}" cy="${y}" rx="${r}" ry="${ry}" fill="${fill}" stroke-width="${width}"/>`
const pair=part=>part+'<g transform="translate(64 0) scale(-1 1)">'+part+'</g>'
const ear=(color,inside=pink)=>pair(dot(14,19,10,color,10,3)+dot(14,19,5,inside))
const point=color=>pair(path('M7 30Q5 2 11 6L27 17Z',color)+path('M11 22L12 12L20 18Z',pink,0))
const head=color=>path('M6 37C6 21 17 13 32 13S58 21 58 37Q58 56 32 56T6 37Z',color)
const eyes=(x=21,y=34)=>pair(dot(x,y,3.4,ink,4.8)+dot(x-1,y-1.6,1.25,white))
const blush=pair(dot(15,41,4,pink,2.4))
const smile=path('M27 42Q32 48 37 42','none',2.7)
const nose=path('M28 39Q32 37 36 39Q32 46 28 39Z',ink,1.5)+path('M32 42Q29 48 25 44M32 42Q35 48 39 44','none',2.3)
const muzzle=dot(32,44,13,cream,9)+nose
const beak=path('M24 40Q32 32 40 40L32 47Z','#ff9139',2.5)
const tuft=color=>path('M24 15Q18 1 31 10Q38 -2 39 14',color)
const cheeks=pair(path('M8 32Q24 33 32 49V54Q8 54 8 32',cream,0))
const whiskers=pair(path('M4 38L14 40M5 46L14 44','none',2.4))
const bird=color=>head(color)+tuft(color)+blush+eyes()+beak
const heart=path('M32 30C10 3 -12 55 32 54C76 55 54 3 32 30Z',cream,0)
const fin=pair(path('M13 38Q-3 34 5 49L16 46','#59b4fa'))
const horn=pair(path('M23 20Q9 19 8 5Q19 15 23 8Z',cream))
const mane=pair(path('M13 24Q-1 14 5 37L17 44','#844553'))
const animals=[
  ['Panda',ear(ink,ink)+head(white)+pair(dot(20,34,8,'#554e72',9))+eyes(20)+blush+nose],
  ['Frog',head('#83de73')+pair(dot(18,20,12,'#83de73',12,3)+dot(18,20,8,white))+eyes(18,20)+blush+path('M19 36Q32 50 45 36')],
  ['Fox',point('#ff8936')+head('#ff8936')+cheeks+eyes()+nose],
  ['Octopus',head('#ff82ac')+pair(path('M10 40Q-2 54 14 54Q18 63 26 55Q32 62 38 55','#ff82ac'))+eyes(20,31)+dot(32,41,5,'#ffced4',5,3)+dot(22,20,5,'#ffd4e5',2.5)],
  ['Tiger',ear('#ffad39')+head('#ffad39')+pair(path('M8 29L16 32L8 34M9 40L16 42L11 45M20 17L26 15L25 24',ink,1))+path('M29 15H35L32 26Z',ink,0)+eyes()+muzzle],
  ['Penguin',head('#534a89')+heart+eyes(21,35)+blush+beak],
  ['Lion',path('M19 9Q32 -3 45 9Q60 8 58 23Q68 33 58 42Q59 56 44 55Q32 65 20 55Q5 56 6 42Q-4 33 6 23Q4 8 19 9Z','#ee7439')+pair(dot(16,21,6,gold))+dot(32,34,21,gold,19)+eyes(22)+muzzle],
  ['Monkey',ear('#a86948','#ffc887')+head('#a86948')+heart+eyes()+smile+pair(dot(29,38,1.3,ink))],
  ['Dog',head('#ffd393')+pair(path('M19 16Q2 6 3 35Q12 43 19 16Z','#99583b'))+dot(21,32,8,'#cc895a',10)+eyes()+dot(32,48,5,pink,6,2)+nose],
  ['Cat',point('#ffbb64')+head('#ffbb64')+eyes()+nose+whiskers+blush],
  ['Mouse',pair(dot(15,18,13,'#b3a9e5',13,3)+dot(15,18,8,pink))+head('#b3a9e5')+eyes()+whiskers+dot(32,41,5,pink,4,2)],
  ['Hamster',ear('#eda35e')+head('#eda35e')+cheeks+dot(32,35,8,white,18)+eyes()+blush+nose],
  ['Rabbit',pair(path('M15 24C-3 -3 25 -9 27 21Z',white)+path('M17 19Q11 2 21 10L24 20',pink,0))+dot(32,38,25,white,19,3)+eyes(21,36)+blush+nose],
  ['Bear',ear('#b77652','#ffd191')+head('#b77652')+eyes()+muzzle],
  ['Koala',pair(dot(13,26,11,'#a0a6c6',13,3)+dot(13,26,7,cream,8))+dot(32,35,22,'#bfc6dc',21,3)+eyes(19)+dot(32,39,6,ink,8)+blush],
  ['Cow',horn+pair(path('M18 23Q-5 11 6 30L17 31',white))+head(white)+dot(20,28,10,'#706780',10)+eyes(21,32)+dot(32,46,16,'#ffb6be',10,2.5)+pair(dot(26,46,2,ink,3))],
  ['Pig',point('#ff89ab')+head('#ffb4c4')+eyes(19,31)+dot(32,43,12,'#fc7e98',9,2.6)+pair(dot(28,43,2,ink,3))],
  ['Hatchling',bird(gold)+path('M7 40L18 48L24 42L34 49L44 41L51 45L57 40Q55 58 32 58T7 40Z',white)],
  ['Chick',bird('#ffde50')+pair(path('M12 37Q-2 36 4 48L13 45',gold,2.5))],
  ['Owl',point('#a87050')+head('#a87050')+pair(dot(20,32,12,cream,12,2.5))+eyes(20,32)+beak],
  ['Duck',head('#ffdd55')+tuft(gold)+eyes(20,31)+path('M20 41Q32 33 44 41Q50 50 32 50T20 41Z','#ff932f',2.5)+path('M23 43Q32 46 41 43','none',2)],
  ['Bee',pair(path('M24 19L16 7')+dot(16,7,4,ink)+dot(12,28,10,'#c1f3ff',13,3))+dot(32,35,21,gold,22,3)+path('M16 22Q32 14 48 22M18 50Q32 56 46 50','none',5)+eyes(22)+smile],
  ['Turtle',dot(32,30,28,'#2fac87',24,3)+path('M6 24L21 25L27 8M58 24L43 25L37 8')+dot(32,38,23,'#a6ea77',19,3)+eyes(20,35)+blush+smile],
  ['Unicorn',point(white)+head(white)+path('M14 22Q23 2 49 18Q41 28 29 24L20 29Z','#c386ff')+path('M25 21L33 3L39 21Z',gold,2.6)+eyes()+blush+smile],
  ['Whale',fin+head('#67c5ff')+path('M10 41Q32 48 54 41Q52 54 32 54T10 41Z','#d7f8ff',0)+path('M32 14Q28 4 20 6M32 14Q36 4 43 6','none',4)+eyes(20)+smile],
  ['Dolphin',fin+path('M25 19Q21 1 44 8L39 19Z','#58adf8')+head('#78cfff')+eyes(19,31)+path('M17 41Q32 33 47 41Q50 55 32 55T17 41Z','#d6f7ff',2)+smile],
  ['Butterfly',pair(path('M31 36C6 -12 -6 22 11 37C-1 58 23 63 31 41Z','#b38aff')+dot(13,24,6,'#ffb6dd',8)+dot(17,46,5,gold)+path('M31 30Q30 14 21 9')+dot(21,9,3,ink))+dot(32,39,8,'#ffadbb',16,2.6)+eyes(28,34)],
  ['Snail',dot(39,33,21,'#f59552',21,3)+path('M33 48Q62 43 48 24Q38 16 31 29Q29 39 41 36L42 31')+path('M8 30L6 15M25 30L28 11','none',4)+dot(6,14,4,ink)+dot(28,11,4,ink)+dot(18,39,15,'#ffe392',16,3)+eyes(12,36)+path('M14 45Q18 49 22 45','none',2)],
  ['Dinosaur',path('M13 26L9 10L24 16L31 4L39 16L55 9L51 27Z','#60c594')+head('#80ebbf')+eyes(20,30)+dot(32,44,18,'#c6ffba',11,2)+pair(dot(26,40,2,ink))+path('M25 47Q32 51 39 47','none',2)],
  ['Dragon',horn+mane+head('#52d2bc')+path('M24 15L32 5L40 15L32 23Z',gold,2)+eyes()+pair(path('M16 26L24 29M18 44L22 52L25 45',white,2.4))+smile],
  ['Horse',point('#c38a61')+dot(32,35,21,'#c38a61',23,3)+path('M15 21Q26 6 47 14L36 25L32 20Q27 26 15 21Z','#764338')+eyes(21,32)+dot(32,46,16,'#ffe0b2',11,2)+pair(dot(26,44,2,ink,2.5))+smile],
  ['Wolf',point('#8991b2')+head('#8991b2')+cheeks+path('M24 15L32 28L40 15',cream,0)+eyes()+nose+pair(path('M16 26L24 29'))]
]
export const avatarNames=animals.map(([name])=>name)
export const icons=animals.map(([,art])=>`<svg class="animal" viewBox="0 0 64 64" aria-hidden="true" stroke="${ink}" stroke-linejoin="round" stroke-linecap="round">${art}</svg>`)
