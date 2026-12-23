import {armBind,armPose} from './arms.ts'
import {cheerPose,fallPose,landing,type Hero} from './finish.ts'
import * as T from 'three/webgpu'
import {materialNormal,positionViewDirection} from 'three/tsl'
import {looseLeg,rearLeg} from './stance.ts'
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
  return (time:number,nodes:Motion['cloth'][number],flat=0,floor=-Infinity)=>{
    const upright=Math.cos(flat*Math.PI/2),across=Math.sin(flat*Math.PI/2),stir=1-.85*flat
    for(let i=0;i<pos.count;i++){
      const n=i%(segments+1),t=n/segments,u=Math.floor(i/(segments+1))/6-.5
      const p=nodes[n]!,a=nodes[Math.max(0,n-1)]!,b=nodes[Math.min(segments,n+1)]!
      const angle=Math.atan2(a.y-b.y,a.x-b.x)
      const wave=time*.095-t*6+index
      // Aya's tails gather into the knot at her nape.
      const gather=knotted?.3+.7*T.MathUtils.smoothstep(t,0,.22):1
      const width=u*(19-7*t)*(1-.24*Math.sin(wave)*stir)*gather*(1+.45*flat)
      const notch=t**8*(u*11+Math.abs(u)*7)
      // On the boards the ribbon turns from its edge onto its face.
      pos.setXYZ(i,-9+p.x-Math.sin(angle)*width*upright+notch,
        Math.max(floor+index*1.2+.8*Math.sin(t*9+u*4),p.y+Math.cos(angle)*width*upright),
        index*((knotted?5+7*t:12)+flat*26*t)+flat*(index?-24:19)*Math.sin(t*4.6)*t+width*across+Math.sin(wave)*10*t*stir+(u*Math.cos(wave)*12+Math.cos(u*8+t*4)*2.5*gather)*upright)
    }
    pos.needsUpdate=true;geo.computeVertexNormals()
  }
}

export function warrior(parent:Parent,d:number,shadow:T.Material,model:Parent){
  const aya=!!model.getObjectByName('spine')
  const hero:Hero=aya?'aya':d===1?'ren':'sora'
  // How far the back of the pelvis, the glove and the heel sit from their joints,
  // measured on each mesh. tests/finish.test.ts checks the resulting contact.
  const rest={ren:{hips:33,hand:18,heel:19.5,chin:0},aya:{hips:25,hand:15,heel:11,chin:.1},sora:{hips:32.5,hand:17,heel:14.5,chin:0}}[hero]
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
  const dyed=silk.color.clone()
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
  // Soles stay planted while the knees give. Then the heels skid out until the legs lie flat.
  function collapse(down:ReturnType<typeof fallPose>,side:number,hips:T.Quaternion,hip:number,lunge:number,step:number){
    const near=side===1
    const origin=new T.Vector3(-side*.058,-.009,0).multiplyScalar(size).applyQuaternion(hips)
    origin.add(new T.Vector3(0,hip+.009*size,lunge))
    const toes=-down.toes,loose=down.slide
    const height=21*Math.cos(toes)+rest.heel*Math.sin(toes)+(near?down.kickNear:down.kickFar)
    const span=Math.sqrt(Math.max(0,156**2-(origin.y-height)**2))
    const ankle=new T.Vector3(-side*T.MathUtils.lerp(36,near?46:58,loose),height,
      T.MathUtils.lerp(Math.min(step,lunge+span),lunge+(near?149:140),loose))
    const knee=new T.Vector3(-side*(.15+1.1*loose),1,.6*(1-loose))
    return {...looseLeg(side,size,origin,ankle,knee),
      foot:rz(side*down.splay*(near?1:.75)).multiply(rx(down.toes))}
  }
  function reachFor(side:number,chest:T.Quaternion,torso:T.Vector3,down?:ReturnType<typeof fallPose>,cheer?:ReturnType<typeof cheerPose>){
    const near=side===1
    if(cheer){
      const turn=ry(cheer.turn),[out,up,forward]=near?cheer.near:cheer.far,[x,y,z]=near?cheer.nearElbow:cheer.farElbow
      return {weight:cheer.weight,palm:.6,hand:new T.Vector3(-side*out,up,forward).applyQuaternion(turn),
        elbow:new T.Vector3(-side*x,y,z).applyQuaternion(turn)}
    }
    if(!down)return
    const bind=(aya?armBind.aya:armBind.ren).shoulder
    const shoulder=new T.Vector3(-side*bind[0],bind[1],0).multiplyScalar(size).applyQuaternion(chest).add(torso)
    const hand=new T.Vector3(-side*(near?.13:.1),near?.17:.2,near?.15:.12)
    const elbow=new T.Vector3(-side*.7,-.7,-.2)
    // Measured from the shoulder, so the glove meets the boards wherever the torso lies.
    hand.lerp(new T.Vector3(-side*(near?.2:.19),(rest.hand+down.armBounce-shoulder.y)/size,near?.15:-.1),down.slap)
    elbow.lerp(new T.Vector3(-side*.5,-.3,near?-1:1),down.slap)
    return {weight:down.fling,palm:.6+.6*down.slap,hand,elbow}
  }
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
    const down=m.fall?fallPose(m.fall):undefined
    const cheer=m.cheer?cheerPose(hero,m.cheer,m.cheerSeed):undefined
    const joy=cheer?.weight??0
    const blend=(standing:number,happy:number)=>T.MathUtils.lerp(standing,happy,joy)
    const breath=Math.sin(time*.068+d)
    const close=1-T.MathUtils.smoothstep(gap,100,235)
    const beat=Math.sin(time*.042+d*1.6)
    // Aya coils over the back foot, unwinding into the same contact frames.
    const poise=aya?(1-j)*(1-k)*(1-hit):0
    const coil=aya?chamber*(1-k):0
    const standing=blend(137+poise*(5+3*beat-8*g)-9*air.load+5*air.drive-44*jump.load-m.sink+2*breath+1.6*beat-wind*9-g*10-2*m.walk-.8*stride*stride-chamber*2-7*hit,167-(cheer?.dip??0)+breath)
    const hip=down?T.MathUtils.lerp(standing,rest.hips+22*Math.max(0,Math.cos(down.pelvis)),down.drop)+down.rebound:standing
    root.position.set(f.x-640,f.height+(cheer?.hop??0),d*close*22)
    contact.scale.setScalar(1-.24*root.position.y/132)
    contact.position.set(root.position.x,1,root.position.z)
    const lunge=(down?.travel??0)+(1-fall)*blend(poise*(-6+4*beat)+22*j+(aerial?air.shift:15*k)-11*wind-7*chamber-8*hit+shift*5+beat*2+9*travel,cheer?.shift??0)
    model.position.set(lunge,hip-size*.516,shift*5-9*chamber)
    const lean=blend(.16-.11*poise+.24*jump.load-.17*launch+.24*calm*tuck+.011*m.sink+travel*(.09+.2*arc)+.22*j-.46*(aerial?0:k)-.35*hit-.13*wind+.06*g+.008*breath+.055*shift,0)
    const twist=blend(-.32-.15*poise+.51*air.drive-.26*air.load+.32*j+.24*chamber-.16*wind+.12*shift+.2*launch-.15*float+.1*varyTuck*calm*tuck,0)
    const roll=blend(.04*shift+.1*chamber+.19*air.drive,0)
    // The standing pose gives way to the celebration or the collapse.
    const settle=(q:T.Quaternion,happy:T.Quaternion|undefined,pitch:number|undefined)=>{
      if(happy)q.slerp(happy,joy)
      if(pitch!==undefined)q.slerp(rx(pitch),fall)
      return q
    }
    const hips=pose('hips',settle(ry(twist).multiply(rz(roll)),cheer&&ry(cheer.turn*.6).multiply(rx(cheer.lean*.3)).multiply(rz(-cheer.tilt)),down?.pelvis))
    for(const panel of panels)panel(f.x*d,hip,lunge,twist,(1-fall)*(chamber+.6*air.drive+.1*stride),time,reset,down?down.pelvis*fall:0)
    const celebrating=cheer&&ry(cheer.turn).multiply(rx(cheer.lean)).multiply(rz(cheer.tilt))
    const spine=aya?pose('spine',settle(hips.clone()
      .multiply(ry(blend(-.29*poise+.19*j-.13*wind+.18*air.drive,0)))
      .multiply(rx(blend(.07*g-.12*k+.09*j+.04*breath,0))),cheer&&ry(cheer.turn*.8).multiply(rx(cheer.lean*.7)),down&&(down.pelvis+down.chest)/2),hips):hips
    const chest=pose('chest',settle(rx(air.lean).multiply(ry(blend(-.83-.08*poise-.36*air.sweep+.23*air.load+1.16*j+.012*breath-.17*wind+.2*chamber-.15*shift+.13*hit+.16*launch+.24*float+(aya?.42*poise:.3*(1-j)*(1-k)*(1-hit))*g,0))).multiply(rx(lean)).multiply(rz(blend(.05*shift-.08*j+.11*hit,0)+(aya?blend(.09*beat-.19*chamber+.16*air.sweep,0):0))),celebrating,down?.chest),spine)
    const gazeUp=cheer&&ry(cheer.headTurn).multiply(rx(cheer.headPitch))
    // Once the skull rests on the boards it rolls toward the viewer.
    const loll=(q:T.Quaternion,share=1)=>{
      if(gazeUp)q.slerp(gazeUp,joy)
      return down?q.slerp(rz(down.turn*share).multiply(rx(down.head+rest.chin*down.drop)),fall):q
    }
    // Keep the gaze steady as the chest breathes beneath the neck.
    const neck=chest.clone()
    if(aya){
      // Split the turn between neck and skull, so the scarf twists with both.
      const gaze=loll(ry(blend(-.52+.3*j-.2*hit,-.2)).multiply(rx(blend(.1+.08*air.sweep-.26*m.impact+.1*g-.14*launch+.15*float+.004*m.sink,0))))
      pose('neck',neck.slerp(gaze,.5),chest)
      pose('head',gaze,neck)
    }else pose('head',loll(ry(-.66+.17*j-.18*hit).multiply(rx(.15+.11*air.sweep-.32*m.impact+.12*g))),chest)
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
    const torso=new T.Vector3(0,.07*size,0).applyQuaternion(hips).add(new T.Vector3(0,.07*size,0).applyQuaternion(spine))
      .add(new T.Vector3(0,hip+.009*size,lunge))
    if(!collar&&(down||cheer)){
      const top=new T.Vector3(0,57,-4).applyQuaternion(chest).add(torso)
      tails.position.lerp(new T.Vector3(top.z,top.y,-top.x),down?fall:joy)
    }
    const flat=T.MathUtils.smoothstep(m.fall,landing.hips,landing.head+12)
    tails.rotation.y=.95*flat
    // Face up, the silk catches the full sun. Keep its dye.
    silk.color.copy(dyed).multiplyScalar(1-.55*flat)
    ribbons.forEach((animate,i)=>animate(time,m.cloth[i]!,flat,down?1.5-tails.position.y:undefined))
    for(const {side,mark} of feet){
      const front=side===1,reach=front?k:0
      const suffix=front?'R':'L'
      // Solve knee flexion from horizontal reach and height above the board.
      const spacing=front?71-close*23-(aya?10:0):60+(aya?6:0)
      const foot=footwork(m,front)
      const stance=side*spacing-(front?14*coil:0)+foot.slide-(front?21*air.load:25*air.sweep)-(front?34*tuck:26*heel)-arc*(7+20*travel)-(front?chamber*22:0)
      const gather=cheer?front?cheer.front:cheer.rear:0
      const step=T.MathUtils.lerp(stance,side*(front?30:26),gather)
      const offset=T.MathUtils.lerp(step,aerial?Math.min(187,gap-14):Math.min(171,gap-32),reach)-lunge-side*size*.058*Math.sin(twist)
      const targetLift=aerial?141-.45*f.height:141
      const plant=front?jump.plantFront:jump.plantRear
      // Hold the boot on the boards through the push, then keep it above them.
      const lift=Math.max(-f.height,-f.height*plant-9*jump.lead*(1-reach)+(aya?(front?13*coil:19*heel+17*air.sweep):0)+(front?32*air.load+18*air.recover:44*air.sweep)+(front?67*tuck:56*heel)*(1-reach)+reach*targetLift+foot.lift+(front?chamber*91*(1-k):0)+(cheer?(front?cheer.frontLift+9*cheer.tuck:cheer.rearLift+24*cheer.tuck):0))
      const point=calm*(.5*jump.launch-.12*jump.lead)+.45*(cheer?.tuck??0)
      const limp=down&&collapse(down,side,hips,hip,lunge,step)
      const release=T.MathUtils.smoothstep(m.fall,12,landing.back-4)
      if(front){
        const height=hip-23-lift-size*.058*Math.sin(roll)
        const a=size*.248,b=size*.203
        const span=T.MathUtils.clamp(Math.hypot(offset,height),a-b+.1,a+b-.1)
        const aim=Math.atan2(offset,height)
        const thighAngle=aim+Math.acos((a*a+span*span-b*b)/(2*a*span))
        const shinAngle=aim-Math.acos((b*b+span*span-a*a)/(2*b*span))
        const upper=rx(.048-thighAngle),lower=rx(-.108-shinAngle)
        const thigh=pose('thighR',limp?upper.slerp(limp.thigh,fall):upper,hips)
        const shin=pose('shinR',limp?lower.slerp(limp.shin,fall):lower,thigh)
        const sole=ry(-.16).multiply(rx(foot.roll+point+.43*tuck*(1-reach)-reach*(aerial?.82:1.16)+.44*chamber*(1-k)))
        pose('footR',limp?sole.slerp(limp.foot,release):sole,shin)
        mark.position.set(offset+lunge+8,1,37)
      }else{
        const leg=rearLeg(size,hips,hip,lunge,model.position.z,step,lift,foot.roll+point+.38*heel+.42*air.sweep,chamber,d===1)
        const thigh=pose('thighL',limp?leg.thigh.slerp(limp.thigh,fall):leg.thigh,hips)
        const shin=pose('shinL',limp?leg.shin.slerp(limp.shin,fall):leg.shin,thigh)
        pose('footL',limp?leg.foot.slerp(limp.foot,release):leg.foot,shin)
        mark.rotation.set(-Math.PI/2,leg.yaw,0,'YXZ')
        mark.position.set(step+5,1,-45)
      }
      mark.visible=!!f.hp&&root.position.y<4&&lift<18
      const hands=reachFor(side,chest,torso,down,cheer)
      const rotations=armPose(side,size,{
        aya,chest,sweep:air.sweep,guard:g,leap:{load:.85*jump.load*calm,launch,float},jab:j,kick:chamber,wind,recoil:hit,close,time,stride,facing:d,...(hands&&{reach:hands})
      })
      const arm=pose('upper_arm'+suffix,rotations.upper,chest)
      if(aya)pose('deltoid'+suffix,chest.clone().slerp(rotations.upper,.5),chest)
      pose('elbow'+suffix,arm.clone().slerp(rotations.lower,.5),arm)
      const forearm=pose('forearm'+suffix,rotations.lower,arm)
      pose('hand'+suffix,rotations.hand,forearm)
    }
    if(down){
      // Keep the soft shadow under the body as it stretches out.
      contact.position.x+=d*(lunge-14*down.drop)
      contact.scale.x*=1+.45*down.drop
      contact.scale.y*=1+.75*down.drop
    }
    root.updateMatrixWorld(true)
    simulate(time,reset,!!down)
  }
}
