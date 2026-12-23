// Measures the posed, skinned meshes, so "lying on the floor" is a number.
import {readFileSync} from 'node:fs'
import * as T from 'three/webgpu'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js'
import {warrior} from '../src/warrior.ts'
import {animate,motion} from '../src/motion.ts'
import type {Hero} from '../src/finish.ts'
import type {Fighter} from '../src/duel.ts'

Object.assign(globalThis,{self:globalThis,createImageBitmap:async()=>({width:1,height:1})})

/** Lowest point of each body part on one tick, by dominant bone. The boards are at 0. */
export type Clearance=Map<string,number>
export async function stage(hero:Hero){
  const bytes=readFileSync(new URL('../public/models/'+hero+'.glb',import.meta.url))
  const {scene}=await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(Uint8Array.from(bytes).buffer,'')
  const side=hero==='sora'?-1:1
  const pose=warrior(new T.Scene(),side,new T.MeshBasicMaterial(),scene)
  const parts:{mesh:T.SkinnedMesh,names:string[]}[]=[]
  scene.traverse(mesh=>{
    if(!(mesh instanceof T.SkinnedMesh))return
    const ids=mesh.geometry.getAttribute('skinIndex'),weights=mesh.geometry.getAttribute('skinWeight')
    parts.push({mesh,names:Array.from({length:ids.count},(_,i)=>{
      let best=0
      for(let j=1;j<4;j++)if(weights.getComponent(i,j)>weights.getComponent(i,best))best=j
      return mesh.skeleton.bones[ids.getComponent(i,best)]!.name
    })})
  })
  const fighter:Fighter={x:640,guard:false,walk:0,jump:0,height:0,drift:0,stun:0,move:'',age:0,hp:100}
  const m=motion(fighter.x),point=new T.Vector3()
  let time=0
  return {scene,fighter,
    tick(won=false,finished=false){
      animate(m,fighter,side,time,finished,won)
      pose(fighter,time,200,m,!time)
      time++
      return m
    },
    clearance(){
      const low:Clearance=new Map()
      for(const {mesh,names} of parts){
        for(const [i,name] of names.entries()){
          const y=mesh.getVertexPosition(i,point).applyMatrix4(mesh.matrixWorld).y
          if(y<(low.get(name)??Infinity))low.set(name,y)
        }
      }
      return low
    }}
}
