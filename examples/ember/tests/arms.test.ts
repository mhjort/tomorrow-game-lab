import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Euler,Quaternion,Vector3} from 'three/webgpu'
import {armBind,armPose,type ArmPose} from '../src/arms.ts'

function pose(jab=0,guard=0,kick=0):ArmPose{
  const chest=new Quaternion().setFromEuler(new Euler(.16+.22*jab-.46*kick,-.83+1.16*jab+.2*kick,-.08*jab,'YXZ'))
  return {chest,jab,guard,kick,wind:0,recoil:0,close:0,fall:0,time:0,stride:0,facing:1}
}

function joints(side:number,p:ArmPose){
  const q=armPose(side,348,p)
  const bind=p.aya?armBind.aya:armBind.ren
  const neck=new Vector3(0,.197,0).applyQuaternion(p.chest)
  const shoulder=new Vector3(-side*bind.shoulder[0],bind.shoulder[1],0).applyQuaternion(p.chest).sub(neck).multiplyScalar(348)
  const upper=new Vector3(-side*bind.upper[0],bind.upper[1],0).applyQuaternion(q.upper).multiplyScalar(348)
  const lower=new Vector3(-side*bind.lower[0],bind.lower[1],0).applyQuaternion(q.lower).multiplyScalar(348)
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

// Every blend Aya's moves pass through, sampled at the rate of the fastest strike.
const blends:Partial<ArmPose>[]=Array.from({length:31},(_,i)=>i/30).flatMap(t=>[
  {jab:t},{guard:t},{kick:t},{sweep:t},{recoil:t},{kick:t,sweep:1-t},{guard:1-t,jab:t}
])

test('Aya bends each elbow about one hinge and never backwards',()=>{
  for(const side of [1,-1]){
    for(const blend of blends){
      const p={...pose(),aya:true,...blend}
      const {upper,lower}=joints(side,p)
      const q=armPose(side,348,p)
      // The bind-pose crease faces +Z. Undo the punch's shoulder roll first.
      const axis=new Vector3(-side*armBind.aya.upper[0],armBind.aya.upper[1],0).normalize()
      const crease=new Vector3(0,0,1).applyAxisAngle(axis,(side===1?p.jab:0)*side*.25).applyQuaternion(q.upper)
      const angle=upper.angleTo(lower)
      assert.ok(angle<2.45,`elbow folds to ${angle}`)
      if(angle>.1){
        const bend=lower.clone().addScaledVector(upper,-lower.dot(upper)/upper.lengthSq()).normalize()
        assert.ok(bend.dot(crease)>.99,`side ${side} ${JSON.stringify(blend)} bends ${bend.dot(crease)} off its crease`)
      }
    }
  }
})

test('Aya keeps her wrists within a relaxed range and turns the palm down as she punches',()=>{
  for(const side of [1,-1]){
    for(const blend of blends){
      for(let time=0;time<160;time+=20){
        const {lower,hand}=joints(side,{...pose(),aya:true,time,...blend})
        assert.ok(lower.angleTo(hand)<.22)
      }
    }
  }
  const back=(jab:number)=>new Vector3(0,1,0).applyQuaternion(armPose(1,348,{...pose(jab),aya:true}).hand)
  assert.ok(back(1).y>.8,`back of the fist faces ${back(1).toArray()}`)
  assert.ok(back(0).y<.7)
})

test('every fighter guards with the elbows down and the fists below the eyes',()=>{
  // The squared chest of a full guard, from warrior.ts.
  for(const [aya,yaw,drop,rise] of [[true,-.5,.5,.6],[false,-.53,.35,.6]] as const){
    const chest=new Quaternion().setFromEuler(new Euler(.2,yaw,0,'YXZ'))
    for(let time=0;time<180;time+=5){
      const p={...pose(0,1),aya,chest,time}
      for(const side of [1,-1]){
        const {upper,lower,fist}=joints(side,p)
        const label=`aya ${aya} side ${side}`
        assert.ok(upper.y/upper.length()<-drop,`${label} upper arm at ${upper.y/upper.length()}`)
        assert.ok(lower.y/lower.length()>rise,`${label} forearm at ${lower.y/lower.length()}`)
        assert.ok(fist.y>-28&&fist.y<12,`${label} fist at ${fist.y}`)
      }
    }
  }
})
