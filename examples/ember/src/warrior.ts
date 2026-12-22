import {armPose} from './arms.ts'
import * as T from 'three/webgpu'
import {materialNormal,positionViewDirection} from 'three/tsl'
import {rearLeg} from './stance.ts'
import {coatPanel,garment} from './fabric.ts'
import {action,jumpPose,footwork,segments,type Motion} from './motion.ts'
import type {Fighter} from './duel.ts'

type Parent=T.Object3D
const size=348
const axisX=new T.Vector3(1,0,0),axisY=new T.Vector3(0,1,0),axisZ=new T.Vector3(0,0,1)
const rx=(angle:number)=>new T.Quaternion().setFromAxisAngle(axisX,angle)
const ry=(angle:number)=>new T.Quaternion().setFromAxisAngle(axisY,angle)
const rz=(angle:number)=>new T.Quaternion().setFromAxisAngle(axisZ,angle)

// Poses are rotations from the bind pose in model coordinates (+Z forward).
// Convert each through its parent's bind frame to keep the GLB bone rolls.
function rig(model:Parent){
  model.updateMatrixWorld(true)
  const joints=new Map<string,(delta:T.Quaternion,parent:T.Quaternion)=>void>()
  model.traverse(o=>{
    if(o instanceof T.Mesh){
      o.castShadow=true;o.receiveShadow=true;o.frustumCulled=false
      if(o.material instanceof T.MeshStandardMaterial&&o.material.map){
        o.material.color.multiplyScalar(1.65)
        o.material.emissiveMap=o.material.map
        o.material.emissive.setRGB(.12,.15,.18)
        // Folded cloth can show faces whose skinned normals point away from the
        // camera. Mirror those forward, or the low sun behind them bleeds through.
        const away=materialNormal.dot(positionViewDirection).min(0)
        Object.assign(o.material,{normalNode:materialNormal.sub(positionViewDirection.mul(away.mul(2))).normalize()})
      }
    }
    if(!(o instanceof T.Bone))return
    const bind=o.getWorldQuaternion(new T.Quaternion())
    const basis=o.parent!.getWorldQuaternion(new T.Quaternion()).invert()
    joints.set(o.name.replaceAll('.',''),(delta,parent)=>{
      o.quaternion.copy(parent).invert().multiply(delta).multiply(bind).premultiply(basis)
    })
  })
  return (name:string,delta:T.Quaternion,parent=new T.Quaternion())=>{
    const apply=joints.get(name)
    if(!apply)throw new Error('Missing fighter bone '+name)
    apply(delta,parent)
    return delta
  }
}

function scarf(parent:Parent,material:T.Material,index:number,knotted=false){
  const geo=new T.PlaneGeometry(1,1,segments,6)
  const pos=geo.getAttribute('position')
  const ribbon=new T.Mesh(geo,material)
  parent.add(ribbon)
  ribbon.frustumCulled=false
  return (time:number,nodes:Motion['cloth'][number])=>{
    for(let i=0;i<pos.count;i++){
      const n=i%(segments+1),t=n/segments,u=Math.floor(i/(segments+1))/6-.5
      const p=nodes[n]!,a=nodes[Math.max(0,n-1)]!,b=nodes[Math.min(segments,n+1)]!
      const angle=Math.atan2(a.y-b.y,a.x-b.x)
      const wave=time*.095-t*6+index
      // Aya's tails gather into the knot at her nape.
      const gather=knotted?.3+.7*T.MathUtils.smoothstep(t,0,.22):1
      const width=u*(19-7*t)*(1-.24*Math.sin(wave))*gather
      const notch=t**8*(u*11+Math.abs(u)*7)
      pos.setXYZ(i,-9+p.x-Math.sin(angle)*width+notch,
        p.y+Math.cos(angle)*width,
        index*(knotted?5+7*t:12)+Math.sin(wave)*10*t+u*Math.cos(wave)*12+Math.cos(u*8+t*4)*2.5*gather)
    }
    pos.needsUpdate=true;geo.computeVertexNormals()
  }
}

export function warrior(parent:Parent,d:number,shadow:T.Material,model:Parent){
  const aya=!!model.getObjectByName('spine')
  const collar=aya?model.getObjectByName('neck'):undefined
  const pose=rig(model)
  let solver:ReturnType<typeof garment>|undefined
  model.traverse(o=>{
    if(o instanceof T.SkinnedMesh&&o.material instanceof T.MeshStandardMaterial&&o.material.map){
      solver=garment(o,aya?.24:d===-1?.302:0)
    }
  })
  const simulate=solver
  if(!simulate)throw new Error('Missing textured fighter skin')
  const root=new T.Group(),tails=new T.Group()
  parent.add(root);root.add(model,tails)
  root.scale.x=d
  model.scale.setScalar(size/1.84)
  model.rotation.y=Math.PI/2
  const silk=new T.MeshStandardMaterial({color:aya?'#bd70ff':d===1?'#a72326':'#068596',side:T.DoubleSide,roughness:.72})
  const ribbons=[scarf(tails,silk,0,aya),scarf(tails,silk,1,aya)]
  if(aya){
    const knot=new T.Mesh(new T.SphereGeometry(1,20,14),silk)
    tails.add(knot)
    knot.position.set(-6,-.5,3);knot.scale.set(3.6,5,5.4);knot.rotation.z=.3;knot.castShadow=true
  }
  const nape=new T.Vector3()
  const contact=new T.Mesh(new T.PlaneGeometry(305,112),shadow)
  parent.add(contact);contact.rotation.x=-Math.PI/2
  const panels=aya?[]:[coatPanel(root,1,d===1),coatPanel(root,-1,d===1)]
  const feet=[1,-1].map(side=>{
    const mark=new T.Mesh(new T.PlaneGeometry(94,55),shadow)
    root.add(mark);mark.rotation.x=-Math.PI/2
    return {side,mark}
  })
  return (f:Fighter,time:number,gap:number,m:Motion,reset=false)=>{
    const {air,k,j,chamber,wind,fall}=action(m)
    const aerial=m.move==='airKick'
    const jump=jumpPose(f)
    // A jumping kick takes over the torso and arms as it winds up.
    const calm=1-Math.min(1,air.load+air.drive+air.extension+air.sweep+air.recover)
    const [varyTuck,varyHeel,varyArms]=m.vary as [number,number,number]
    const tuck=jump.front*(1+.16*varyTuck),heel=jump.rear*(1+.28*varyHeel)
    const float=calm*jump.float*(.8+.2*varyArms),launch=calm*jump.launch
    const travel=T.MathUtils.clamp(m.drift/4.6,-1.1,1.1)
    const arc=calm*(jump.trail-jump.lead)
    const g=m.guard,hit=m.recoil
    const stride=m.walk*Math.sin(m.phase*Math.PI),shift=m.weightShift
    const blend=(standing:number,fallen:number)=>T.MathUtils.lerp(standing,fallen,fall)
    const breath=Math.sin(time*.068+d)
    const close=1-T.MathUtils.smoothstep(gap,100,235)
    const beat=Math.sin(time*.042+d*1.6)
    // Aya coils over the back foot, unwinding into the same contact frames.
    const poise=aya?(1-j)*(1-k)*(1-hit):0
    const coil=aya?chamber*(1-k):0
    const hip=blend(137+poise*(5+3*beat-8*g)-9*air.load+5*air.drive-44*jump.load-m.sink+2*breath+1.6*beat-wind*9-g*10-2*m.walk-.8*stride*stride-chamber*2-7*hit,size*.516)
    root.position.set(f.x-640,f.height,d*close*22)
    contact.scale.setScalar(1-.24*f.height/132)
    contact.position.set(root.position.x,1,root.position.z)
    root.rotation.z=0
    const lunge=blend(poise*(-6+4*beat)+22*j+(aerial?air.shift:15*k)-11*wind-7*chamber-8*hit+shift*5+beat*2+9*travel,0)
    model.position.set(lunge,hip-size*.516,shift*5-9*chamber)
    const lean=blend(.16-.11*poise+.24*jump.load-.17*launch+.24*calm*tuck+.011*m.sink+travel*(.09+.2*arc)+.22*j-.46*(aerial?0:k)-.35*hit-.13*wind+.06*g+.008*breath+.055*shift,0)
    const twist=blend(-.32-.15*poise+.51*air.drive-.26*air.load+.32*j+.24*chamber-.16*wind+.12*shift+.2*launch-.15*float+.1*varyTuck*calm*tuck,0)
    const roll=blend(.04*shift+.1*chamber+.19*air.drive,0)
    const hips=pose('hips',ry(twist).multiply(rz(roll)))
    for(const panel of panels)panel(f.x*d,hip,lunge,twist,chamber+.6*air.drive+.1*stride,time,reset,fall)
    const spine=aya?pose('spine',hips.clone()
      .multiply(ry(blend(-.29*poise+.19*j-.13*wind+.18*air.drive,0)))
      .multiply(rx(blend(.07*g-.12*k+.09*j+.04*breath,0))),hips):hips
    const chest=pose('chest',rx(air.lean).multiply(ry(blend(-.83-.08*poise-.36*air.sweep+.23*air.load+1.16*j+.012*breath-.17*wind+.2*chamber-.15*shift+.13*hit+.16*launch+.24*float+(aya?.42*poise:.3*(1-j)*(1-k)*(1-hit))*g,0))).multiply(rx(lean)).multiply(rz(blend(.05*shift-.08*j+.11*hit,0)+(aya?blend(.09*beat-.19*chamber+.16*air.sweep,0):0))),spine)
    // Keep the gaze steady as the chest breathes beneath the neck.
    const neck=chest.clone()
    if(aya){
      // Split the turn between neck and skull, so the scarf twists with both.
      const gaze=ry(blend(-.52+.3*j-.2*hit,-.2)).multiply(rx(blend(.1+.08*air.sweep-.26*m.impact+.1*g-.14*launch+.15*float+.004*m.sink,0)))
      pose('neck',neck.slerp(gaze,.5),chest)
      pose('head',gaze,neck)
    }else pose('head',ry(-.66+.17*j-.18*hit).multiply(rx(.15+.11*air.sweep-.32*m.impact+.12*g)),chest)
    tails.position.set(lunge+Math.sin(lean)*66,hip+size*.321-3,0)
    if(collar){
      // Tie the tails to the back of the scarf and follow the posed neck.
      root.worldToLocal(collar.getWorldPosition(tails.position))
      nape.set(0,.022,-.044).multiplyScalar(size).applyQuaternion(neck)
      tails.position.x+=nape.z;tails.position.y+=nape.y;tails.position.z-=nape.x
    }else if(aerial){
      const top=new T.Vector3(0,69,0).applyQuaternion(chest)
      tails.position.set(lunge+top.z,hip+40+top.y,top.x)
    }
    tails.visible=fall<.87
    tails.scale.setScalar(1-fall)
    ribbons.forEach((animate,i)=>animate(time,m.cloth[i]!))
    for(const {side,mark} of feet){
      const front=side===1,reach=front?k:0
      const suffix=front?'R':'L'
      // Solve knee flexion from horizontal reach and height above the board.
      const spacing=front?71-close*23-(aya?10:0):60+(aya?6:0)
      const foot=footwork(m,front)
      const step=side*spacing-(front?14*coil:0)+foot.slide-(front?21*air.load:25*air.sweep)-(front?34*tuck:26*heel)-arc*(7+20*travel)-(front?chamber*22:0)
      const offset=T.MathUtils.lerp(step,aerial?Math.min(187,gap-14):Math.min(171,gap-32),reach)-lunge-side*size*.058*Math.sin(twist)
      const targetLift=aerial?141-.45*f.height:141
      const plant=front?jump.plantFront:jump.plantRear
      // Hold the boot on the boards through the push, then keep it above them.
      const lift=Math.max(-f.height,-f.height*plant-9*jump.lead*(1-reach)+(aya?(front?13*coil:19*heel+17*air.sweep):0)+(front?32*air.load+18*air.recover:44*air.sweep)+(front?67*tuck:56*heel)*(1-reach)+reach*targetLift+foot.lift+(front?chamber*91*(1-k):0))
      const point=calm*(.5*jump.launch-.12*jump.lead)
      if(front){
        const height=hip-23-lift-size*.058*Math.sin(roll)
        const a=size*.248,b=size*.203
        const span=T.MathUtils.clamp(Math.hypot(offset,height),a-b+.1,a+b-.1)
        const aim=Math.atan2(offset,height)
        const thighAngle=aim+Math.acos((a*a+span*span-b*b)/(2*a*span))
        const shinAngle=aim-Math.acos((b*b+span*span-a*a)/(2*b*span))
        const thigh=pose('thighR',rx(blend(.048-thighAngle,-.52)),hips)
        const shin=pose('shinR',rx(blend(-.108-shinAngle,.65)),thigh)
        pose('footR',ry(-.16).multiply(rx(foot.roll+point+.43*tuck*(1-reach)-reach*(aerial?.82:1.16)+.44*chamber*(1-k))),shin)
        mark.position.set(offset+lunge+8,1,37)
      }else{
        const leg=rearLeg(size,hips,hip,lunge,model.position.z,step,lift,foot.roll+point+.38*heel+.42*air.sweep,chamber,d===1)
        const thigh=pose('thighL',leg.thigh.slerp(rx(-.12),fall),hips)
        const shin=pose('shinL',leg.shin.slerp(rx(.14),fall),thigh)
        pose('footL',leg.foot.slerp(ry(.16),fall),shin)
        mark.rotation.set(-Math.PI/2,leg.yaw,0,'YXZ')
        mark.position.set(step+5,1,-45)
      }
      mark.visible=!!f.hp&&!f.height&&lift<18
      const rotations=armPose(side,size,{
        aya,chest,sweep:air.sweep,guard:g,leap:{load:.85*jump.load*calm,launch,float},jab:j,kick:chamber,wind,recoil:hit,close,fall,time,stride,facing:d
      })
      const arm=pose('upper_arm'+suffix,rotations.upper,chest)
      if(aya)pose('deltoid'+suffix,chest.clone().slerp(rotations.upper,.5),chest)
      pose('elbow'+suffix,arm.clone().slerp(rotations.lower,.5),arm)
      const forearm=pose('forearm'+suffix,rotations.lower,arm)
      pose('hand'+suffix,rotations.hand,forearm)
    }
    if(fall>0){
      const angle=fall*Math.PI/2
      const settle=Math.sin(Math.PI*T.MathUtils.clamp((m.fall-26)/10,0,1))
      root.rotation.z=d*angle
      root.position.x+=d*97*fall
      root.position.y=f.height+37*fall+Math.sin(angle*2)*28+settle*5
      root.position.z=blend(d*close*22,30)
      contact.position.x=root.position.x-d*size*.5*fall
    }
    root.updateMatrixWorld(true)
    simulate(time,reset,fall>.8)
  }
}
