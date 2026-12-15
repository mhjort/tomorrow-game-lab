import {lifetime} from './impact.ts'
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
let mode3D=false
function choose(useDepth:boolean,save=true){
  mode3D=useDepth
  flat.setAttribute('aria-pressed',String(!useDepth))
  depth.setAttribute('aria-pressed',String(useDepth))
  if(save&&!TEST_MODE){
    try{localStorage.setItem('ember.graphics',useDepth?'3d':'2d')}catch{ /* Private browsing */ }
  }
}
let saved=false
if(!TEST_MODE){
  try{saved=localStorage.getItem('ember.graphics')==='3d'}catch{ /* Storage unavailable */ }
}
choose(saved,false)
flat.onclick=()=>choose(false)
depth.onclick=()=>choose(true)

function fighter(x:number){
  return {x,hp:100,guard:false,stun:0,move:'',age:0,walk:0}
}
export type Fighter=ReturnType<typeof fighter>
function initial(){
  return {player:fighter(423),cpu:fighter(857),phase:'ready',time:0,clock:0,
    freeze:0,fx:0,hitSeed:0,direction:1,heavy:false,hitX:0,hitY:0,blocked:false}
}
export type State=ReturnType<typeof initial>
export type Action={type:'down'|'up',code:string}|{type:'reset'}
let s=initial()
let renMotion=motion(s.player.x),soraMotion=motion(s.cpu.x)
const keys=new Set<string>()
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
  if(a.type==='reset'||(a.type==='down'&&a.code==='KeyR')){
    keys.clear();s=initial();renMotion=motion(s.player.x);soraMotion=motion(s.cpu.x);return
  }
  if(a.type==='up'){keys.delete(a.code);return}
  if(!['KeyA','KeyD','ArrowLeft','ArrowRight','KeyJ','KeyK','KeyL'].includes(a.code))return false
  keys.add(a.code)
  if(s.phase==='ready')s.phase='fight'
}
addEventListener('keydown',e=>{
  if(e.repeat)return
  audio??=new AudioContext()
  input({type:'down',code:e.code})
})
addEventListener('keyup',e=>input({type:'up',code:e.code}))
addEventListener('blur',()=>keys.clear())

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
  const kick=f.move==='kick'
  if(!f.move||f.age!==(kick?15:7)||Math.abs(b.x-f.x)>(kick?222:163))return
  s.blocked=b.guard
  s.freeze=b.guard?2:kick?6:4
  s.direction=d;s.heavy=kick;s.hitSeed=s.time
  s.fx=lifetime;s.hitX=b.x-(b.guard?51:8)*d;s.hitY=kick?417:357
  sound(b.guard?950:290,b.guard?350:35,.19)
  b.x+=d*(b.guard?10:kick?45:18)
  if(b.guard)return
  b.move='';b.stun=kick?21:13
  b.hp=Math.max(0,b.hp-(kick?18:10))
  s.hitX+=d*(kick?29:13)
  if(!b.hp){s.phase=d===1?'Victory':'Defeat';sound(155,24,.9)}
}
function update(){
  if(s.freeze){s.freeze--;return}
  s.time++
  if(s.fx)s.fx--
  const fighting=s.phase==='fight'
  if(fighting)fight()
  animate(renMotion,s.player,1,s.time,!fighting)
  animate(soraMotion,s.cpu,-1,s.time,!fighting)
  if(mode3D)arena.pose(s,renMotion,soraMotion)
}
function fight(){
  const {player:p,cpu:c}=s,gap=c.x-p.x,t=++s.clock
  const right=keys.has('KeyD')||keys.has('ArrowRight'),left=keys.has('KeyA')||keys.has('ArrowLeft')
  act(p,4.6*(Number(right)-Number(left)),keys.has('KeyL'),keys.has('KeyJ')?'jab':keys.has('KeyK')?'kick':'')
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
  {weight:.8,run:progress=>loadModels(['ren','sora'],progress)}
])
renderer.setPixelRatio(1);renderer.setSize(surface.width,surface.height,false)
const scene=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,.1,10)
camera.position.z=1
const texture=new T.CanvasTexture(surface)
texture.colorSpace=T.SRGBColorSpace;texture.generateMipmaps=false;texture.minFilter=T.LinearFilter
scene.background=texture
const arena=createArena(texture,models.ren!,models.sora!)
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
