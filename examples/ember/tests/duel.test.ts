import {test} from 'node:test'
import assert from 'node:assert/strict'
import {advance,damage,initial,moves,styles} from '../src/duel.ts'
import type {Controls,Move,State} from '../src/duel.ts'
import {play} from '../scripts/balance.ts'

const none:Controls={dir:0,jump:false,guard:false,jab:false,kick:false}

/** Put the fighters in reach, keep Sora still and count ticks to contact. */
function attack(aya:boolean,move:'jab'|'kick',guard=false){
  const s=initial(aya)
  s.phase='fight';s.player.x=500;s.cpu.x=640
  let ticks=0
  for(;!s.fx&&ticks<60;ticks++){
    s.plan=guard?'guard':'wait';s.planTicks=99
    advance(s,{...none,[move]:true})
  }
  return {s,ticks}
}
function defend(move:Move,aya=false){
  const s=initial(aya)
  s.phase='fight';s.player.x=500;s.cpu.x=640
  s.plan=move==='jab'?'jab':'kick';s.planTicks=1
  let ticks=0
  for(;!s.fx&&ticks<60;ticks++)advance(s,{...none,guard:true})
  return {s,ticks}
}

test('a raised guard stops punches but a standing kick goes in under it',()=>{
  for(const aya of [false,true]){
    const punch=attack(aya,'jab',true).s,kick=attack(aya,'kick',true).s
    assert.ok(punch.blocked&&punch.cpu.hp===100)
    assert.ok(!kick.blocked&&!kick.cpu.guard&&kick.cpu.stun>0)
    assert.equal(kick.cpu.hp,100-damage('kick',aya?styles.aya:styles.ren))
    // The same rule protects and exposes the player.
    assert.equal(defend('jab',aya).s.player.hp,100)
    assert.equal(defend('kick',aya).s.player.hp,82)
  }
})

test('a guard still stops a jumping kick',()=>{
  const s=initial()
  s.phase='fight';s.player.x=500;s.cpu.x=700
  for(let i=0;i<40&&!s.fx;i++){
    s.plan='guard';s.planTicks=99
    advance(s,{...none,dir:1,jump:i===0,kick:true})
  }
  assert.ok(s.blocked&&s.heavy&&s.cpu.hp===100)
})

test('Aya is quicker on her feet and with every strike, and hits lighter',()=>{
  for(const move of ['jab','kick'] as const){
    const ren=attack(false,move),aya=attack(true,move)
    assert.ok(aya.ticks<ren.ticks,`${move}: ${aya.ticks} against ${ren.ticks} ticks`)
    assert.ok(aya.s.cpu.hp>ren.s.cpu.hp)
  }
  assert.ok(damage('airKick',styles.aya)<damage('airKick',styles.ren))
  const walk=(aya:boolean)=>{
    const s=initial(aya)
    s.phase='fight'
    for(let i=0;i<20;i++)advance(s,{...none,dir:1})
    return s.player.x
  }
  assert.ok(walk(true)>walk(false)+20)
})

test('Sora shows his kick long enough to react to it',()=>{
  const {ticks}=defend('kick')
  assert.ok(ticks>=28&&ticks<=34,`${ticks} ticks from cue to contact`)
  // Take a third of a second to notice it. Then back away at kicking distance,
  // or punch first when close enough.
  for(const aya of [false,true]){
    for(const [gap,answer] of [[185,{dir:-1}],[150,{jab:true}]] as const){
      const s:State=initial(aya)
      s.phase='fight';s.player.x=500;s.cpu.x=500+gap
      s.plan='kick';s.planTicks=1
      for(let i=0;i<36;i++)advance(s,i<20?none:{...none,...answer})
      assert.equal(s.player.hp,100,`${aya?'Aya':'Ren'} at ${gap}`)
      if(gap===150)assert.ok(s.cpu.hp<100)
    }
  }
})

test('a jumping kick takes as long to land as a standing kick',()=>{
  const s=initial()
  s.phase='fight';s.player.x=500;s.cpu.x=640
  let ticks=0
  for(;!s.fx&&ticks<60;ticks++){
    s.plan='wait';s.planTicks=99
    advance(s,{...none,jump:ticks===0,kick:true})
  }
  assert.ok(ticks>=moves.kick.contact-1,`${ticks} ticks`)
})

test('the duel rewards play over spam, and both fighters are viable',()=>{
  const rounds=500
  const rate=(name:string,aya:boolean)=>play(name,aya,rounds).wins
  for(const aya of [false,true]){
    const who=aya?'Aya':'Ren'
    const beginner=rate('beginner',aya),regular=rate('regular',aya),skilled=rate('skilled',aya)
    assert.ok(beginner>.4&&beginner<.7,`${who} beginner ${beginner}`)
    assert.ok(skilled>beginner+.1&&skilled>=regular-.02&&skilled<.92,`${who} skilled ${skilled}`)
    for(const spam of ['mash punch','mash kick','mash jump kick'])
      assert.ok(rate(spam,aya)<beginner+.06,`${who} ${spam} ${rate(spam,aya)}`)
    assert.equal(rate('hold guard',aya),0)
  }
  for(const level of ['beginner','regular','skilled'])
    assert.ok(Math.abs(rate(level,true)-rate(level,false))<.12,level)
})
