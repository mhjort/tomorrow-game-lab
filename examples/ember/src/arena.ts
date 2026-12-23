import {age} from './impact.ts'
import * as T from 'three/webgpu'
import type {Motion} from './motion.ts'
import {warrior} from './warrior.ts'
import type {State} from './duel.ts'
import {sky,paint} from './paint.ts'
import {createRng} from './engine/testHooks.ts'

type Parent=T.Object3D
const cube=new T.BoxGeometry(),ball=new T.SphereGeometry(1,24,16)
const tube=new T.CylinderGeometry(1,1,1,24)
const metal=(color:string,metalness=.1,roughness=.59)=>new T.MeshStandardMaterial({color,metalness,roughness})
const luminous=(color:string)=>new T.MeshBasicMaterial({color})
const ink=metal('#171528')
const brass=metal('#e59b43',.52,.32),gold=luminous('#ffdd91')
function group(parent:Parent,x=0,y=0,z=0){
  const g=new T.Group()
  parent.add(g);g.position.set(x,y,z)
  return g
}
function mesh(parent:Parent,geo:T.BufferGeometry,m:T.Material,x:number,y:number,z:number,w:number,h:number,b:number){
  const obj=new T.Mesh(geo,m)
  obj.position.set(x,y,z);obj.scale.set(w,h,b)
  obj.castShadow=true;obj.receiveShadow=true
  parent.add(obj)
  return obj
}
function softDisc(color:string){
  const el=document.createElement('canvas')
  el.width=el.height=128
  const ctx=el.getContext('2d')!
  const gradient=ctx.createRadialGradient(64,64,0,64,64,64)
  gradient.addColorStop(0,'white')
  gradient.addColorStop(.5,'#ffffff77')
  gradient.addColorStop(1,'#ffffff00')
  ctx.fillStyle=gradient;ctx.fillRect(0,0,128,128)
  return new T.MeshBasicMaterial({map:new T.CanvasTexture(el),color,transparent:true,depthWrite:false,fog:false})
}
const shadow=softDisc('#0d0616')
const halo=softDisc('#ff7327')
halo.blending=T.AdditiveBlending
halo.opacity=.54
function temple(scene:T.Scene){
  const wood=metal('#692335'),lacquer=metal('#9a2c25',.18,.34)
  const random=createRng(17)
  const boards=['#582f33','#633638','#683937','#522936'].map(x=>metal(x,.05,.64))
  const grain=document.createElement('canvas')
  grain.width=2048;grain.height=64
  const ctx=grain.getContext('2d')!
  ctx.fillStyle='#f0e2e2';ctx.fillRect(0,0,2048,64)
  for(let i=0;i<1150;i++){
    ctx.fillStyle=i%2?'#3414241f':'#ffce992c'
    ctx.fillRect(random()*2048,random()*64,random()*170,1+random())
  }
  const map=new T.CanvasTexture(grain)
  map.colorSpace=T.SRGBColorSpace;map.anisotropy=8
  boards.forEach(m=>m.map=map)
  for(let i=0;i<32;i++){
    mesh(scene,cube,boards[i%4]!,0,-8,420-i*35,2250,16,34.1).castShadow=false
  }
  for(const radius of [276,287,493]){
    const ring=mesh(scene,new T.RingGeometry(radius,radius+4,96),brass,0,.4,0,1,1,1)
    ring.rotation.x=-Math.PI/2;ring.castShadow=false
  }
  for(let x=-1000;x<=1000;x+=62){
    mesh(scene,cube,wood,x,56,-350,11,112,12)
    mesh(scene,tube,brass,x,110,-350,10,6,10)
  }
  for(const y of [26,84,108]){
    mesh(scene,cube,wood,0,y,-350,2200,14,24)
    mesh(scene,cube,brass,0,y+7,-350,2200,2,25)
  }
  for(const side of [-1,1]){
    for(const z of [-425,-96,220]){
      const x=side*(z===-425?568:746)
      mesh(scene,tube,lacquer,x,286,z,39,572,39)
      for(const y of [31,83,413,456,490]){
        mesh(scene,tube,ink,x,y,z,49,32,49)
        mesh(scene,tube,brass,x,y+14,z,51,5,51)
      }
      mesh(scene,cube,wood,x,492,z,254,32,116)
      mesh(scene,cube,brass,x,478,z,255,4,117)
    }
    for(const x of [314,460,675,857]){
      const y=x===314?378:x===460?327:296
      const lamp=group(scene,x*side,y,-402)
      mesh(lamp,new T.PlaneGeometry(),halo,0,0,34,168,180,1).castShadow=false
      mesh(lamp,tube,ink,0,100,0,2,202,2)
      mesh(lamp,ball,luminous('#ff9434'),0,0,0,29,44,29)
      for(let h=-36;h<=36;h+=9){
        const r=30*Math.sqrt(1-h*h/1936)
        mesh(lamp,tube,lacquer,0,h,0,r,1.3,r)
      }
      for(const h of [-43,43])mesh(lamp,tube,ink,0,h,0,17,8,17)
      mesh(lamp,tube,lacquer,0,-61,0,5,32,5)
    }
  }
  for(const y of [466,495,535])mesh(scene,cube,wood,0,y,-412,2200,23,113)
  for(let i=0;i<44;i++)mesh(scene,cube,wood,-1080+50*i,533,-140,28,48,825)
  const petals=Array.from({length:74},()=>{
    const p=mesh(scene,ball,random()>.5?gold:luminous('#ff6053'),random()*1900-950,random()*530,random()*620-380,4,1,2)
    p.castShadow=false
    return {p,start:p.position.clone()}
  })
  return (time:number)=>{
    for(const {p,start} of petals){
      p.position.x=(start.x+950+time*.72)%1900-950
      p.position.y=530-(start.y+time*.58)%530
      p.rotation.set(time*.054+start.x,time*.04,start.y+time*.027)
    }
  }
}

export function createArena(hud:T.CanvasTexture,renModel:T.Object3D,soraModel:T.Object3D,ayaModel:T.Object3D){
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(39.6,16/9,1,3500)
  scene.add(camera)
  const backdrop=new T.CanvasTexture(sky)
  backdrop.colorSpace=T.SRGBColorSpace
  scene.background=backdrop
  scene.fog=new T.Fog('#ff9460',1040,3650)
  scene.add(new T.HemisphereLight('#ffe3d7','#9c759f',1.6))
  const sun=new T.DirectionalLight('#ffad69',3.3)
  sun.position.set(-340,750,-495)
  sun.castShadow=true
  Object.assign(sun.shadow.camera,{left:-930,right:930,top:650,bottom:-650,near:1,far:2200})
  sun.shadow.camera.updateProjectionMatrix()
  sun.shadow.mapSize.set(2048,2048)
  sun.shadow.normalBias=.85
  scene.add(sun)
  const rim=new T.DirectionalLight('#ffbb7a',3.4)
  rim.position.set(0,110,-700);scene.add(rim)
  const fill=new T.DirectionalLight('#d2ddff',1.65)
  fill.position.set(380,470,800);scene.add(fill)
  const flash=new T.PointLight(0xff7629,0,250,2)
  scene.add(flash)
  const point=new T.Vector3()
  const drift=temple(scene),sora=warrior(scene,-1,shadow,soraModel)
  function playable(model:T.Object3D){
    const group=new T.Group()
    scene.add(group)
    return {group,pose:warrior(group,1,shadow,model)}
  }
  const ren=playable(renModel),aya=playable(ayaModel)
  let active=ren
  // Place the transparent interface on the camera's near plane.
  const overlay=new T.Mesh(new T.PlaneGeometry(1,1),new T.MeshBasicMaterial({
    map:hud,transparent:true,depthTest:false,depthWrite:false,fog:false
  }))
  overlay.position.z=-2
  const height=4*Math.tan(camera.fov*Math.PI/360)
  overlay.scale.set(height*camera.aspect,height,1)
  overlay.renderOrder=10;camera.add(overlay)
  let last=-1
  function pose(s:State,player:Motion,cpu:Motion){
    const reset=s.time!==last+1
    const gap=s.cpu.x-s.player.x
    const selected=s.aya?aya:ren
    ren.group.visible=!s.aya
    aya.group.visible=s.aya
    selected.pose(s.player,s.time,gap,player,reset||selected!==active)
    active=selected
    sora(s.cpu,s.time,gap,cpu,reset)
    last=s.time
  }
  return {pose,draw(renderer:T.WebGPURenderer,s:State,player:Motion,cpu:Motion){
    const mid=(s.player.x+s.cpu.x)*.5-640
    const distance=T.MathUtils.clamp(715+(s.cpu.x-s.player.x-200)*.32,713,1080)
    const rise=s.player.height
    // Ease back after the knockout to fit the body, the raised fists and the result.
    const end=s.phase==='Victory'||s.phase==='Defeat'?T.MathUtils.smoothstep(s.time-s.hitSeed,6,70):0
    camera.position.set(mid*.85,252+rise*.55+22*end,distance+rise*.76+150*end)
    camera.lookAt(mid*.83+(s.freeze?s.freeze%2?4:-4:0),162+rise*.55+26*end,0)
    if(last!==s.time||s.aya!==(active===aya))pose(s,player,cpu)
    drift(s.time)
    camera.updateMatrixWorld()
    const x=s.hitX-640-s.direction*(s.blocked?0:s.heavy?18:23)
    const y=s.heavy?153+(417-s.hitY):222
    flash.position.set(x,y,62)
    flash.color.set(s.blocked?0x48deff:0xff862f)
    flash.intensity=s.fx?(s.airImpact?90000:s.heavy?64000:43000)*Math.exp(-age(s)*.42):0
    point.set(x,y,22).project(camera)
    const hitX=640*(1+point.x),hitY=360*(1-point.y)
    // Set the result in the empty air above the fallen body.
    point.set(s.phase==='Victory'?s.cpu.x-505:s.player.x-775,0,0).project(camera)
    const title=640*(1+point.x)
    point.set((s.phase==='Victory'?s.player.x:s.cpu.x)-640,0,0).project(camera)
    paint(s,{player,cpu},{x:hitX,y:hitY,scale:1010/camera.position.z,title,winner:640*(1+point.x)})
    hud.needsUpdate=true
    renderer.render(scene,camera)
  }}
}
