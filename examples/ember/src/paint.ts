import {airKickPose,jumpPose,type Motion} from './motion.ts'
import {cheerPose,fallPose,type Hero} from './finish.ts'
import {impact} from './impact.ts'
import type {State,Fighter} from './duel.ts'
import {createRng} from './engine/testHooks.ts'
function canvas(){
  const el=document.createElement('canvas')
  el.width=1920;el.height=1080
  return el
}
export const surface=canvas(),sky=canvas()
const bg=canvas(),rand=createRng(7)
let c=bg.getContext('2d')!
type Ink=string|CanvasGradient
const black='#100d1c',gold='#ffd890',red='#ff3647',jade='#38e7e2'
function rect(color:Ink,x:number,y:number,w:number,h:number){
  c.fillStyle=color;c.fillRect(x,y,w,h)
}
function path(color:Ink,d:string){
  c.fillStyle=color;c.fill(new Path2D(d))
}
function oval(color:Ink,x:number,y:number,w:number,h=w){
  c.fillStyle=color;c.beginPath();c.ellipse(x,y,w,h,0,0,7);c.fill()
}
function grad(y:number,end:number,...colors:string[]){
  const g=c.createLinearGradient(0,y,0,end)
  colors.forEach((v,i)=>g.addColorStop(i/(colors.length-1),v))
  return g
}
function glow(x:number,y:number,r:number,color:string){
  const g=c.createRadialGradient(x,y,0,x,y,r)
  g.addColorStop(0,color);g.addColorStop(1,color.slice(0,7)+'00')
  oval(g,x,y,r)
}
function temple(x:number,y:number,size:number,color:string){
  c.save();c.translate(x,y);c.scale(size,size)
  rect(color,-1,-190,2,70)
  for(let i=0;i<4;i++){
    const w=60-i*7
    rect(color,-w*.58,-30,w*1.16,34)
    for(let j=-2;j<=2;j++)rect('#ffbb72',j*9-1,-14,3,7)
    c.translate(0,-29)
    path(color,`M${-w} -8 Q-46 6 0 -29 Q46 6 ${w} -8 L${w-12} 9 H${12-w}Z`)
    oval(color,0,-28,4)
  }
  c.restore()
}
function backdrop(){
  c.scale(1.5,1.5)
  rect(grad(0,495,'#472039','#e24c42','#ffa35d','#ffdda2','#c85752'),0,0,1280,720)
  glow(640,279,350,'#ffb239')
  oval('#fff1bd',640,279,119)
  for(let i=0;i<150;i++)oval('#ffe69b26',rand()*1280,100+rand()*290,15+rand()*137,rand()*3)
  for(let j=0;j<4;j++){
    const color=['#ce6962','#a84b54','#71364b','#402139'][j]!
    for(let x=0;x<1280;x+=2){
      const h=317+j*56-98*Math.cos(x*.0049)-29*Math.sin(x*.021+j*2)-13*Math.sin(x*.05+j)-rand()*6
      rect(color,x,h,2,590-h)
      if(j>1&&rand()<.21)path(color,`M${x-6} ${h+9}l6 -${10+rand()*40} 6 40Z`)
    }
    if(j===1){temple(310,338,.93,color);temple(977,372,1.24,color)}
    rect(grad(290+j*54,429+j*54,'#ffc38600','#ffb17ba8'),0,250,1280,345)
  }
  sky.getContext('2d')!.drawImage(bg,0,0)
  // lacquered floor and broken highlights
  rect(grad(512,720,'#512137','#271527','#100e1a'),0,512,1280,208)
  for(let i=0;i<3400;i++){
    const x=rand()*1280,y=512+rand()*208
    rect(i%3?'#ffc39113':'#09061b55',x,y,rand()*105,rand()*2)
  }
  for(const x of [165,640,1115]){
    for(let i=0;i<400;i++)rect('#ff81431a',x+(rand()-rand())*125,514+rand()*135,rand()*51,1.8)
  }
  for(const y of [517,532,554,586,630,693]){
    rect(black,0,y,1280,3);rect('#ffba823d',0,y+3,1280,1)
  }
  for(let i=0;i<28;i++){
    const x=i*48
    rect(black,x,466,8,47);rect('#a34c43',x,465,2,48)
    if(i%4===0){
      rect(black,x-6,437,20,78);oval(black,x+4,435,10)
      rect(gold,x-5,443,18,2)
    }
  }
  for(const y of [449,474,501]){
    rect(black,0,y,1280,13);rect('#cc6547',0,y,1280,2)
  }
  rect(black,0,0,1280,109)
  for(let x=0;x<1280;x+=36)rect('#441b2b',x,96,26,19)
  rect('#762e33',0,113,1280,5)
  for(const sign of [1,-1]){
    c.save();c.translate(sign===1?0:1280,0);c.scale(sign,1)
    rect(black,0,108,52,420)
    for(let i=0;i<5;i++){
      rect(black,0,118+i*18,265-i*41,20)
      rect('#702536',0,118+i*18,261-i*41,3)
    }
    for(const x of [41,106]){
      rect(black,x-25,140,51,380)
      for(let i=0;i<37;i++)rect(`rgba(201,52,39,${(i/37)**4*.85})`,x-10+i,141,1,369)
      for(const y of [207,456,474,495,510]){
        rect(black,x-32,y,64,14);rect('#bd6941',x-31,y,62,2)
      }
    }
    for(const [x,y,r] of [[191,251,1],[346,187,.61],[437,164,.4]] as const){
      c.save();c.translate(x,y);c.scale(r,r)
      rect(black,-2,-190,4,270);rect('#b61e27',-5,60,10,38)
      glow(0,0,117,'#ff5425ba')
      oval(grad(-45,45,'#ad1022','#ff762d','#ffdc65','#fa5520','#96132a'),0,0,30,46)
      for(let h=-36;h<=36;h+=6){
        const w=30*Math.sqrt(1-h*h/2116)
        rect('#8c142f70',-w,h,2*w,1)
      }
      for(const h of [-47,40])rect(black,-17,h,34,8)
      c.restore()
    }
    c.restore()
  }
  for(let i=0;i<58000;i++)rect(i%2?'#ffffff0d':'#23072712',rand()*1280,rand()*720,1,1)
}
backdrop()
c=surface.getContext('2d')!
c.scale(1.5,1.5)
// Local coordinates are relative to the hips, facing right.
function ninja(f:Fighter,d:number,time:number,m:Motion,aya=false){
  const silk=aya?'#ce91ff':d===1?red:jade,shade=aya?'#643193':d===1?'#8a1432':'#076379'
  const air=f.move==='airKick',k=air||f.move==='kick',a=k?15:7
  const pose=airKickPose(f.age,air?m.weight:0)
  // After the last blow the attack fades with the shared motion state.
  const fade=f.move?m.weight:1
  const reach=fade*(air?pose.extension:f.move?Math.max(0,Math.min(1,(f.age-a+5)/4,(a+11-f.age)/8)):0)
  const coil=!air&&f.move&&f.age<a?fade*Math.sin(f.age/a*Math.PI):0
  const jab=k?0:reach,kick=k?reach:0
  const step=Math.sin(f.walk),breathe=Math.sin(time*.068+d)*3
  const hero:Hero=aya?'aya':d===1?'ren':'sora'
  const down=m.fall?fallPose(m.fall):undefined,limp=down?.weight??0
  const cheer=m.cheer?cheerPose(hero,m.cheer,m.cheerSeed):undefined,joy=cheer?.weight??0
  const mix=(a:number,b:number,u:number)=>a+(b-a)*u
  const hurt=(1-limp)*f.stun/18
  const {front:tuck,land}=jumpPose(f)
  const poise=aya?(1-jab)*(1-kick):0
  const standing=452-poise*(5+3*Math.sin(time*.042+1.6)-8*Number(f.guard))+12*land+breathe+coil*8+Math.abs(step)*6
  const hip=down?mix(standing,559,down.drop)-down.rebound:mix(standing,440+(cheer?.dip??0)-breathe*.4,joy)
  c.save();c.translate(f.x,0);c.scale(d,1)
  c.save();c.translate(down?down.travel-20*down.drop:0,0)
  c.scale((1-.24*Math.max(tuck,(cheer?.hop??0)/132))*(1+.35*(down?.drop??0)),1)
  oval('#07041391',0,580,139,14)
  oval('#080515b8',0,580,98,8)
  c.restore()
  const shift=(cheer?.shift??0)*joy
  c.translate(down?.travel??shift,hip-f.height-(cheer?.hop??0))
  c.translate(pose.shift,9*pose.load-5*pose.drive)
  function limb(x:number,y:number,u:number,v:number,w:number,armor=false){
    c.save();c.translate(x,y);c.rotate(Math.atan2(v-y,u-x))
    const l=Math.hypot(u-x,v-y)
    c.scale(l/100,w/(aya?24:20))
    oval(black,0,0,18,20)
    path(black,'M-6 -19 L31 -24 87 -16 107 -11 108 12 70 17 45 24 6 19Z')
    path(aya&&!armor&&w===17?'#733d72':armor?'#514352':'#333044','M-4 -16 L31 -21 88 -14 40 -10 14 2Z')
    path('#231c32','M4 13 L72 -7 48 10 92 3 55 17Z')
    path('#ffb771','M0 -17 L33 -23 77 -17 29 -19Z')
    if(armor){
      for(const i of [12,35,58]){
        c.save();c.translate(i,0)
        path(shade,'M-4 -18 L10 -17 23 0 15 18 2 19 11 0Z')
        path(silk,'M-4 -18 L6 -18 15 -2Z')
        c.restore()
      }
      rect(gold,84,-14,3,28)
    }
    c.restore()
  }
  function leg(front:boolean){
    const side=front?1:-1,r=front?kick:0
    const fold=tuck*(1-r)
    // Chamber the kick with the foot off the floor. Sora holds this as his cue.
    const chamber=front&&k?coil*(1-r):0
    const x=side*(78+step*23)-poise*(front?10:6)+r*(air?73:119)-(front?21*pose.load:43*pose.sweep)-(front?38:14)*fold-26*chamber
    const y=114-62*chamber-(aya?(front?13*coil*(k?0:1):19*fold+17*pose.sweep):0)-(front?32*pose.load+18*pose.recover:45*pose.sweep)-(front?68:34)*fold-(hip-452)-r*(159-.45*f.height)-Math.max(0,step*side)*20
    const knee=front?76+32*r+8*tuck: -48+step*14+38*tuck-26*pose.sweep
    const h=(front?40:59)-(front?32*pose.load:28*pose.sweep)-(front?63:8)*fold-r*(80-.2*f.height)-(front?coil*46:0)
    let kx=knee,ky=h,fx=x,fy=y,roll=-r*(air?.96:1.32)+.36*fold
    if(cheer){
      const gather=front?cheer.front:cheer.rear
      fx=mix(x,side*34-shift,gather)
      fy=mix(y,566-hip-(front?cheer.frontLift+8*cheer.tuck:cheer.rearLift+22*cheer.tuck),joy)
      kx=mix(knee,side*24+7-shift/2,gather);ky=mix(h,fy*.5,joy)
      roll+=.4*cheer.tuck
    }
    if(down){
      // Solve the knee between the sinking hips and the planted, then sliding, boot.
      const planted=side*78-down.travel
      fx=mix(x,mix(Math.min(planted,118),front?124:112,down.slide),limp)
      fy=mix(y,566+6*down.drop-hip-(front?down.kickNear:down.kickFar),limp)
      const span=Math.min(126,Math.hypot(fx,fy)),bend=Math.sqrt(63**2-(span/2)**2)*(1-.75*down.slide)
      const n=Math.hypot(fx,fy)
      kx=mix(knee,fx/2+fy/n*bend,limp);ky=mix(h,fy/2-fx/n*bend,limp)
      roll=mix(roll,down.toes,limp)
    }
    limb(side*9,0,kx,ky,29)
    limb(kx,ky,fx,fy,18,true)
    c.save();c.translate(fx,fy);c.rotate(roll)
    path(black,'M-17 -10 L10 -13 21 1 36 6 39 15 -20 15Z')
    path('#665062','M9 -11 L19 2 35 6 16 6Z')
    rect(shade,-17,11,54,3);c.restore()
  }
  leg(false);leg(true)
  c.translate(jab*28-hurt*14,0)
  c.rotate(-.11*poise+jab*.18+.11*tuck+.08*land-(air?0:kick*.38)+pose.lean-hurt*.34-coil*.13)
  // Shoulders hinge at the belt. Hands below are drawn in this turned frame.
  c.rotate(down?down.chest*limp:cheer?cheer.lean*joy:0)
  function arm(front:boolean){
    const g=Number(f.guard)
    const x=front? -17:28,y=front?-85:-90
    const elbow=-12*poise+(front?11+46*jab-73*pose.sweep:68+17*pose.sweep)
    const ey=front?-45-51*jab-37*g+4*pose.sweep:-54-26*g
    const fist=poise*(front?-15:10-28*g)+(front?48+72*jab-145*pose.sweep:92-29*g+23*pose.sweep)
    const fy=poise*(front?-19:18)*(1-g)+(front?-83-16*jab-48*g+90*pose.sweep:-96-31*g)
    let ex=elbow,eh=ey,gx=fist,gy=fy
    if(cheer){
      const [out,up,forward]=front?cheer.near:cheer.far
      // The painting is side on. Fan the outward reach along the picture instead.
      const tx=x+(front?-1:1)*out*250+forward*120,ty=y-up*300
      gx=mix(fist,tx,joy);gy=mix(fy,ty,joy)
      ex=mix(elbow,(x+tx)/2+(front?-1:1)*(up>0?14:26),joy);eh=mix(ey,(y+ty)/2+(up>0?4:16),joy)
    }
    if(down){
      // Trail above the body, then slap flat beside it.
      const u=down.slap,tx=x+mix(58,front?4:-13,u),ty=y+mix(-52,front?88:-66,u)
      gx=mix(fist,tx+down.armBounce,down.fling);gy=mix(fy,ty,down.fling)
      ex=mix(elbow,(x+tx)/2+mix(16,-8,u),down.fling);eh=mix(ey,(y+ty)/2,down.fling)
    }
    limb(x,y,ex,eh,17)
    limb(ex,eh,gx,gy,13,true)
    c.save();c.translate(gx,gy)
    path(black,'M-14 -7 L-5 -16 11 -14 17 -8 16 8 6 14 -11 11Z')
    path('#776071','M-9 -9 L-4 -14 10 -12 15 -7 2 -9Z')
    for(let i=0;i<3;i++)rect('#453446',6,-6+i*5,9,2)
    c.restore()
  }
  arm(false)
  const flutter=Math.sin(time*.09)*10*(1-.8*(down?.drop??0))
  // Loose cloth stays level as the body tips, then spreads along the boards.
  function drape(x:number,y:number,draw:()=>void){
    c.save()
    if(down){
      c.translate(x,y);c.rotate(-down.chest*limp);c.scale(1,1-.68*down.drop);c.translate(-x,-y)
    }
    draw();c.restore()
  }
  drape(0,-108,()=>{
    path(shade,`M19 -114 Q-43 -123 -85 -85 T-165 ${-94+flutter} Q-94 -42 -48 -87 L11 -103Z`)
    path(silk,`M15 -115 Q-37 -137 -88 ${-111+flutter} T-181 -124 L-156 -98 -167 -102 Q-122 ${-72+flutter} -69 -99 T13 -99Z`)
  })
  if(aya){
    path('#341734','M-33 23 L-21 -31 -32 -90 -3 -116 38 -108 50 -75 29 -30 47 28 5 38Z')
    path('#703864','M-30 -90 L-5 -113 38 -104 46 -74 24 -30 -18 -27Z M-18 -14 L26 -10 42 25 -32 20Z')
    path('#ffdeae','M-9 -109 L-1 -109 16 -78 32 -105 40 -100 -6 -26 -15 -27 12 -71Z')
    path('#49204e','M-24 -35 L31 -32 31 -10 -23 -14Z')
    path(silk,'M-23 -29 L31 -25 30 -22Z M-23 -22 L30 -20 -21 -19Z')
    oval(gold,18,-20,9,9);oval(shade,18,-20,6,6)
    for(let i=0;i<6;i++)oval('#e2a2eb',-15+i*2,-7+i*4,2,3)
  }else{
    path(black,'M-39 17 L-26 -45 -37 -95 -4 -117 41 -108 56 -79 33 -36 32 19Z')
    path('#393045','M-26 -95 L-10 -109 36 -101 50 -79 28 -52Z')
    path(shade,'M-24 -106 L-6 -115 34 -49 28 -24Z')
    path(silk,'M-17 -108 L-8 -111 32 -49Z')
    path(black,'M31 -110 L51 -95 -12 -3 -28 -32Z')
    path(shade,'M40 -107 L52 -96 -14 -7 -12 -33Z')
    path(gold,'M44 -103 L46 -102 -14 -20Z')
    drape(0,-12,()=>{
      path(shade,'M-29 -19 L34 -11 33 2 -33 -4 -80 63 -66 25 -109 52Z')
      path(silk,'M-30 -20 L34 -13 34 -9 -27 -13 -88 39Z')
    })
    rect(gold,8,-14,15,12);rect(black,11,-11,9,6)
  }
  // Hood, brow and folded veil
  c.save();c.translate(20,-132);c.rotate(-.8*pose.lean+(down?limp*(down.head-down.chest):cheer?joy*cheer.headPitch:0))
  if(aya){
    oval('#74647f',-13,-34,15,14)
    oval('#dfd4e5',-15,-37,12,10)
    path(gold,'M-30 -28 L0 -36 2 -30 -27 -22Z')
    oval('#897595',-3,-5,28,30)
    path('#cf866a','M-17 -12 L13 -25 26 -6 25 0 30 6 26 9 23 19 14 25 -8 19 -15 5Z')
    path('#ffd2ab','M-5 -11 L12 -24 25 -7 20 1 27 6 21 9 22 17 15 23 3 15Z')
    path(black,'M1 -4 Q8 -10 15 -5Z M0 0 L15 -1 12 4 7 4Z M21 -2 L26 -4 23 2Z')
    path('#992d4c','M11 12 L23 11 19 15Z')
    path('#d6c9df','M-28 1 Q-34 -40 -1 -35 Q28 -35 29 -7 Q14 -16 11 -23 Q6 -13 -10 -5 L-12 21 -20 -10Z')
    path('#fff3ef','M-25 -9 Q-13 -33 10 -30 Q-11 -24 -25 -9 M-10 -10 L6 -29 1 -18Z')
    oval(gold,-16,10,2,5)
  }else{
    path(black,'M-31 16 Q-36 -30 -5 -34 Q22 -37 29 -11 L31 2 24 27 4 33Z')
    path('#40354b','M-30 3 Q-28 -31 -4 -31 Q13 -32 23 -19 L-6 -23Z')
    path(gold,'M-20 -24 Q4 -46 25 -17 Q4 -39 -20 -24')
    path('#b8785c','M-3 -5 L32 -8 28 3 8 7Z')
    path('#fff6c4','M5 -4 L20 -1 16 1 10 1Z M25 -2 L30 -6 28 -1Z')
    path(shade,'M-18 -1 L-3 -3 13 5 29 0 30 9 23 26 5 28Z')
    path(silk,'M-18 -1 L12 6 30 0 30 4 12 10Z M13 14 L28 8 19 16Z')
    path('#231c31','M-29 -8 L-7 -17 30 -13 31 -7 4 -6 -21 2Z')
    path(silk,'M-30 -9 L-9 -16 29 -14 -8 -12Z')
  }
  c.restore()
  path(shade,'M-30 -114 Q1 -97 47 -110 L33 -90 6 -86Z')
  path(silk,'M-28 -116 Q5 -100 46 -111 Q13 -92 -28 -116')
  arm(true)
  c.restore()
}
function label(str:string,x:number,y:number,size:number,color:string,align:CanvasTextAlign='center'){
  c.font='bold '+size+'px Georgia, serif';c.textAlign=align;c.fillStyle=color;c.fillText(str,x,y)
}
export interface Motions{player:Motion,cpu:Motion}
export function paint(s:State,m:Motions,depth?:{x:number,y:number,scale:number,title:number,winner:number}){
  if(depth){
    c.clearRect(0,0,1280,720)
    impact(c,s,depth.x,depth.y,depth.scale)
    hud(s,depth.title,depth.winner,true)
    return
  }
  c.save()
  const t=s.time
  if(s.freeze)c.translate(s.freeze%2?4:-4,2)
  // A fighter beaten at the wall falls out of the picture. Pan to keep the body in
  // view, and mirror the backdrop past its edge, where it is a dark pillar.
  const over=s.phase==='Victory'||s.phase==='Defeat'
  const reach=s.phase==='Victory'?Math.min(0,960-s.cpu.x):Math.max(0,320-s.player.x)
  const ease=over?Math.max(0,Math.min(1,(t-s.hitSeed-4)/44)):0
  const pan=over?reach*ease*ease*(3-2*ease):0
  c.save();c.translate(pan,0)
  c.drawImage(bg,0,0,1280,720)
  if(pan){
    c.translate(pan>0?0:2560,0);c.scale(-1,1);c.drawImage(bg,0,0,1280,720)
  }
  c.restore()
  for(let i=0;i<80;i++){
    const x=(i*313+t*(.4+i%4*.24))%1280
    const y=(i*193+t*.47+13*Math.sin(i+t*.03))%725
    c.save();c.translate(x,y);c.rotate(i+t*.04)
    oval(i%2?'#ffcd75':'#ff5747',0,0,1+i%5,1.35);c.restore()
  }
  // Keep the attacker in front, so a raised knee is never hidden up close.
  c.save();c.translate(pan,0)
  const soraFirst=!s.cpu.move||!!s.player.move
  if(soraFirst)ninja(s.cpu,-1,t,m.cpu)
  ninja(s.player,1,t,m.player,s.aya)
  if(!soraFirst)ninja(s.cpu,-1,t,m.cpu)
  impact(c,s,s.hitX,s.hitY)
  c.restore();c.restore()
  const won=s.phase==='Victory'
  hud(s,(won?s.cpu.x+135:s.player.x-135)+reach,(won?s.player.x:s.cpu.x)+reach)
}
function hud(s:State,title:number,winner:number,modeShadow=false){
  for(const d of [1,-1]){
    const p=d===1?s.player:s.cpu,color=d===1&&s.aya?'#ce91ff':d===1?red:jade
    c.save();c.translate(d===1?60:1220,0);c.scale(d,1)
    path(gold,'M-4 53 H521 L504 79 H12Z')
    path(black,'M0 55 H517 L502 77 H13Z')
    c.save();c.beginPath();c.rect(5,56,p.hp*5.09,21);c.clip()
    path(grad(58,74,'#ffffff',color,color),'M6 58 H511 L500 74 H15Z')
    c.restore()
    for(let i=1;i<10;i++)rect('#170d2666',i*51,58,1,16)
    c.restore()
    const left=d===1
    label(left?(s.aya?'A Y A   /   P 1':'R E N   /   P 1'):'C P U   /   S O R A',left?66:1214,43,21,'#fff0cf',left?'left':'right')
  }
  path(gold,'M640 14 L687 61 640 108 593 61Z')
  path('#241221','M640 17 L684 61 640 105 596 61Z')
  label('∞',640,75,46,gold)
  rect('#100c19de',0,650,1280,70)
  label('A D   Move       W ↑   Jump       J   Punch       K   Kick       L   Guard       R   Restart',497,693,20,'#ffe5b5')
  if(s.phase==='ready'){
    const trait=s.aya?'Aya  ·  Quick feet and fists, lighter hits':'Ren  ·  Slower, heavier hits'
    if(modeShadow){
      label('E M B E R   T E M P L E',640,627,16,black)
      label(trait,640,603,17,black)
    }
    label('E M B E R   T E M P L E',640,626,16,gold)
    label(trait,640,602,17,'#fff0cf')
  }else if(s.phase!=='fight'){
    // Let the body land first, and keep the result clear of both fighters.
    c.save();c.globalAlpha=Math.max(0,Math.min(1,(s.time-s.hitSeed-30)/16))
    c.shadowColor='#1a0716';c.shadowBlur=22;c.shadowOffsetY=3
    let x=Math.max(250,Math.min(1030,title))
    // No room over the body? Use the open side of the winner.
    if(Math.abs(x-winner)<285)x=winner+(s.phase==='Victory'?-330:330)
    c.strokeStyle='#2a0f22';c.lineJoin='round'
    for(const [text,y,size,color] of [[s.phase.toUpperCase().split('').join(' '),300,54,gold],['Press R for a rematch',338,21,'#fff0cf']] as const){
      c.font='bold '+size+'px Georgia, serif';c.textAlign='center';c.lineWidth=size/7
      c.strokeText(text,x,y)
      label(text,x,y,size,color)
    }
    c.restore()
  }
}
