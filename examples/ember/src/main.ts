import {advance,initial} from './duel.ts'
import * as T from 'three/webgpu'
import {createRenderer} from './engine/renderer.ts'
import {createLoop} from './engine/loop.ts'
import {installTestHooks} from './engine/testHooks.ts'
import {paint, surface} from './paint.ts'

import {createLoadingScreen} from './engine/loading.ts'
import {loadModels} from './engine/assets.ts'
import {animate,motion} from './motion.ts'
import {landing} from './finish.ts'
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

const fighterButton=document.querySelector<HTMLButtonElement>('#fighter')!
fighterButton.onclick=()=>input({type:'down',code:'KeyC'})
export type Action={type:'down'|'up',code:string}|{type:'reset'}
let s=initial()
let renMotion=motion(s.player.x),soraMotion=motion(s.cpu.x)
const keys=new Set<string>()
let jumpPressed=false,lastFall=0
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

function update(){
  const right=keys.has('KeyD')||keys.has('ArrowRight'),left=keys.has('KeyA')||keys.has('ArrowLeft')
  const moved=advance(s,{dir:Number(right)-Number(left),jump:jumpPressed,
    guard:keys.has('KeyL'),jab:keys.has('KeyJ'),kick:keys.has('KeyK')},sound)
  if(!moved)return
  if(s.phase==='fight')jumpPressed=false
  const finished=s.phase!=='fight'
  animate(renMotion,s.player,1,s.time,finished,s.phase==='Victory')
  animate(soraMotion,s.cpu,-1,s.time,finished,s.phase==='Defeat')
  // The body lands in two beats: hips, then back.
  const fallen=s.phase==='Victory'?soraMotion.fall:s.phase==='Defeat'?renMotion.fall:0
  if(fallen!==lastFall&&fallen===landing.hips)sound(105,32,.2)
  if(fallen!==lastFall&&fallen===landing.back)sound(82,26,.3)
  lastFall=fallen
  if(mode3D)arena.pose(s,renMotion,soraMotion)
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
  paint(s,{player:renMotion,cpu:soraMotion});texture.needsUpdate=true
  renderer.render(scene,camera)
}
const loop=createLoop({renderer,update,render})
const api=installTestHooks({backend,loop,getState:()=>({...s,graphics:mode3D?'3D':'2D'}),input})
render();loading.done();api.ready=true;loop.start()
