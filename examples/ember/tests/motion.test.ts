import {test} from 'node:test'
import assert from 'node:assert/strict'
import {action,animate,jumpPose,motion,segments,footwork} from '../src/motion.ts'
import {fallPose,settled} from '../src/finish.ts'
import type {Fighter} from '../src/duel.ts'

function fighter():Fighter{
  return {x:423,hp:100,age:0,walk:0,jump:0,height:0,drift:0,guard:false,stun:0,move:'kick'}
}

test('interrupted preparation never reaches full extension',()=>{
  const f=fighter(),m=motion(f.x)
  for(;f.age<=9;f.age++)animate(m,f,1,f.age,false)
  assert.ok(action(m).chamber>.5)
  f.move='';f.stun=13
  for(let i=0;i<10;i++){
    animate(m,f,1,10+i,false)
    assert.equal(action(m).k,0)
  }
  assert.equal(action(m).chamber,0)
})

test('lethal hit lands at contact, winner recovers and loser settles',()=>{
  const f=fighter(),m=motion(f.x)
  for(;f.age<=15;f.age++)animate(m,f,1,f.age,false)
  assert.equal(action(m).k,1)
  f.age=15
  for(let i=0;i<10;i++)animate(m,f,1,16+i,true)
  assert.equal(action(m).k,0)
  f.hp=0;f.move=''
  for(let i=0;i<15;i++)animate(m,f,1,26+i,true)
  assert.ok(fallPose(m.fall).drop>0&&fallPose(m.fall).drop<1)
  for(let i=0;i<100;i++)animate(m,f,1,41+i,true)
  assert.equal(m.fall,settled)
})

test('scarf links keep their lengths during sudden reversals',()=>{
  const f=fighter(),m=motion(f.x)
  for(let i=0;i<250;i++){
    f.x+=i%60<30?5:-5
    animate(m,f,-1,i,false)
    for(const [index,nodes] of m.cloth.entries()){
      for(let j=1;j<=segments;j++){
        const a=nodes[j-1]!,b=nodes[j]!
        assert.ok(Math.abs(Math.hypot(a.x-b.x,a.y-b.y)-(index?6.35:7.7))<1e-6)
      }
    }
  }
})

test('rear boot stays planted while the lead foot advances and reverses',()=>{
  const f:Fighter={...fighter(),move:'',walk:1},m=motion(f.x)
  for(const dx of [4,4,4,4,-4,-4,-4,-4]){
    const before=f.x+footwork(m,false).slide
    f.x+=dx
    animate(m,f,1,1,false)
    const foot=footwork(m,false)
    assert.equal(foot.lift,0)
    assert.ok(Math.abs(f.x+foot.slide-before)<1e-6)
  }
  for(let i=0;i<80;i++){
    f.x+=3
    animate(m,f,1,i,false)
    assert.equal(footwork(m,true).lift*footwork(m,false).lift,0)
  }
})

test('hit starts at the head and settles after the chest follows',()=>{
  const f:Fighter={...fighter(),move:'',stun:21},m=motion(f.x)
  animate(m,f,1,0,false)
  assert.ok(m.impact>m.recoil)
  const first=m.recoil
  f.stun--
  animate(m,f,1,1,false)
  assert.ok(m.recoil>first)
  for(let i=0;i<50;i++)animate(m,f,1,i,false)
  assert.ok(m.recoil<.001)
})

test('shuffle leads with the destination foot and stays low in both directions',()=>{
  for(const facing of [1,-1]){
    for(const direction of [1,-1]){
      const f:Fighter={...fighter(),move:'',walk:1},m=motion(f.x)
      for(let tick=1;tick<=40;tick++){
        f.x+=4.6*direction*facing
        animate(m,f,facing,tick,false)
        const lead=footwork(m,direction===1),trail=footwork(m,direction!==1)
        if(tick===2){
          assert.ok(lead.slide*direction>0&&lead.lift>0)
          assert.equal(trail.lift,0)
        }
        for(const boot of [lead,trail]){
          assert.ok(boot.lift>=0&&boot.lift<=5)
          assert.ok(Math.abs(boot.roll)<.04)
        }
        assert.ok(Math.abs(m.weightShift)<.7)
      }
      f.walk=0
      for(let i=0;i<8;i++)animate(m,f,facing,i,false)
      for(const front of [true,false]){
        const boot=footwork(m,front)
        assert.equal(Math.abs(boot.slide)+boot.lift,0)
      }
    }
  }
})

test('short pause does not snap the planted rear foot on restart',()=>{
  const f:Fighter={...fighter(),move:'',walk:1},m=motion(f.x)
  for(let tick=0;tick<4;tick++){
    f.x+=4
    animate(m,f,1,tick,false)
  }
  f.walk=0
  for(let tick=4;tick<9;tick++)animate(m,f,1,tick,false)
  const planted=f.x+footwork(m,false).slide
  f.walk=1;f.x+=4
  animate(m,f,1,9,false)
  assert.ok(Math.abs(f.x+footwork(m,false).slide-planted)<1e-6)
})

test('jump kick loads before extending, follows through and returns to guard',()=>{
  const m=motion(0)
  m.move='airKick'
  m.weight=1
  const pose=(age:number)=>{
    m.age=age
    return action(m).air
  }
  const load=pose(2),hit=pose(5),follow=pose(8),finish=pose(16)
  assert.ok(load.shift<0 && load.lean>0 && load.extension===0)
  assert.ok(hit.shift>0 && hit.lean<0 && hit.extension===1)
  assert.ok(follow.sweep>hit.sweep && follow.drive<hit.drive && follow.extension===1)
  assert.ok(Object.values(finish).every(value=>value===0))
})

// The flight from src/duel.ts: forty ticks of arc, then seven on the ground.
function leap(m:ReturnType<typeof motion>,start:number,dx=0){
  const f:Fighter={...fighter(),move:'',x:m.x}
  return Array.from({length:80},(_,i)=>{
    f.jump=i<46?i+1:0
    const t=Math.min(1,f.jump/40)
    f.height=132*4*t*(1-t)
    if(f.height)f.x+=dx
    animate(m,f,1,start+i,false)
    return {pose:jumpPose(f),sink:m.sink,drift:m.drift,vary:[...m.vary]}
  })
}

test('a jump pushes off, tucks one knee after the other and reaches for the ground',()=>{
  const poses=leap(motion(423),100).map(x=>x.pose)
  const peak=(key:'load'|'launch'|'front'|'rear'|'float'|'lead')=>{
    const values=poses.map(p=>p[key])
    return values.indexOf(Math.max(...values))
  }
  const order=[peak('load'),peak('launch'),peak('front'),peak('rear'),peak('float'),peak('lead')]
  assert.deepEqual(order,[...order].sort((a,b)=>a-b))
  // Rise and fall pass the same heights in different shapes.
  assert.ok(Math.abs(poses[9]!.front-poses[29]!.front)+Math.abs(poses[9]!.rear-poses[29]!.rear)>.3)
  assert.ok(poses[1]!.plantFront===1&&poses[4]!.plantRear===1)
  // Everything has returned to guard when the rules let the next jump start.
  const last=poses[45]!
  assert.ok(Object.values(last).every(value=>Math.abs(value)<.45),JSON.stringify(last))
  assert.ok(Object.values(poses[46]!).every(value=>value===0))
})

test('landing sinks smoothly, outlasts the landing lock and settles',()=>{
  const sink=leap(motion(423),100).map(x=>x.sink)
  assert.ok(sink.slice(0,39).every(x=>x===0))
  const deepest=Math.max(...sink)
  assert.ok(deepest>20&&deepest<45,`sinks ${deepest}`)
  assert.ok(sink[46]!>5)
  assert.ok(Math.abs(sink.at(-1)!)<.5)
})

test('leaps lean with their direction and never repeat exactly',()=>{
  const forward=leap(motion(423),100,4.6),back=leap(motion(423),100,-4.6)
  assert.ok(forward[20]!.drift>4&&back[20]!.drift<-4)
  const m=motion(423)
  const first=leap(m,100)[20]!.vary,second=leap(m,190)[20]!.vary
  assert.notDeepEqual(first,second)
  for(const v of [...first,...second])assert.ok(Math.abs(v)<=1)
  assert.deepEqual(leap(motion(423),100)[20]!.vary,first)
})
