import {MathUtils,Quaternion,Vector3} from 'three/webgpu'

const x=new Vector3(1,0,0),z=new Vector3(0,0,1)
const rx=(angle:number)=>new Quaternion().setFromAxisAngle(x,angle)
const rz=(angle:number)=>new Quaternion().setFromAxisAngle(z,angle)

export interface ArmPose {
  chest:Quaternion
  sweep?:number
  guard:number
  jab:number
  kick:number
  wind:number
  recoil:number
  close:number
  fall:number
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

export function armPose(side:number,size:number,p:ArmPose){
  // Rig coordinates: +Z is forward and -X is the camera-side punching arm.
  // Locations are relative to the chest so the guard follows torso motion.
  const near=side===1
  const shoulder=new Vector3(-side*.125,.11,0).applyQuaternion(p.chest)
  const neck=new Vector3(0,.197,0).applyQuaternion(p.chest)
  const upper=new Vector3(-side*.143,-.01,0)
  const lower=new Vector3(-side*.128,-.005,0)
  const a=upper.length(),b=lower.length()
  const pulse=Math.sin(p.time*.078+side*1.6+p.facing)
  const drift=Math.sin(p.time*.046+side*.8+p.facing*.75)
  const block=MathUtils.smoothstep(p.guard,0,1)
  const punch=near?p.jab:0
  const rest=near?new Vector3(-29,-25,19):new Vector3(9,-17,80-9*p.close)
  const cover=near?new Vector3(-25,-5,25):new Vector3(4,1,63)
  const offset=rest.lerp(cover,block)
  offset.lerp(near?new Vector3(-48,-65,-46):new Vector3(15,-9,106),p.sweep??0)
  if(!near)offset.lerp(new Vector3(17,-12,32),p.jab)
  offset.y+=2.6*pulse+1.4*side*p.stride-14*p.recoil-9*p.kick
  offset.z+=3.8*drift-5*p.wind-8*p.recoil+(near?0:9)*p.kick
  offset.x-=side*(2*drift+7*p.recoil+6*p.kick)
  const target=neck.clone().addScaledVector(offset,1/size)
  const reach=shoulder.clone().add(new Vector3(.084,-.006,.276))
  target.lerp(reach,punch)
  const axis=target.sub(shoulder)
  // Keep the glove ahead of the elbow through recoil and torso rotation.
  if(!near)axis.z=Math.max(.107,axis.z)
  const distance=MathUtils.clamp(axis.length(),.132,a+b-.001)
  axis.normalize()
  const pole=new Vector3(-side*(.43+.22*p.kick),-1,-.27)
  pole.addScaledVector(axis,-pole.dot(axis)).normalize()
  const along=(a*a+distance*distance-b*b)/(2*distance)
  const humerus=axis.clone().multiplyScalar(along).addScaledVector(pole,Math.sqrt(Math.max(0,a*a-along*along)))
  const forearm=axis.clone().multiplyScalar(distance).sub(humerus)
  const upperRotation=align(upper,humerus,side,0)
  const lowerRotation=align(lower,forearm,side,-.12-.55*punch+.08*block)
  // Rotate through the forearm. Keep the knuckles in line as contact nears.
  const handRotation=lowerRotation.clone().multiply(rz(-side*.045*(1-punch)))
  const relaxed=rz(side*1.02)
  const bent=rx(-.24).multiply(relaxed)
  return {
    upper:upperRotation.slerp(relaxed,p.fall),
    lower:lowerRotation.slerp(bent,p.fall),
    hand:handRotation.slerp(bent,p.fall)
  }
}
