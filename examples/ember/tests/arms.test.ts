import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Euler,Quaternion,Vector3} from 'three/webgpu'
import {armPose,type ArmPose} from '../src/arms.ts'

function pose(jab=0,guard=0,kick=0):ArmPose{
  const chest=new Quaternion().setFromEuler(new Euler(.16+.22*jab-.46*kick,-.83+1.16*jab+.2*kick,-.08*jab,'YXZ'))
  return {chest,jab,guard,kick,wind:0,recoil:0,close:0,fall:0,time:0,stride:0,facing:1}
}

function joints(side:number,p:ArmPose){
  const q=armPose(side,348,p)
  const neck=new Vector3(0,.197,0).applyQuaternion(p.chest)
  const shoulder=new Vector3(-side*.125,.11,0).applyQuaternion(p.chest).sub(neck).multiplyScalar(348)
  const upper=new Vector3(-side*.143,-.01,0).applyQuaternion(q.upper).multiplyScalar(348)
  const lower=new Vector3(-side*.128,-.005,0).applyQuaternion(q.lower).multiplyScalar(348)
  const elbow=shoulder.clone().add(upper)
  const wrist=elbow.clone().add(lower)
  const hand=new Vector3(-side*15,0,0).applyQuaternion(q.hand)
  const fist=wrist.clone().add(hand)
  return {fist,elbow,upper,lower,hand}
}

test('guard stays compact through the shuffle without folding either wrist',()=>{
  for(const guard of [0,.5,1]){
    for(let time=0;time<180;time++){
      const p={...pose(0,guard),time,stride:Math.sin(time*.33)}
      const near=joints(1,p),far=joints(-1,p)
      assert.ok(near.fist.distanceTo(far.fist)>24)
      assert.ok(near.fist.length()<55)
      for(const arm of [near,far]){
        assert.ok(arm.elbow.y<arm.fist.y)
        assert.ok(arm.lower.angleTo(arm.hand)<.1)
      }
    }
  }
})

test('jab extends with a straight wrist and the other glove stays up',()=>{
  const ready=joints(1,pose())
  const punch=joints(1,pose(1))
  assert.ok(punch.fist.z>ready.fist.z+65)
  assert.ok(punch.upper.angleTo(punch.lower)<.22)
  assert.ok(punch.lower.angleTo(punch.hand)<.05)
  const free=joints(-1,pose(1))
  assert.ok(free.fist.length()<57&&free.fist.y>0)
})

test('elbows keep a natural bend through recoil and kick transitions',()=>{
  for(const side of [1,-1]){
    for(let i=0;i<=30;i++){
      const p={...pose(0,0,i/30),recoil:1-i/30,close:1}
      const {upper,lower}=joints(side,p)
      assert.ok(upper.angleTo(lower)<2.2)
    }
  }
})
