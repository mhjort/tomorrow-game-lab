// The rules of the duel. No DOM or rendering here, so tests/balance.test.ts can
// play thousands of rounds in seconds.

/** Ticks the impact burst stays on screen. */
export const lifetime=23
export function hitStop(blocked:boolean,heavy:boolean,airImpact:boolean){
  return blocked?2:airImpact?9:heavy?6:4
}

export interface Style{speed:number,tempo:number,power:number}
/** Aya trades damage for speed. Tempo scales how fast an attack plays, start to finish. */
export const styles={
  ren:{speed:4.6,tempo:1,power:1},
  aya:{speed:5.8,tempo:1.25,power:.82},
  sora:{speed:4,tempo:1,power:1}
} satisfies Record<string,Style>

/** Contact and end are ages on the pose timeline, shared by every fighter. */
export const moves={
  jab:{contact:7,end:22,reach:163,damage:10,stun:13,push:18},
  kick:{contact:15,end:41,reach:222,damage:18,stun:21,push:45},
  airKick:{contact:5,end:16,reach:196,damage:24,stun:28,push:45}
}
export type Move=keyof typeof moves

function fighter(x:number){
  return {x,hp:100,guard:false,stun:0,move:'' as Move|'',age:0,walk:0,jump:0,height:0,drift:0}
}
export type Fighter=ReturnType<typeof fighter>

export type Plan='close'|'jab'|'kick'|'guard'|'retreat'|'dodge'|'counter'|'press'|'wait'
export function initial(aya=false){
  return {aya,player:fighter(423),cpu:fighter(857),phase:'ready',time:0,clock:0,
    airContact:false,airImpact:false,freeze:0,fx:0,hitSeed:0,direction:1,heavy:false,hitX:0,hitY:0,blocked:false,
    // Sora's current intention, how long he keeps it, and what he has seen of the player.
    plan:'close' as Plan,planTicks:30,swift:false,roll:1,seen:{jab:0,kick:0,air:0,guard:0}}
}
export type State=ReturnType<typeof initial>
export interface Controls{dir:number,jump:boolean,guard:boolean,jab:boolean,kick:boolean}
export type Sound=(start:number,end:number,duration:number)=>void

/** Damage after the attacker's power, in whole points. */
export function damage(move:Move,style:Style){return Math.round(moves[move].damage*style.power)}

function act(f:Fighter,style:Style,dir:number,guard:boolean,attack:'jab'|'kick'|'',sound:Sound,tell=1){
  f.guard=false
  if(!dir||attack||guard||f.stun||f.move)f.walk=0
  if(f.stun){f.stun--;return}
  if(f.move){
    // Bring the knee up at full speed, then hold it there. Slowing the whole
    // wind-up would hide the cue for most of the time it is meant to give.
    f.age+=style.tempo*(f.move==='kick'&&f.age>=6&&f.age<10?tell:1)
    if(f.age>=moves[f.move].end)f.move=''
    return
  }
  if(guard)f.guard=true
  else if(attack){
    f.move=attack;f.age=0
    sound(140,32,.12)
  }else if(dir){
    f.x+=dir*style.speed
    f.walk+=dir*style.speed*.045
  }else f.walk=0
}

/** A raised guard covers the head and chest. A standing kick goes in underneath. */
export function guarded(b:{guard:boolean},move:Move){return b.guard&&move!=='kick'}

function strike(s:State,f:Fighter,b:Fighter,d:number,style:Style,before:number,sound:Sound){
  if(!f.move)return
  const move=f.move,rule=moves[move]
  const air=move==='airKick',kick=move!=='jab'
  // Tempo can step past the contact age, so look for the tick that crosses it.
  const active=air?!s.airContact&&f.age>=5&&f.age<=10&&f.height>0:before<rule.contact&&f.age>=rule.contact
  if(!active||Math.abs(b.x-f.x)>rule.reach)return
  // The lifted legs clear a kick before the torso clears a jab.
  if(b.height>(kick?100:118))return
  // End the active window on first contact, including a block.
  if(air)s.airContact=true
  const blocked=guarded(b,move)
  s.blocked=blocked
  s.airImpact=air&&!blocked
  s.freeze=hitStop(blocked,kick,s.airImpact)
  s.direction=d;s.heavy=kick;s.hitSeed=s.time
  s.fx=lifetime;s.hitX=b.x-(blocked?51:8)*d;s.hitY=air?417-.55*f.height:kick?417:357
  sound(blocked?950:290,blocked?350:35,.19)
  b.x+=d*(blocked?10:rule.push)
  if(blocked){
    // Sora answers a blocked attack while the arm is still coming back.
    if(b===s.cpu&&random(s)<.85)plan(s,'jab',3)
    return
  }
  if(air)sound(116,38,.32)
  b.move='';b.guard=false;b.stun=Math.round(rule.stun*style.power)
  b.hp=Math.max(0,b.hp-damage(move,style))
  if(b===s.cpu)s.planTicks=0
  s.hitX+=d*(kick?29:13)
  if(!b.hp){s.phase=d===1?'Victory':'Defeat';sound(155,24,.9)}
}

/** Sora holds his raised knee at this fraction of full speed. It is the cue to step back, jump or jab first. */
const tell=.2
const recovery=12

// The legs need clear air to swing, so a jumping kick is no quicker than a standing one.
const airborne=10

// Forty fixed ticks of flight, followed by a short landing compression.
function advanceJump(s:State,f:Fighter,dir:number,kick:boolean,sound:Sound){
  const speed=s.aya?styles.aya.speed:styles.ren.speed
  // A run carries into the leap. Steering bends the arc instead of switching it.
  if(!f.jump)f.drift=dir*speed
  else if(dir)f.drift+=.4*(dir*speed-f.drift)
  else f.drift*=.965
  f.jump++
  if(f.jump>=47)f.jump=0
  const t=Math.min(1,f.jump/40)
  f.height=132*4*t*(1-t)
  // Shorten the wind-up near touchdown and retract through landing.
  const minimumAge=f.height?Math.max(0,f.jump-34):10+f.jump-40
  if(f.move==='airKick'){
    f.age=Math.max(f.age+1,minimumAge)
    if(!f.jump)f.move=''
  }else if(f.jump>=airborne&&f.height&&!f.stun&&f.hp&&s.phase==='fight'&&kick){
    s.airContact=false
    f.move='airKick'
    f.age=minimumAge
    sound(215,48,.15)
  }
  f.walk=0
  f.guard=false
  if(f.stun)f.stun--
  else if(f.height)f.x+=f.drift
}

function random(s:State){
  // Mix in the duel itself, so a rematch played differently unfolds differently.
  s.roll=Math.imul(s.roll^Math.round(s.player.x)^s.clock<<8,0x5bd1e995)+0x6d2b79f5|0
  let t=Math.imul(s.roll^s.roll>>>15,s.roll|1)
  t^=t+Math.imul(t^t>>>7,t|61)
  return ((t^t>>>14)>>>0)/4294967296
}
function plan(s:State,next:Plan,ticks:number){s.plan=next;s.planTicks=ticks}

// Remember what the player leans on. Sora reads a repeated attack more often,
// so a new trick lands and a habit gets punished.
function watch(s:State,gap:number,started:boolean){
  const {seen,player:p,cpu:c}=s
  for(const key of ['jab','kick','air','guard'] as const)seen[key]*=.996
  if(p.guard)seen.guard=Math.min(3,seen.guard+.035)
  const threat=p.jump===1?'air':started&&(p.move==='jab'||p.move==='kick')?p.move:undefined
  if(!threat)return
  const alert=random(s)<Math.min(.85,.1+.32*seen[threat])
  seen[threat]=Math.min(3,seen[threat]+.8)
  if(!alert||c.stun||c.move)return
  // Flying kicks and repeated punches meet a raised guard. A standing kick is beaten by a faster
  // punch up close, or by stepping out and coming back in behind it.
  if(threat==='air'&&gap<330)plan(s,'guard',38)
  else if(threat==='jab'&&seen.jab>1.4&&gap<190)plan(s,'guard',24)
  else if(threat==='kick')plan(s,gap<158?'jab':'dodge',gap<158?1:30)
}

// Sora picks an intention for the current distance and leans toward whatever
// answers the player's recent habits.
function think(s:State,gap:number){
  const {seen,player:p}=s
  // Still time to cover up against a familiar leap he was too busy to answer at take-off.
  if(p.jump&&p.jump<26&&gap<260&&seen.air>1.2&&s.plan!=='guard')plan(s,'guard',34-p.jump)
  if(s.plan==='press'&&gap<150){plan(s,'jab',0);return}
  if(s.plan==='counter'&&gap<216){s.planTicks=0;return}
  // Hold the dodge until the leg has swung past.
  if(s.plan==='dodge'&&(s.player.move!=='kick'||s.player.age>moves.kick.contact)){plan(s,'counter',12);return}
  if(s.planTicks>0){s.planTicks--;return}
  const near=gap<150,mid=gap<214
  const options:[Plan,number,number][]=[
    ['close',mid?near?0:2:6,mid?14:26],
    ['wait',mid?.7:.8+.5*seen.kick,14],
    ['jab',gap<158?2.2+1.1*seen.kick:0,0],
    ['kick',mid?1.1+1.7*seen.guard:0,0],
    ['guard',mid?1+1.5*seen.jab:.2,30],
    ['retreat',near?.9+.5*seen.kick:.3,18]
  ]
  let pick=random(s)*options.reduce((sum,o)=>sum+o[1],0)
  for(const [next,weight,ticks] of options){
    pick-=weight
    if(pick<0){plan(s,next,Math.round(ticks*(.7+.6*random(s))));return}
  }
}

function fight(s:State,k:Controls,sound:Sound){
  const {player:p,cpu:c}=s,style=s.aya?styles.aya:styles.ren
  s.clock++
  const moving=p.move,before=p.age,cpuBefore=c.age
  if(p.jump||(k.jump&&!p.move&&!p.stun)){
    if(!p.jump)sound(125,330,.14)
    advanceJump(s,p,k.dir,k.kick,sound)
  }else act(p,style,k.dir,k.guard,k.jab?'jab':k.kick?'kick':'',sound)
  const gap=c.x-p.x
  watch(s,gap,!!p.move&&!moving)
  if(!c.stun&&!c.move)think(s,gap)
  const attack=s.planTicks?'':s.plan==='jab'||s.plan==='kick'?s.plan:s.plan==='counter'&&gap<216?'kick':''
  const walk=s.plan==='close'||s.plan==='press'||s.plan==='counter'?gap>112?-1:0:s.plan==='retreat'||s.plan==='dodge'&&gap<226?1:0
  const attacking=!!c.move
  // Only a kick thrown into someone's missed kick skips the slow wind-up.
  if(attack)s.swift=s.plan==='counter'
  act(c,styles.sora,walk,s.plan==='guard',attack,sound,s.swift?1:tell)
  // Breathe after each attack, so there is always a turn to take.
  // Against someone who keeps kicking he presses on instead: a punch beats the next wind-up.
  if(c.move&&!attacking){
    const press=s.seen.kick>1&&random(s)<.75
    plan(s,press?'press':'wait',press?30:recovery)
  }
  if(c.x-p.x<104){
    const mid=(c.x+p.x)/2
    p.x=mid-52;c.x=mid+52
  }
  strike(s,p,c,1,style,p.age>before?before:0,sound)
  strike(s,c,p,-1,styles.sora,c.age>cpuBefore?cpuBefore:0,sound)
  p.x=Math.min(1066,Math.max(110,p.x));c.x=Math.min(1170,Math.max(214,c.x))
}

/** Advance one fixed tick. Returns false while the hit-stop holds the pose. */
export function advance(s:State,k:Controls,sound:Sound=()=>{}){
  if(s.freeze){s.freeze--;return false}
  s.time++
  if(s.fx)s.fx--
  // Carry the defender back another 45 units after the flying kick connects.
  const elapsed=s.time-s.hitSeed
  if(s.airImpact&&elapsed<=9)s.cpu.x=Math.min(1170,s.cpu.x+10-elapsed)
  if(s.phase==='fight')fight(s,k,sound)
  else if(s.player.jump)advanceJump(s,s.player,0,false,sound)
  return true
}
