import {MathUtils,Matrix4,Quaternion,Vector3} from 'three/webgpu'

const up=new Vector3(0,1,0)
const right=new Vector3(1,0,0)
// Bind landmarks from assets/src/_fighter.py, in fractions of standing height.
// The rear leg is the left leg on the rig before the scene mirrors the fighter.
const upper=new Vector3(.029,-.248,.012)
const lower=new Vector3(.021,-.203,-.022)

function orient(bind:Vector3,direction:Vector3,yaw:number){
  const turn=new Quaternion().setFromAxisAngle(up,yaw)
  const from=bind.clone().normalize().applyQuaternion(turn)
  return new Quaternion().setFromUnitVectors(from,direction.normalize()).multiply(turn)
}

// Solve the knee in the plane of the turned-out boot. +X points away from
// the camera, +Z toward the opponent. Keep the sole independent of shin roll.
export function rearLeg(size:number,hips:Quaternion,hip:number,lunge:number,depth:number,
  step:number,lift:number,roll:number,kick:number,ren:boolean){
  const origin=new Vector3(.058,-.009,0).multiplyScalar(size).applyQuaternion(hips)
  origin.add(new Vector3(-depth,hip+.009*size,lunge))
  const ankle=new Vector3(34, (ren?21.35:20.55)+lift,step)
  const axis=ankle.clone().sub(origin)
  const a=upper.length()*size,b=lower.length()*size
  const distance=MathUtils.clamp(axis.length(),a-b+.01,a+b-.01)
  axis.normalize()
  const yaw=1.13+.48*kick
  const kneeYaw=1.54+.15*kick
  const bend=new Vector3(Math.sin(kneeYaw),0,Math.cos(kneeYaw))
  bend.addScaledVector(axis,-bend.dot(axis)).normalize()
  const along=(a*a+distance*distance-b*b)/(2*distance)
  const thigh=axis.clone().multiplyScalar(along).addScaledVector(bend,Math.sqrt(Math.max(0,a*a-along*along)))
  const shin=axis.clone().multiplyScalar(distance).sub(thigh)
  return {
    thigh:orient(upper,thigh,yaw*.64),
    shin:orient(lower,shin,yaw*.9),
    foot:new Quaternion().setFromAxisAngle(up,yaw).multiply(
      new Quaternion().setFromAxisAngle(right,roll-(ren?.054:.078))),
    yaw
  }
}

/** Solve a loose leg from any hip to any ankle. The kneecap faces `knee`. Side is 1 for the near, right leg. */
export function looseLeg(side:number,size:number,origin:Vector3,ankle:Vector3,knee:Vector3){
  const thighBind=new Vector3(-side*upper.x,upper.y,upper.z),shinBind=new Vector3(-side*lower.x,lower.y,lower.z)
  const axis=ankle.clone().sub(origin)
  const a=thighBind.length()*size,b=shinBind.length()*size
  const distance=MathUtils.clamp(axis.length(),a-b+.01,a+b-.01)
  axis.normalize()
  const bend=knee.clone().addScaledVector(axis,-knee.dot(axis)).normalize()
  const along=(a*a+distance*distance-b*b)/(2*distance)
  const thigh=axis.clone().multiplyScalar(along).addScaledVector(bend,Math.sqrt(Math.max(0,a*a-along*along)))
  const shin=axis.clone().multiplyScalar(distance).sub(thigh)
  const turn=(bind:Vector3,direction:Vector3)=>{
    const basis=(line:Vector3,front:Vector3)=>{
      const u=line.clone().normalize(),n=front.clone().addScaledVector(u,-front.dot(u)).normalize()
      return new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(u,n,u.clone().cross(n)))
    }
    return basis(direction,bend).multiply(basis(bind,new Vector3(0,0,1)).invert())
  }
  return {thigh:turn(thighBind,thigh),shin:turn(shinBind,shin)}
}
