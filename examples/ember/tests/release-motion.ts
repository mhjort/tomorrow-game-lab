// Run after pnpm release. The lab's Pages test builds the GLBs first.
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import * as T from 'three/webgpu'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js'
import {warrior} from '../src/warrior.ts'
import {motion} from '../src/motion.ts'
import type {Fighter} from '../src/duel.ts'

// This isolated Node process only needs geometry. Keep the texture slot so
// warrior selects the same skinned surface it animates in the browser.
Object.assign(globalThis,{self:globalThis,createImageBitmap:async()=>({width:1,height:1})})

for(const [name,side] of [['ren',1],['aya',1],['sora',-1]] as const){
  test(name+' has no stretched triangles during idle in the optimized build',async()=>{
    const bytes=readFileSync(new URL('../dist/models/'+name+'.glb',import.meta.url))
    const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
    const {scene}=await loader.parseAsync(Uint8Array.from(bytes).buffer,'')
    if(name==='aya'){
      assert.equal(scene.getObjectByName('chest')?.parent?.name,'spine')
      assert.equal(scene.getObjectByName('neck')?.parent?.name,'chest')
      assert.equal(scene.getObjectByName('head')?.parent?.name,'neck')
    }
    const pose=warrior(new T.Scene(),side,new T.MeshBasicMaterial(),scene)
    const fighter:Fighter={x:423,guard:false,walk:0,jump:0,height:0,drift:0,stun:0,move:'',age:0,hp:100}
    const idle=motion(fighter.x)
    const skins:T.SkinnedMesh[]=[]
    scene.traverse(o=>{
      if(o instanceof T.SkinnedMesh && o.material instanceof T.MeshStandardMaterial && o.material.map)skins.push(o)
    })
    assert.ok(skins.length)
    const head=scene.getObjectByName('head')
    assert.ok(head)
    const surfaces=skins.map(mesh=>{
      const index=mesh.geometry.getIndex()
      assert.ok(index)
      const points=Array.from({length:mesh.geometry.getAttribute('position').count},()=>new T.Vector3())
      // Decode in the bind pose before the first tick. Track both the
      // lower mask and the nose independently of world-space breathing.
      const bind=mesh.skeleton.bones[0]!.matrixWorld.clone()
        .multiply(mesh.skeleton.boneInverses[0]!).multiply(mesh.bindMatrix)
      const mask=new Map<number,T.Vector3>()
      const position=mesh.geometry.getAttribute('position')
      for(let i=0;i<position.count;i++){
        const p=new T.Vector3().fromBufferAttribute(position,i).applyMatrix4(bind)
        if(name==='aya'?p.z>.085 && p.y>1.575 && p.y<1.72:Math.abs(p.x)<.065 && p.z>.12 && p.y>1.572 && p.y<1.705)mask.set(i,p)
      }
      assert.ok([...mask.values()].some(p=>p.y<(name==='aya'?1.63:1.60)),'sample the chin')
      assert.ok([...mask.values()].some(p=>p.y>1.66),'sample the nose')
      return {mesh,index,points,mask}
    })
    // One breathing cycle. Healthy idle edges peak at 62 world units on
    // these 348-unit fighters. A wrapped hood vertex stretched one to 348.
    const origin=new T.Vector3(),offset=new T.Vector3()
    for(let tick=0;tick<=100;tick++){
      pose(fighter,tick,434,idle,tick===0)
      head.getWorldPosition(origin)
      for(const {mesh,index,points,mask} of surfaces){
        for(const [i,p] of points.entries())mesh.getVertexPosition(i,p).applyMatrix4(mesh.matrixWorld)
        for(const [i,start] of mask){
          offset.subVectors(points[i]!,origin)
          if(!tick)start.copy(offset)
          assert.ok(start.distanceTo(offset)<.01, `${name} face drift at tick ${tick}, vertex ${i}`)
        }
        for(let i=0;i<index.count;i++){
          const a=index.getX(i),b=index.getX(i%3===2?i-2:i+1)
          const lengthSq=points[a]!.distanceToSquared(points[b]!)
          if(!(lengthSq<100**2))assert.fail(`${name} tick ${tick}, edge ${a}–${b} length ${Math.sqrt(lengthSq)}`)
        }
      }
    }
  })
}
