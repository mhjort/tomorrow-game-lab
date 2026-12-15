import {test} from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three/webgpu'
import {garment,coatPanel} from '../src/fabric.ts'

test('cloth moves under acceleration and keeps UV duplicates together and belt anchored',()=>{
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute([0,.8,0,.1,.8,0,0,1.05,0,0,.8,0],3))
  geo.setIndex([0,1,2,3,1,2])
  geo.computeVertexNormals()
  geo.setAttribute('skinIndex',new T.Uint16BufferAttribute(new Uint16Array(16),4))
  geo.setAttribute('skinWeight',new T.Float32BufferAttribute(Array(4).fill([1,0,0,0]).flat(),4))
  const mesh=new T.SkinnedMesh(geo),bone=new T.Bone()
  mesh.add(bone)
  mesh.bind(new T.Skeleton([bone]))
  const simulate=garment(mesh,true)
  const pos=geo.getAttribute('position')
  simulate(0,true,false)
  bone.position.x=9
  mesh.updateMatrixWorld(true)
  simulate(1,false,false)
  assert.ok(pos.getX(0)<0)
  assert.equal(pos.getX(0),pos.getX(3))
  assert.equal(pos.getX(2),0)
  simulate(2,true,false)
  assert.ok(Math.abs(pos.getX(0))<1e-6)
})

test('coat panel stays pinned to its belt through a reversal and resets cleanly',()=>{
  const root=new T.Group()
  const step=coatPanel(root,1,true)
  const panel=root.children[0]
  assert.ok(panel instanceof T.Mesh)
  const pos=panel.geometry.getAttribute('position')
  step(0,136,0,0,0,1,true,0)
  const pin=pos.getX(0),hem=pos.getX(pos.count-1)
  for(let i=0;i<70;i++){
    step(100*Math.sin(i*.25),136,0,0,0,i,false,0)
    assert.equal(pos.getX(0),pin)
    assert.ok(Number.isFinite(pos.getY(pos.count-1)))
  }
  assert.notEqual(pos.getX(pos.count-1),hem)
  step(0,136,0,0,0,1,true,0)
  assert.equal(pos.getX(pos.count-1),hem)
})
