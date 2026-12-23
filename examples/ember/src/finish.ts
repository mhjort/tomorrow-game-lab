// How a duel ends: the loser's collapse and each winner's celebration.
// Plain numbers, so the 3D rigs, the painting and the tests share one timeline.
const clamp=(x:number)=>Math.min(1,Math.max(0,x))
const smooth=(x:number)=>{const u=clamp(x);return u*u*(3-2*u)}
export type Vec=readonly [number,number,number]

/** Ticks at which each part strikes the boards. */
export const landing={hips:25,back:35,head:39,arms:44,heels:50}
/** Everything has come to rest. */
export const settled=88

/** Eased between keys. A 'drop' key is approached at gathering speed, like a falling weight. */
type Key=readonly [tick:number,value:number,ease?:'drop'|'slow']
function track(t:number,keys:readonly Key[]){
  let [start,from]=keys[0]!
  for(const [end,to,ease] of keys){
    if(t<end){
      const u=clamp((t-start)/(end-start))
      return from+(to-from)*(ease==='drop'?u*u:ease==='slow'?1-(1-u)**2:smooth(u))
    }
    start=end;from=to
  }
  return from
}
// A dead weight rebounds once, a little, and stops.
const bounce=(t:number,start:number,length:number)=>{
  const u=clamp((t-start)/length)
  return 4*u*(1-u)
}

/**
 * Knees buckle, the hips hit first, then the back, the head and the arms. The legs
 * slide out last. Pitches are absolute: 0 stands upright, -PI/2 lies on the back.
 */
export function fallPose(t:number){
  const flat=-Math.PI/2
  return {
    /** Takes over from the standing pose. */
    weight:smooth(t/11),
    /** Hips from standing height (0) to resting on the boards (1). */
    drop:track(t,[[2,0],[landing.hips,1,'drop']]),
    rebound:5*bounce(t,landing.hips,9),
    travel:track(t,[[0,0],[landing.hips,-92],[46,-112,'slow']]),
    pelvis:track(t,[[0,0],[8,-.1],[landing.hips,-.86,'drop'],[landing.back,flat]]),
    chest:track(t,[[0,0],[7,-.3],[landing.hips,-.72],[landing.back,flat,'drop'],[landing.back+5,flat+.07,'slow'],[landing.back+11,flat,'drop']]),
    // Whipped back by the blow, chin tucked on the way down, then loose.
    head:track(t,[[0,0],[6,-.62,'slow'],[20,-.38],[landing.back,-1.08],[landing.head,flat,'drop'],[landing.head+5,flat+.13,'slow'],[landing.head+11,flat,'drop']]),
    turn:track(t,[[landing.head+3,0],[72,.52]]),
    /** Feet: planted, thrown up as the back lands, then dropped and slid out. */
    kickNear:track(t,[[landing.hips-2,0],[landing.back,34,'slow'],[landing.heels-2,0,'drop']])+3*bounce(t,landing.heels-2,7),
    kickFar:track(t,[[landing.hips+1,0],[landing.back+3,20,'slow'],[landing.heels,0,'drop']]),
    /** Hip-to-ankle span as each leg slackens. */
    slide:track(t,[[landing.hips-4,0],[landing.heels+2,.55],[settled,1]]),
    /** Toes rise as the heels take the weight, then loll outward. */
    toes:track(t,[[14,0],[landing.back,-.95],[landing.heels,-1.2]]),
    splay:track(t,[[landing.back,0],[landing.heels+4,.35],[settled,.72]]),
    /** Arms trail above the body, then slap down. */
    fling:track(t,[[2,0],[landing.hips-4,1]]),
    slap:track(t,[[landing.back-4,0],[landing.arms,1,'drop']]),
    armBounce:5*bounce(t,landing.arms,8)
  }
}
export type Fall=ReturnType<typeof fallPose>

export type Hero='ren'|'aya'|'sora'
/** The winner watches the body land before letting go. */
export const pause=34
/** The outburst plays once. Then the arms come down over `ease` ticks. */
export const calm={ren:{start:150,ease:46},aya:{start:142,ease:40},sora:{start:146,ease:54}}
const mix=(a:number,b:number,u:number)=>a+(b-a)*u
const blend=(a:Vec,b:Vec,u:number):Vec=>[mix(a[0],b[0],u),mix(a[1],b[1],u),mix(a[2],b[2],u)]
// Swing a hand between high and low around the front of the body, not through the shoulder.
function swing(a:Vec,b:Vec,u:number):Vec{
  const [x,y,z]=blend(a,b,u),bow=4*u*(1-u)*Math.abs(a[1]-b[1])
  return [x+.12*bow,y,z+.36*bow]
}
const chance=(k:number,seed:number,salt:number)=>{
  const x=Math.sin(k*12.9898+seed*78.233+salt*37.719)*43758.5453
  return x-Math.floor(x)
}
/** Hold one of several values, then move on at an uneven moment, as eyes and weight do. */
function wander(t:number,seed:number,salt:number,slot:number,move:number,choices:readonly number[]){
  const k=Math.floor(t/slot),at=(slot-move)*chance(k,seed,salt)
  const pick=(n:number)=>n<0?choices[0]!:choices[Math.floor(chance(n,seed,salt+.5)*choices.length)]!
  return mix(pick(k-1),pick(k),smooth((t-k*slot-at)/move))
}
const resting:Record<Hero,{near:Vec,far:Vec,nearElbow:Vec,farElbow:Vec,salute:Vec,clench:Vec}>={
  // Both arms loose.
  ren:{near:[.075,-.235,.045],far:[.06,-.232,.05],nearElbow:[.7,-.1,-.7],farElbow:[.7,-.1,-.7],salute:[.05,.225,.07],clench:[-.01,.01,.16]},
  // A hand on the hip.
  aya:{near:[.075,-.235,.045],far:[.005,-.19,.03],nearElbow:[.6,-.1,-.8],farElbow:[1,-.15,-.4],salute:[.1,.235,.05],clench:[.0,.02,.15]},
  // Both fists on the belt.
  sora:{near:[.0,-.2,.05],far:[.0,-.2,.05],nearElbow:[1,-.1,-.4],farElbow:[1,-.1,-.4],salute:[.1,.135,.045],clench:[-.01,.0,.16]}
}
// Gestures come one to a slot, at an uneven moment, so a pause lasts 1.5 to 6 seconds.
const slot=360,gestures=['salute','nod','clench','breath'] as const

/** After the outburst: catch the breath, shift the weight, look around and now and then gesture. */
function restPose(hero:Hero,t:number,seed:number){
  const r=resting[hero]
  // Panting slows to quiet breathing over the first ten seconds.
  const effort=Math.exp(-t/240)
  const breath=Math.sin(.05*t-14*effort)*(.45+.55*effort)
  const gaze=wander(t,seed,1,190,20,[1,0,0,.45])
  const weight=wander(t,seed,2,270,56,[1,-1,.2])
  const k=Math.floor(t/slot),size=.72+.28*chance(k,seed,5),length=84+34*chance(k,seed,6)
  const u=t-k*slot-50-(slot-220)*chance(k,seed,4)
  // Alternate between two pairs, so the same gesture never comes twice in a row.
  const name=gestures[2*(k%2)+Number(chance(k,seed,3)<.5)]!
  const held=smooth(u/24)*(1-smooth((u-length+30)/30))
  const at=(which:typeof name)=>which===name?held*size:0
  const salute=held*Number(name==='salute')*(.88+.12*size),nod=at('nod'),clench=at('clench'),deep=at('breath')
  const pump=clench*Math.sin(Math.PI*clamp((u-20)/16))
  const skip=hero==='aya'?clamp((u-26)/18):0
  const loose:Vec=[r.near[0]+.01*weight+.02*deep,r.near[1]+.006*breath,r.near[2]+.012*Math.sin(t*.023+seed)]
  const hand:[number,number,number]=[...blend(swing(loose,r.salute,salute),r.clench,clench)]
  // Aya waves. The others tighten the fist.
  if(hero==='aya')hand[0]+=.045*salute*Math.sin(u*.2)
  hand[1]-=.035*pump
  const lift:Vec=[.9,-.2,.3]
  return {
    dip:1+2*Math.abs(weight)-1.5*breath+7*pump-3*deep,
    hop:clench*15*4*skip*(1-skip),tuck:.35*clench*Math.sin(Math.PI*skip),
    shift:8*weight+7*nod,
    lean:-.03+.02*breath+.17*nod-.1*deep+.05*pump,
    turn:-.86-.09*weight+.36*nod,
    tilt:.045*weight,
    headPitch:mix(-.03,.3,gaze)*(1-nod)*(1-deep)+.42*nod-.3*deep+.02*breath+.1*pump-.07*salute,
    headTurn:mix(mix(-.98,-.34,gaze),-.3,nod),
    near:hand,far:blend(r.far,[r.far[0]+.02,r.far[1]-.01,r.far[2]],deep),
    nearElbow:blend(blend(r.nearElbow,hero==='sora'?[1,-.45,.1]:lift,Math.min(1,salute*1.3)),[.35,-1,-.1],Math.min(1,clench*1.3)),farElbow:r.farElbow
  }
}

/**
 * Hands are offsets from the shoulders in fractions of height: [outward, up, forward].
 * Each routine opens from guard and plays once. `seed` varies the rest from win to win.
 */
export function cheerPose(hero:Hero,tick:number,seed=0){
  const t=tick-pause,open=smooth(t/20)
  const beat=Math.max(0,t-18),live=t>18
  const pulse=(start:number,rise:number,fall:number)=>live?smooth((beat-start)/rise)*(1-smooth((beat-start-rise)/fall)):0
  const sway=Math.sin(t*.055),breath=Math.sin(t*.085)
  const pose={
    weight:open,
    /** The feet step in one after the other. */
    rear:smooth(t/13),front:smooth((t-11)/13),
    rearLift:9*Math.sin(Math.PI*clamp(t/13)),frontLift:11*Math.sin(Math.PI*clamp((t-11)/13)),
    dip:0,hop:0,tuck:0,shift:0,lean:-.05,turn:-.92,tilt:.03*sway,headPitch:-.06+.02*breath,headTurn:-.86+.06*sway,
    near:[.1,-.1,.1] as Vec,far:[.06,-.12,.1] as Vec,
    nearElbow:[.8,-.5,-.2] as Vec,farElbow:[.8,-.5,-.2] as Vec
  }
  if(hero==='ren'){
    // Two driving punches at the sky, then the fist stays up a while. The other rests on his belt.
    const cock=Math.max(pulse(0,9,7),pulse(27,8,7))
    const lift=live?1-cock:0
    pose.near=blend([.05,-.02,.1],[.035,.262+.004*breath,.03],lift)
    pose.nearElbow=blend([.7,-.7,-.2],[.9,.1,.35],lift)
    pose.far=[.055,-.2,.075]
    pose.farElbow=[1,-.1,-.45]
    const drive=Math.max(pulse(13,6,14),pulse(39,6,20))
    pose.dip=13*cock-3*drive
    pose.lean=.1*cock-.13*drive-.05
    pose.headPitch-=.2*drive-.1*cock
  }else if(hero==='aya'){
    // Two light hops with both arms thrown wide, then a fist held high.
    for(const start of [0,40]){
      const u=clamp((beat-start-9)/22)
      if(live){
        pose.hop+=(start?34:44)*4*u*(1-u)
        pose.tuck+=Math.sin(Math.PI*u)
        pose.dip+=17*pulse(start,8,6)+15*pulse(start+30,4,13)
      }
    }
    const up=live?smooth((beat-5)/9)*(1-smooth((beat-72)/20)):0
    const rest=live?1-up:.0
    const wave=.02*Math.sin(t*.11)
    pose.near=blend([.09,-.02,.13],blend([.05+wave,.25,.04],[.125+wave,.225,.03],up),live?Math.max(up,.0)+rest:0)
    pose.nearElbow=blend([.7,-.7,-.1],[.9,-.2,.3],open)
    pose.far=blend([.065,-.165,.06],[.135-wave,.215,.03],up)
    pose.farElbow=blend([1,-.15,-.4],[.9,-.2,.3],up)
    pose.lean=-.05-.1*up;pose.headPitch-=.12*up
    pose.tilt=.045*sway*rest+.05*rest
  }else{
    // He opens his arms to the temple, then pulls both fists in and roars.
    const flex=live?smooth((beat-34)/13):0
    const shake=flex*.006*Math.sin(t*1.1)*pulse(46,8,42)
    const wide:Vec=[.215,.08+.008*breath,.1],curl:Vec=[.1+shake,.135+shake,.045]
    pose.near=blend([.09,-.05,.12],blend(wide,curl,flex),open)
    pose.far=blend([.09,-.05,.12],blend(wide,curl,flex),open)
    pose.nearElbow=blend([.3,-1,-.2],[1,-.45,.1],flex);pose.farElbow=pose.nearElbow
    pose.dip=11*pulse(28,9,12)+2*breath
    pose.lean=-.08-.1*flex+.13*pulse(28,9,10)
    pose.headPitch-=.17*flex-.1*pulse(28,9,10)
  }
  const {start,ease}=calm[hero],after=t-start
  if(after<=0)return pose
  const u=smooth(after/ease),rest=restPose(hero,after,seed)
  for(const key of ['dip','hop','tuck','shift','lean','turn','tilt','headPitch','headTurn'] as const)pose[key]=mix(pose[key],rest[key],u)
  // The arms sink a little after one another.
  const late=smooth((after-7)/ease)
  pose.near=swing(pose.near,rest.near,u);pose.far=swing(pose.far,rest.far,late)
  pose.nearElbow=blend(pose.nearElbow,rest.nearElbow,u);pose.farElbow=blend(pose.farElbow,rest.farElbow,late)
  return pose
}
export type Cheer=ReturnType<typeof cheerPose>
