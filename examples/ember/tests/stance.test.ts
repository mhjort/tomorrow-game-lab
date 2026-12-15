import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Quaternion,Vector3} from 'three/webgpu'
import {rearLeg} from '../src/stance.ts'

test('idle sway and guard keep the heel and ball of each rear boot planted',()=>{
  const size=348
  const hips=new Quaternion().setFromAxisAngle(new Vector3(0,1,0),-.32)
  for(const ren of [true,false]){
    for(const hip of [124,137,141]){
      for(const sway of [-2,0,2]){
        const leg=rearLeg(size,hips,hip,sway,0,-60,0,0,0,ren)
        const knee=new Vector3(.058,-.009,0).multiplyScalar(size).applyQuaternion(hips)
          .add(new Vector3(0,hip+.009*size,sway))
          .add(new Vector3(.029,-.248,.012).multiplyScalar(size).applyQuaternion(leg.thigh))
        const ankle=knee.clone().add(new Vector3(.021,-.203,-.022).multiplyScalar(size).applyQuaternion(leg.shin))
        assert.ok(Math.abs(ankle.z+60)<.01)
        assert.ok(knee.x>ankle.x)
        assert.ok(knee.z-ankle.z<50)
        // Rest sole heights and longitudinal offsets measured from the GLBs.
        for(const [height,offset] of [[ren?2:3,-12],[0,20]] as const){
          const sole=new Vector3(0,height-.065*size,offset).applyQuaternion(leg.foot).add(ankle)
          assert.ok(Math.abs(sole.y)<1)
        }
      }
    }
  }
})
