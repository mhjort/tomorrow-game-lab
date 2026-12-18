import type {State} from './main.ts'
import {createRng} from './engine/testHooks.ts'

type Context=CanvasRenderingContext2D
export const lifetime=23

export function hitStop(blocked:boolean,heavy:boolean,airImpact:boolean){
  return blocked?2:airImpact?9:heavy?6:4
}

// Keep the burst moving during hit stop, even while the pose is held.
export function age(s:State){
  return lifetime-s.fx+(hitStop(s.blocked,s.heavy,s.airImpact)-s.freeze)*.68
}
function bloom(c:Context,x:number,y:number,w:number,h:number,color:string,opacity:number){
  c.save()
  c.translate(x,y)
  c.scale(w,h)
  c.globalAlpha*=opacity
  const g=c.createRadialGradient(0,0,0,0,0,1)
  g.addColorStop(0,color)
  g.addColorStop(.24,color+'99')
  g.addColorStop(.6,color+'30')
  g.addColorStop(1,color+'00')
  c.fillStyle=g
  c.fillRect(-1,-1,2,2)
  c.restore()
}

export function impact(c:Context,s:State,x:number,y:number,scale=1){
  if(!s.fx)return
  const t=age(s),block=s.blocked
  const rand=createRng(s.hitSeed)
  const hot=block?'#eaffff':'#fff6b8',edge=block?'#00ceff':'#ff580e'
  const flash=Math.exp((s.airImpact?-.24:-.32)*t)
  const size=scale*(block?.87:s.airImpact?1.55:s.heavy?1.27:1)
  c.save()
  c.translate(x,y)
  c.scale(s.direction*size,size)
  c.rotate(block?.08:-.16)
  bloom(c,0,0,110,91,edge,.85*flash)
  if(s.airImpact&&t<12){
    // A widening crescent travels in the direction of the knockback.
    c.save()
    c.rotate(.36)
    const radius=23+7*t
    const arc=c.createLinearGradient(0,-radius,0,radius)
    arc.addColorStop(0,'#ff630000')
    arc.addColorStop(.5,'#fff6ca')
    arc.addColorStop(1,'#ff630000')
    c.strokeStyle=arc
    c.scale(.72,1)
    c.globalCompositeOperation='lighter'
    for(const width of [12,3]){
      c.globalAlpha=(1-t/12)*(width===3?.95:.23)
      c.lineWidth=width
      c.beginPath()
      c.arc(t*2,0,radius,-1.55,1.55)
      c.stroke()
    }
    c.restore()
  }
  // A pair of broken pressure fronts, edge-on along the plane of contact.
  if(t<10){
    c.save()
    c.scale(block?.48:.76,1)
    for(let i=0;i<7;i++){
      const radius=18+7*t+i*1.6
      const angle=(i%2?Math.PI:0)-1.21+rand()*.65
      const g=c.createLinearGradient(0,-radius,0,radius)
      g.addColorStop(0,edge+'00')
      g.addColorStop(.5,i%3?hot:'white')
      g.addColorStop(1,edge+'00')
      c.strokeStyle=g
      c.globalAlpha=(1-t/10)*(i===0?.95:.48)
      c.lineWidth=i===0?3:rand()*1.5+.4
      c.beginPath()
      c.arc(0,0,radius,angle,angle+1.25+rand())
      c.stroke()
    }
    c.restore()
  }
  // Sample each trajectory from its birth seed, independent of render rate.
  const particles=createRng(s.hitSeed+913)
  for(let i=0;i<(block?54:s.airImpact?114:82);i++){
    const a=particles()*Math.PI*2
    const speed=3+particles()**2*16
    const vx=(Math.cos(a)+(block?-.29:.36))*speed*(block?.75:1)
    const vy=(Math.sin(a)-.17)*speed*(block?1.18:.82)
    const life=5+particles()*19
    const width=.42+particles()**3*2.35
    const start=particles()*1.9+.2
    const drag=7*(1-Math.exp(-t/7))
    const fall=.035+particles()*.14
    if(t>=life)continue
    const fade=Math.min(1,(life-t)/6,s.fx/5)
    const px=vx*(start+drag),py=vy*(start+drag)+fall*t*t
    const length=1.6+Math.min(1,start)*speed*2.8*Math.exp(-t*.22)
    c.save()
    c.translate(px,py)
    c.rotate(Math.atan2(vy+fall*t*2*Math.exp(t/7),vx))
    c.globalAlpha=fade
    if(width>1.3)bloom(c,0,0,length*.7+5,width*4,edge,.8)
    const g=c.createLinearGradient(-length,0,1,0)
    g.addColorStop(0,edge+'00')
    g.addColorStop(.52,edge)
    g.addColorStop(1,t>life*.72?edge:hot)
    c.fillStyle=g
    c.beginPath()
    c.moveTo(-length,0)
    c.lineTo(-1,-width*.65)
    c.lineTo(width,0)
    c.lineTo(-2,width*.65)
    c.fill()
    c.restore()
  }
  c.globalCompositeOperation='lighter'
  bloom(c,0,0,67,48,edge,flash)
  bloom(c,0,0,36,32,hot,Math.min(1,flash*2))
  bloom(c,0,0,114,4,hot,flash)
  bloom(c,0,0,4,46,hot,flash*.68)
  c.restore()
}
