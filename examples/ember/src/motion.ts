import type {Fighter} from './duel.ts'
import {fallPose,landing,settled} from './finish.ts'

export const segments=20
const stepDistance=46
const clamp=(x:number)=>Math.min(1,Math.max(0,x))
function smooth(x:number){
  const u=clamp(x)
  return u*u*(3-2*u)
}
export function motion(x:number){
  return {x,guard:0,walk:0,travel:0,fall:0,cheer:0,cheerSeed:0,age:0,phase:.5,weightShift:0,sway:0,height:0,drift:0,sink:0,sinkVelocity:0,vary:[0,0,0],impact:0,stun:0,move:'',weight:0,recoil:0,
    cloth:[0,1].map(tail=>Array.from({length:segments+1},(_,i)=>({
      x:-i*(tail?5.8:7.4),y:-i*(tail?2.4:.9),angle:tail?-.42:-.16,velocity:0
    })))}
}
const fraction=(x:number)=>x-Math.floor(x)
export type Motion=ReturnType<typeof motion>

// A damped hinge at each link transmits neck movement down the silk.
// Integrate on simulation ticks so pausing and camera switches preserve the pose.
export function animate(m:Motion,f:Fighter,d:number,time:number,finished:boolean,won=false){
  const dx=(f.x-m.x)*d
  m.x=f.x
  m.guard+=Math.max(-.25,Math.min(.33,Number(f.guard)-m.guard))
  const walking=!!f.walk&&!finished&&Math.abs(dx)>.01&&!f.stun
  if(walking){
    // Start by moving the foot nearest the destination. Preserve the
    // support foot on reversals and ramp in the lift over the first step.
    if(!m.walk)m.phase=dx>0?1.5:.5
    else if(m.walk<1){
      // Resume at the supporting foot's actual position after a short pause.
      const support=Math.floor(m.phase)
      m.phase=support+.5+(m.phase-support-.5)*smooth(m.walk)
    }
    m.phase=(m.phase+dx/stepDistance+2)%2
    m.travel=Math.min(stepDistance/2,m.travel+Math.abs(dx))
    m.walk=1
  }else{
    m.walk=Math.max(0,m.walk-.125)
    if(!m.walk)m.travel=0
  }
  // Lean into travel while keeping the shoulders quiet over the feet.
  const transfer=walking?clamp(Math.abs(dx)/4.6)*Math.sign(dx)*.46+.12*Math.cos(m.phase*Math.PI):0
  m.sway=.48*m.sway+.13*(transfer-m.weightShift)
  m.weightShift+=m.sway
  if(f.stun>m.stun)m.impact=f.stun>14?1:.7
  m.stun=f.stun
  m.recoil+=.52*(m.impact-m.recoil)
  m.impact*=.84
  const climb=f.height-m.height
  if(f.jump===1){
    // No two leaps match: tuck, trailing heel and arm float each differ a little.
    m.vary=[12.9898,78.233,37.719].map(k=>2*fraction(Math.sin(time*k+f.x*.137)*43758.5453)-1)
  }
  m.drift+=f.height?.2*(dx-m.drift):-.13*m.drift
  // Touchdown hands the fall to a damped spring in the knees. It outlasts the
  // rules' landing, so she is still settling when control returns.
  if(m.height&&!f.height)m.sinkVelocity+=Math.min(19,m.height+6)
  m.sinkVelocity+=-.085*m.sink-.33*m.sinkVelocity
  m.sink+=m.sinkVelocity
  if(!f.jump&&Math.abs(m.sink)+Math.abs(m.sinkVelocity)<.01)m.sink=m.sinkVelocity=0
  m.height=f.height
  // Knocked out in the air: go limp, but keep the landing for the boards.
  if(!f.hp)m.fall=Math.min(f.height?10:settled,m.fall+1)
  // No two wins rest alike.
  if(won&&!m.cheer)m.cheerSeed=time%997
  if(won&&!f.jump)m.cheer++
  if(f.move&&f.hp&&!f.stun&&!finished){
    m.age=f.age;m.move=f.move;m.weight=1
  }else if(m.move){
    // Fade the interrupted pose without jumping ahead to the contact frame.
    m.weight=Math.max(0,m.weight-.16)
    if(!m.weight)m.move=''
  }
  const {j,k}=action(m)
  // Lying down, the silk drapes over the shoulder and spreads along the boards.
  const slack=smooth((m.fall-landing.hips)/20)
  const impulse=Math.max(-.9,Math.min(.6,dx*.076))+.22*j+.34*k-.32*m.recoil
  for(const [tail,nodes] of m.cloth.entries()){
    const length=tail?6.35:7.7
    // Silk streams down on the way up and lifts on the way down.
    const base=(tail?-.47:-.14)-Math.max(-.6,Math.min(.6,climb*.05))
    nodes[0]!.angle=base+impulse
    for(let i=1;i<=segments;i++){
      const n=nodes[i]!,p=nodes[i-1]!
      const flutter=Math.sin(time*.099-i*.36+tail*.9+d)*.47
      const loose=.56*p.angle+.44*(base+flutter+.39*impulse)
      const target=loose+slack*((i<5?-.75:.03*Math.sin(i*1.3))-loose)
      n.velocity=.66*n.velocity+.18*(target-n.angle)
      n.angle+=n.velocity
      n.x=p.x-length*Math.cos(n.angle)
      n.y=p.y+length*Math.sin(n.angle)
    }
  }
}

// The knee loads first. Hips lead the heel, shoulders and arms trail it.
export function airKickPose(age:number,weight=1){
  const pulse=(start:number,peak:number,hold:number,end:number)=>
    weight*smooth((age-start)/(peak-start))*(1-smooth((age-hold)/(end-hold)))
  const load=pulse(0,2,2,5)
  const drive=pulse(1,5,6,14)
  const extension=pulse(2,5,10,16)
  const sweep=pulse(2,7,8,16)
  const recover=pulse(9,13,13,16)
  return {load,drive,extension,sweep,recover,
    shift:24*drive-8*load-6*recover,
    lean:.16*load-.54*drive-.16*sweep+.12*recover}
}

export function action(m:Motion){
  const age=m.age
  const kick=m.move==='kick',jab=m.move==='jab'
  const air=airKickPose(age,m.move==='airKick'?m.weight:0)
  const k=kick?smooth((age-10)/5)*(1-smooth((age-17)/8)):0
  const j=jab?smooth((age-2)/5)*(1-smooth((age-8)/11)):0
  const chamber=kick?smooth((age-2)/9)*(1-smooth((age-21)/12)):0
  const wind=kick?Math.sin(Math.PI*clamp(age/12)):jab?Math.sin(Math.PI*clamp(age/5)):0
  const fall=fallPose(m.fall).weight
  const w=m.weight
  return {air,k:k*w+air.extension,j:j*w,chamber:chamber*w,wind:wind*w,fall}
}

// The support foot cancels the fighter's travel. Interpolate the swinging
// foot in arena space so its speed reaches zero before taking weight.
export function footwork(m:Motion,front:boolean){
  const phase=(m.phase+(front?0:1))%2
  const support=phase<1
  const t=phase%1
  // Ease only the ends of the swing to avoid a fast flick through mid-step.
  const ramp=.2
  const edge=Math.min(t,1-t)
  const distance=(edge<ramp?edge*edge/(2*ramp):edge-ramp/2)/(1-ramp)
  const progress=t<.5?distance:1-distance
  const slide=stepDistance*(support ? .5-t : 2*progress-t-.5)
  const arc=support?0:Math.sin(Math.PI*t)**2
  const weight=smooth(m.walk)
  const lift=arc*weight*smooth(m.travel/(stepDistance*.4))
  return {slide:slide*weight,lift:lift*(front?5:3.5),roll:lift*Math.cos(Math.PI*t)*.075}
}

// Rise and fall use different shapes, and no two parts peak together. The boots
// stay on the boards while the legs drive the hips up, then each knee follows.
export function jumpPose(f:Fighter){
  const t=f.jump
  const to=(start:number,end:number)=>t?smooth((t-start)/(end-start)):0
  const load=to(0,2.5)*(1-to(3,8))
  const launch=to(2,6)*(1-to(9,18))
  const front=to(5,14)*(1-to(21,35))
  const rear=to(9,19)*(1-to(26,38))
  const float=to(13,24)*(1-to(33,45))
  const trail=to(5,13)*(1-to(20,30))
  const lead=to(24,33)*(1-to(35,40))
  const land=t>40?Math.sin((t-40)*Math.PI/7):0
  return {load,launch,front,rear,float,trail,lead,land,
    plantFront:t?1-to(3,7):0,plantRear:t?1-to(5,10):0}
}
