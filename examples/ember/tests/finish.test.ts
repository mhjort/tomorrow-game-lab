import {test} from 'node:test'
import assert from 'node:assert/strict'
import {calm,cheerPose,fallPose,landing,pause,settled,type Hero} from '../src/finish.ts'
import {animate,motion} from '../src/motion.ts'
import {stage} from './finish-rig.ts'

const heroes:Hero[]=['ren','aya','sora']

test('the body drops like a weight and the parts land in turn',()=>{
  const drop=Array.from({length:landing.hips+1},(_,t)=>fallPose(t).drop)
  const speed=drop.slice(1).map((y,i)=>y-drop[i]!)
  for(let i=3;i<speed.length;i++)assert.ok(speed[i]!>=speed[i-1]!-1e-9,`slows down in the air at tick ${i}`)
  assert.ok(landing.hips<landing.back&&landing.back<landing.head&&landing.head<landing.arms&&landing.arms<landing.heels)
  const still=fallPose(settled)
  assert.deepEqual(fallPose(settled+200),still)
  for(const part of [still.pelvis,still.chest,still.head])assert.equal(part,-Math.PI/2)
  assert.equal(still.slide,1)
})

test('every pose channel moves without jumps',()=>{
  const numbers=(value:object):number[]=>Object.values(value).flatMap(v=>typeof v==='number'?[v]:numbers(v as object))
  const check=(name:string,end:number,pose:(t:number)=>object)=>{
    let before=numbers(pose(0))
    for(let t=1;t<=end;t++){
      const now=numbers(pose(t))
      // Lengths in world units may move 10 a tick, angles and offsets a small fraction.
      now.forEach((v,i)=>assert.ok(Math.abs(v-before[i]!)<(Math.abs(v)>1.6||Math.abs(before[i]!)>1.6?10:1.9),`${name} channel ${i} jumps at ${t}`))
      before=now
    }
  }
  check('fall',settled+5,fallPose)
  for(const hero of heroes)for(const seed of [0,137,802])check(hero,6000,t=>cheerPose(hero,t,seed))
})

test('a fighter knocked out in the air waits for the boards before landing',()=>{
  const f={x:423,hp:0,age:0,walk:0,jump:20,height:120,drift:0,guard:false,stun:13,move:''} as const
  const m=motion(f.x)
  for(let i=0;i<40;i++)animate(m,f,1,i,true)
  assert.ok(fallPose(m.fall).drop<.2)
  for(let i=0;i<100;i++)animate(m,{...f,jump:0,height:0},1,40+i,true)
  assert.equal(m.fall,settled)
})

test('only the winner celebrates, and never before the duel',()=>{
  const f={x:423,hp:100,age:0,walk:0,jump:0,height:0,drift:0,guard:false,stun:0,move:''} as const
  const m=motion(f.x)
  for(let i=0;i<60;i++)animate(m,f,1,i,true)
  assert.equal(m.cheer,0)
  for(let i=0;i<60;i++)animate(m,f,1,i,true,true)
  assert.equal(m.cheer,60)
  assert.equal(cheerPose('ren',pause).weight,0)
})

test('the outburst plays once, then the winner rests without a loop',()=>{
  const channels=(hero:Hero,t:number,seed=0)=>{
    const p=cheerPose(hero,t,seed)
    return [...p.near,p.lean,p.turn,p.headPitch,p.headTurn,p.tilt]
  }
  for(const hero of heroes){
    const from=pause+calm[hero].start+calm[hero].ease+10
    let low=0
    for(let t=from;t<from+3600;t++)if(cheerPose(hero,t).near[1]<-.1)low++
    assert.ok(low/3600>.6,`${hero} rests only ${(low/36).toFixed()}% of the time`)
    // Compare ten seconds of rest with every later stretch, up to a minute on.
    for(let lag=90;lag<3000;lag+=6){
      let apart=0
      for(let i=0;i<600;i+=6){
        const a=channels(hero,from+i),b=channels(hero,from+i+lag)
        apart=Math.max(apart,...a.map((v,j)=>Math.abs(v-b[j]!)))
      }
      assert.ok(apart>.08,`${hero} repeats after ${lag} ticks`)
    }
    assert.notDeepEqual(channels(hero,from+400,1),channels(hero,from+400,2))
    assert.deepEqual(channels(hero,pause+60,1),channels(hero,pause+60,2))
  }
})

for(const hero of heroes){
  test(hero+' lies fully on the boards and never sinks through them',async()=>{
    const rig=await stage(hero)
    for(let i=0;i<20;i++)rig.tick()
    rig.fighter.hp=0
    for(let t=1;t<=settled+20;t++){
      rig.tick(false,true)
      if(t%3&&t!==landing.hips&&t!==landing.back)continue
      for(const [part,y] of rig.clearance())assert.ok(y>-5,`${part} is ${(-y).toFixed(1)} under the boards at tick ${t}`)
    }
    const low=rig.clearance()
    for(const part of ['hips','chest','head','handR','handL','footR','footL'])assert.ok(low.get(part)!<8,`${part} floats ${low.get(part)!.toFixed(1)}`)
    for(const part of ['thighR','thighL','shinR','shinL','upper_armR','upper_armL'])assert.ok(low.get(part)!<16,`${part} is propped ${low.get(part)!.toFixed(1)}`)
  })
  test(hero+' celebrates standing on the boards',async()=>{
    const rig=await stage(hero)
    for(let i=0;i<20;i++)rig.tick()
    let raised=0
    for(let t=1;t<=1500;t++){
      const m=rig.tick(true,true)
      if(t%(t<240?4:12))continue
      const low=rig.clearance(),{hop}=cheerPose(hero,m.cheer,m.cheerSeed)
      const boot=Math.min(low.get('footR')!,low.get('footL')!)
      assert.ok(Math.abs(boot-hop)<4,`lowest boot is ${(boot-hop).toFixed(1)} off the boards at ${t}`)
      raised=Math.max(raised,low.get('handR')!)
    }
    assert.ok(raised>low(rig,'head')-20,'a fist goes up')
  })
}
function low(rig:Awaited<ReturnType<typeof stage>>,part:string){return rig.clearance().get(part)!}
