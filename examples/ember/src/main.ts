import {hitStop,lifetime} from './impact.ts'
import * as T from 'three/webgpu'
import {createRenderer} from './engine/renderer.ts'
import {createLoop} from './engine/loop.ts'
import {installTestHooks} from './engine/testHooks.ts'
import {paint, surface} from './paint.ts'

import {createLoadingScreen} from './engine/loading.ts'
import {loadModels} from './engine/assets.ts'
import {animate,motion} from './motion.ts'
import {createArena} from './arena.ts'
import {TEST_MODE} from './engine/renderer.ts'

const flat=document.querySelector<HTMLButtonElement>('#flat')!
const depth=document.querySelector<HTMLButtonElement>('#depth')!
let mode3D=true
function choose(useDepth:boolean,save=true){
  mode3D=useDepth
  flat.setAttribute('aria-pressed',String(!useDepth))
  depth.setAttribute('aria-pressed',String(useDepth))
  if(save&&!TEST_MODE){
    try{localStorage.setItem('ember.graphics',useDepth?'3d':'2d')}catch{ /* Private browsing */ }
  }
}
if(!TEST_MODE){
  try{mode3D=localStorage.getItem('ember.graphics')!=='2d'}catch{ /* Storage unavailable */ }
}
choose(mode3D,false)
flat.onclick=()=>choose(false)
depth.onclick=()=>choose(true)

function fighter(x:number){
  return {x,hp:100,guard:false,stun:0,move:'',age:0,walk:0,jump:0,height:0,drift:0}
}
export type Fighter=ReturnType<typeof fighter>
const fighterButton=document.querySelector<HTMLButtonElement>('#fighter')!
fighterButton.onclick=()=>input({type:'down',code:'KeyC'})
function initial(aya=false){
  return {aya,player:fighter(423),cpu:fighter(857),phase:'ready',time:0,clock:0,
    airContact:false,airImpact:false,freeze:0,fx:0,hitSeed:0,direction:1,heavy:false,hitX:0,hitY:0,blocked:false}
}
export type State=ReturnType<typeof initial>
export type Action={type:'down'|'up',code:string}|{type:'reset'}
let s=initial()
let renMotion=motion(s.player.x),soraMotion=motion(s.cpu.x)
const keys=new Set<string>()
let jumpPressed=false
let audio:AudioContext|undefined
function sound(start:number,end:number,duration:number){
  if(!audio)return
  const o=audio.createOscillator(),g=audio.createGain(),t=audio.currentTime
  o.type='triangle'
  o.frequency.setValueAtTime(start,t).exponentialRampToValueAtTime(end,t+duration)
  g.gain.setValueAtTime(.32,t).exponentialRampToValueAtTime(.001,t+duration)
  o.connect(g).connect(audio.destination)
  o.start();o.stop(t+duration)
}
function input(a:Action):false|void{
  if(a.type==='down'&&a.code==='KeyV'){choose(!mode3D);return}
  if(a.type==='down'&&a.code==='KeyC'){
    s.aya=!s.aya
    fighterButton.setAttribute('aria-pressed',String(s.aya))
    return
  }
  if(a.type==='reset'||(a.type==='down'&&a.code==='KeyR')){
    jumpPressed=false;keys.clear();s=initial(s.aya);renMotion=motion(s.player.x);soraMotion=motion(s.cpu.x);return
  }
  if(a.type==='up'){keys.delete(a.code);return}
  if(a.code==='KeyW'||a.code==='ArrowUp'){
    if(!keys.has(a.code)&&!s.player.jump)jumpPressed=true
  }else if(!['KeyA','KeyD','ArrowLeft','ArrowRight','KeyJ','KeyK','KeyL'].includes(a.code))return false
  keys.add(a.code)
  if(s.phase==='ready')s.phase='fight'
}
addEventListener('keydown',e=>{
  if(e.code==='ArrowUp')e.preventDefault()
  if(e.repeat)return
  audio??=new AudioContext()
  input({type:'down',code:e.code})
})
addEventListener('keyup',e=>input({type:'up',code:e.code}))
addEventListener('blur',()=>{keys.clear();jumpPressed=false})

function act(f:Fighter,dir:number,guard:boolean,attack:string){
  f.guard=false
  if(!dir||attack||guard||f.stun||f.move)f.walk=0
  if(f.stun){f.stun--;return}
  if(f.move){
    if(++f.age >= (f.move==='kick'?41:22)) f.move=''
    return
  }
  if(guard)f.guard=true
  else if(attack){
    f.move=attack;f.age=0
    sound(140,32,.12)
  }else if(dir){
    f.x+=dir
    f.walk+=dir*.045
  }else f.walk=0
}
function strike(f:Fighter,b:Fighter,d:number){
  const air=f.move==='airKick'
  const kick=air||f.move==='kick'
  const active=air?!s.airContact&&f.age>=5&&f.age<=10&&f.height>0:f.age===(kick?15:7)
  if(!f.move||!active||Math.abs(b.x-f.x)>(air?196:kick?222:163))return
  // The lifted legs clear a kick before the torso clears a jab.
  if(b.height>(kick?100:118))return
  // End the active window on first contact, including a block.
  if(air)s.airContact=true
  s.blocked=b.guard
  s.airImpact=air&&!b.guard
  s.freeze=hitStop(s.blocked,kick,s.airImpact)
  s.direction=d;s.heavy=kick;s.hitSeed=s.time
  s.fx=lifetime;s.hitX=b.x-(b.guard?51:8)*d;s.hitY=air?417-.55*f.height:kick?417:357
  sound(b.guard?950:290,b.guard?350:35,.19)
  b.x+=d*(b.guard?10:kick?45:18)
  if(b.guard)return
  if(air)sound(116,38,.32)
  b.move='';b.stun=air?28:kick?21:13
  b.hp=Math.max(0,b.hp-(air?28:kick?18:10))
  s.hitX+=d*(kick?29:13)
  if(!b.hp){s.phase=d===1?'Victory':'Defeat';sound(155,24,.9)}
}
function update(){
  if(s.freeze){s.freeze--;return}
  s.time++
  if(s.fx)s.fx--
  // Carry the defender back another 45 units after the flying kick connects.
  const elapsed=s.time-s.hitSeed
  if(s.airImpact&&elapsed<=9)s.cpu.x=Math.min(1170,s.cpu.x+10-elapsed)
  const fighting=s.phase==='fight'
  if(fighting)fight()
  else if(s.player.jump)advanceJump(s.player,0)
  animate(renMotion,s.player,1,s.time,!fighting)
  animate(soraMotion,s.cpu,-1,s.time,!fighting)
  if(mode3D)arena.pose(s,renMotion,soraMotion)
}
function advanceJump(f:Fighter,dir:number){
  // A run carries into the leap. Steering bends the arc instead of switching it.
  if(!f.jump)f.drift=dir*4.6
  else if(dir)f.drift+=.4*(dir*4.6-f.drift)
  else f.drift*=.965
  // Forty fixed ticks of flight, followed by a short landing compression.
  f.jump++
  if(f.jump>=47)f.jump=0
  const t=Math.min(1,f.jump/40)
  f.height=132*4*t*(1-t)
  // Shorten the wind-up near touchdown and retract through landing.
  const minimumAge=f.height?Math.max(0,f.jump-34):10+f.jump-40
  if(f.move==='airKick'){
    f.age=Math.max(f.age+1,minimumAge)
    if(!f.jump)f.move=''
  }else if(f.height&&!f.stun&&f.hp&&s.phase==='fight'&&keys.has('KeyK')){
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
function fight(){
  const {player:p,cpu:c}=s,gap=c.x-p.x,t=++s.clock
  const right=keys.has('KeyD')||keys.has('ArrowRight'),left=keys.has('KeyA')||keys.has('ArrowLeft')
  const dir=Number(right)-Number(left)
  if(jumpPressed&&!p.jump&&!p.move&&!p.stun){
    advanceJump(p,dir)
    sound(125,330,.14)
  }else if(p.jump)advanceJump(p,dir)
  else act(p,4.6*dir,keys.has('KeyL'),keys.has('KeyJ')?'jab':keys.has('KeyK')?'kick':'')
  jumpPressed=false
  const cycle=t%172
  const defend=cycle>=98&&cycle<128
  const attack=cycle===54||cycle===144||cycle===12
  act(c,gap>147?-2.65:cycle>80&&cycle<98?2:0,defend&&gap<240,
    attack&&gap<226?(gap>158||cycle===54?'kick':'jab'):'')
  if(c.x-p.x<104){
    const mid=(c.x+p.x)/2
    p.x=mid-52;c.x=mid+52
  }
  strike(p,c,1);strike(c,p,-1)
  p.x=Math.min(1066,Math.max(110,p.x));c.x=Math.min(1170,Math.max(214,c.x))
}
const loading=createLoadingScreen()
const [{renderer,backend},models]=await loading.parallel('Loading fighters…',[
  {weight:.2,run:()=>createRenderer({container:document.querySelector<HTMLElement>('#stage')!})},
  {weight:.8,run:progress=>loadModels(['ren','sora','aya'],progress)}
])
renderer.setPixelRatio(1);renderer.setSize(surface.width,surface.height,false)
const scene=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,.1,10)
camera.position.z=1
const texture=new T.CanvasTexture(surface)
texture.colorSpace=T.SRGBColorSpace;texture.generateMipmaps=false;texture.minFilter=T.LinearFilter
scene.background=texture
const arena=createArena(texture,models.ren!,models.sora!,models.aya!)
function render(){
  if(mode3D){
    arena.draw(renderer,s,renMotion,soraMotion)
    return
  }
  paint(s);texture.needsUpdate=true
  renderer.render(scene,camera)
}
const loop=createLoop({renderer,update,render})
const api=installTestHooks({backend,loop,getState:()=>({...s,graphics:mode3D?'3D':'2D'}),input})
render();loading.done();api.ready=true;loop.start()
