import {MathUtils,Matrix4,Quaternion,Vector3} from 'three/webgpu'

const x=new Vector3(1,0,0),z=new Vector3(0,0,1)
const rx=(angle:number)=>new Quaternion().setFromAxisAngle(x,angle)
const rz=(angle:number)=>new Quaternion().setFromAxisAngle(z,angle)

export interface ArmPose {
  chest:Quaternion
  aya?:boolean
  sweep?:number
  leap?:{load:number,launch:number,float:number}
  guard:number
  jab:number
  kick:number
  wind:number
  recoil:number
  close:number
  /** Overrides the hands. Offset from the shoulder in fractions of height, and where the elbow points. */
  reach?:{weight:number,hand:Vector3,elbow:Vector3,palm:number}
  time:number
  stride:number
  facing:number
}

// Rotate from the T pose through a relaxed, hanging arm. This keeps the
// elbow crease facing the same way through a bend and a straight punch.
function align(axis:Vector3,direction:Vector3,side:number,turn:number){
  const pitch=Math.atan2(direction.z,-direction.y)
  const base=rx(-pitch).multiply(rz(side*Math.PI/2))
  const correction=new Quaternion().setFromUnitVectors(axis.clone().normalize().applyQuaternion(base),direction.clone().normalize())
  return correction.multiply(base).multiply(new Quaternion().setFromAxisAngle(axis.clone().normalize(),turn*side))
}

// Bind landmarks from assets/src/_fighter.py, in fractions of standing height.
export const armBind={
  ren:{shoulder:[.125,.11],upper:[.143,-.01],lower:[.128,-.005]},
  aya:{shoulder:[.094,.098],upper:[.142,-.0085],lower:[.132,-.0015]}
} as const

// Turn a bind frame (bone, hinge) onto a posed one. Sharing the hinge between
// both halves of Aya's arm makes the elbow a true hinge. Twist is added after.
function hinged(bind:Vector3,direction:Vector3,hinge:Vector3,twist:number){
  const frame=(axis:Vector3,normal:Vector3)=>{
    const u=axis.clone().normalize(),n=normal.clone().addScaledVector(u,-normal.dot(u)).normalize()
    return new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(u,n,u.clone().cross(n)))
  }
  // In the T pose the elbow crease and the thumb both face forward.
  return frame(direction,hinge).multiply(frame(bind,bind.clone().cross(z)).invert())
    .multiply(new Quaternion().setFromAxisAngle(bind.clone().normalize(),twist))
}

export function armPose(side:number,size:number,p:ArmPose){
  // Rig coordinates: +Z is forward and -X is the camera-side punching arm.
  // Locations are relative to the chest so the guard follows torso motion.
  const near=side===1
  const bind=p.aya?armBind.aya:armBind.ren
  const shoulder=new Vector3(-side*bind.shoulder[0],bind.shoulder[1],0).applyQuaternion(p.chest)
  const neck=new Vector3(0,.197,0).applyQuaternion(p.chest)
  const upper=new Vector3(-side*bind.upper[0],bind.upper[1],0)
  const lower=new Vector3(-side*bind.lower[0],bind.lower[1],0)
  const a=upper.length(),b=lower.length()
  const pulse=Math.sin(p.time*.078+side*1.6+p.facing)
  const drift=Math.sin(p.time*.046+side*.8+p.facing*.75)
  const block=MathUtils.smoothstep(p.guard,0,1)
  const punch=near?p.jab:0
  const rest=near?new Vector3(-29,-25,19):new Vector3(9,-17,80-9*p.close)
  // Tuck the elbows on block and keep the rear fist beside the chin.
  const cover=near?new Vector3(-24,-22,34):new Vector3(12,-14,56)
  const offset=rest.lerp(cover,block)
  offset.lerp(near?new Vector3(-48,-65,-46):new Vector3(15,-9,106),p.sweep??0)
  if(p.aya){
    // High rear fist, low probing lead. Tuck the elbows on block and
    // fan the arms apart to counterbalance the kicking leg.
    const ready=near?new Vector3(-30,-21,34):new Vector3(12,-27,88-12*p.close)
    ready.lerp(near?new Vector3(-16,-24,30):new Vector3(10,-20,46),block)
    ready.lerp(near?new Vector3(-36,-68,4):new Vector3(18,3,68),p.kick)
    ready.lerp(near?new Vector3(-58,-104,-34):new Vector3(19,-38,112),p.sweep??0)
    offset.copy(ready)
  }
  if(p.leap){
    // Drop the fists to wind up, throw them up with the launch, then let the
    // arms float wide for balance. The lead arm rides higher than the rear.
    offset.lerp(near?new Vector3(-42,-66,2):new Vector3(18,-70,62),p.leap.load)
    offset.lerp(near?new Vector3(-36,2,44):new Vector3(20,16,78),p.leap.launch)
    offset.lerp(near?new Vector3(-72,-82,-38):new Vector3(46,-42,98),p.leap.float)
  }
  if(!near)offset.lerp(new Vector3(17,-12,32),p.jab)
  offset.y+=2.6*pulse+1.4*side*p.stride-14*p.recoil-9*p.kick
  offset.z+=3.8*drift-5*p.wind-8*p.recoil+(near?0:9)*p.kick
  offset.x-=side*(2*drift+7*p.recoil+6*p.kick)
  const target=neck.clone().addScaledVector(offset,1/size)
  const reach=shoulder.clone().add(new Vector3(p.aya?.066:.084,-.006,.276))
  target.lerp(reach,punch)
  const axis=target.sub(shoulder)
  // Keep the glove ahead of the elbow through recoil and torso rotation.
  if(!near)axis.z=Math.max(.107,axis.z)
  const distance=MathUtils.clamp(axis.length(),.132,a+b-.001)
  axis.normalize()
  // Hang Aya's elbows by the ribs instead of winging them out level.
  const pole=p.aya?new Vector3(-side*(.2+.22*p.kick),-1,-.12-.9*(near?p.sweep??0:0)):new Vector3(-side*(.43+.22*p.kick),-1,-.27)
  pole.addScaledVector(axis,-pole.dot(axis)).normalize()
  const along=(a*a+distance*distance-b*b)/(2*distance)
  const humerus=axis.clone().multiplyScalar(along).addScaledVector(pole,Math.sqrt(Math.max(0,a*a-along*along)))
  const forearm=axis.clone().multiplyScalar(distance).sub(humerus)
  const upperRotation=align(upper,humerus,side,0)
  const lowerRotation=align(lower,forearm,side,-.12-.55*punch+.08*block)
  // Rotate through the forearm. Keep the knuckles in line as contact nears.
  const handRotation=lowerRotation.clone().multiply(rz(-side*.045*(1-punch)))
  if(p.aya){
    // Thumbs up in guard, palm down at full extension. Spread the turn over
    // the shoulder, forearm and wrist, as the radius rolls around the ulna.
    const hinge=axis.clone().cross(pole).negate()
    const palm=.3+1.05*punch
    upperRotation.copy(hinged(upper,humerus,hinge,-side*.25*punch))
    lowerRotation.copy(hinged(lower,forearm,hinge,-side*.8*palm))
    // Cock the wrist back a little at rest and settle it behind the forearm.
    const cock=(.13+.05*Math.sin(p.time*.078+side*1.6+p.facing-.9))*(1-punch)*(1-.5*block)
    handRotation.copy(lowerRotation)
      .multiply(new Quaternion().setFromAxisAngle(lower.clone().normalize(),-side*.2*palm))
      .multiply(rz(-side*cock))
  }
  if(p.reach?.weight){
    const {weight,hand,elbow,palm}=p.reach
    const line=hand.clone()
    const span=MathUtils.clamp(line.length(),.1,a+b-.001)
    line.normalize()
    const out=elbow.clone().addScaledVector(line,-elbow.dot(line)).normalize()
    const near=(a*a+span*span-b*b)/(2*span)
    const top=line.clone().multiplyScalar(near).addScaledVector(out,Math.sqrt(Math.max(0,a*a-near*near)))
    const rest=line.clone().multiplyScalar(span).sub(top)
    const hinge=line.clone().cross(out).negate()
    const twist=-side*palm
    upperRotation.slerp(hinged(upper,top,hinge,twist*.15),weight)
    lowerRotation.slerp(hinged(lower,rest,hinge,twist*.7),weight)
    handRotation.slerp(hinged(lower,rest,hinge,twist),weight)
  }
  return {upper:upperRotation,lower:lowerRotation,hand:handRotation}
}
