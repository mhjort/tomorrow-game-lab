// Play many rounds without a browser and print how each kind of player fares.
// node scripts/balance.ts [rounds]
import {advance,initial} from '../src/duel.ts'
import type {Controls,State} from '../src/duel.ts'

const none:Controls={dir:0,jump:false,guard:false,jab:false,kick:false}
type Rng=()=>number
function createRng(seed:number):Rng{
  let a=seed>>>0
  return ()=>{
    a=(a+0x6d2b79f5)>>>0
    let t=Math.imul(a^(a>>>15),a|1)
    t^=t+Math.imul(t^(t>>>7),t|61)
    return ((t^(t>>>14))>>>0)/4294967296
  }
}
/** What a person sees: the duel as it was a reaction time ago. */
type View=Pick<State,'player'|'cpu'>
type Player=(rng:Rng)=>(seen:View,tick:number)=>Controls

const hold=(controls:Partial<Controls>):Player=>()=>()=>({...none,...controls})

// Chooses something sensible for the distance every so often. `read` is the
// chance of noticing and answering what Sora is doing.
function person(read:number):Player{
  return rng=>{
    let current=none,until=0,answered=''
    return ({player,cpu},tick)=>{
      const gap=cpu.x-player.x
      if(cpu.move!==answered){
        answered=cpu.move
        if(cpu.move==='kick'&&rng()<read){
          // Jab first when close enough, otherwise back out or jump it.
          current=gap<150?{...none,jab:true}:rng()<.65?{...none,dir:-1}:{...none,jump:true}
          until=tick+(current.jab?10:22)
          return current
        }
      }
      if(cpu.guard&&gap<205&&rng()<read*.2){current={...none,kick:true};until=tick+12;return current}
      if(tick<until)return {...current,jump:false}
      const r=rng()
      until=tick+10+Math.floor(rng()*18)
      if(gap>215)current=r<.72?{...none,dir:1}:r<.8?{...none,dir:1,jump:true}:r<.9?{...none,guard:true}:none
      else if(gap>158)current=r<.36?{...none,dir:1}:r<.6?{...none,kick:true}:r<.76?{...none,guard:true}:r<.9?{...none,dir:-1}:none
      else current=r<.42?{...none,jab:true}:r<.58?{...none,kick:true}:r<.82?{...none,guard:true}:r<.94?{...none,dir:-1}:none
      return current
    }
  }
}
export const players:Record<string,Player>={
  'mash punch':hold({dir:1,jab:true}),
  'mash kick':hold({dir:1,kick:true}),
  'mash jump kick':()=>(_,tick)=>({...none,dir:1,jump:tick%50===0,kick:tick%50>9&&tick%50<45}),
  'hold guard':hold({guard:true}),
  'block and answer':()=>({player,cpu})=>{
    // Block punches, back away from kicks, and go under a raised guard.
    if(cpu.move==='kick')return {...none,dir:-1}
    if(cpu.move==='jab'&&cpu.age<9)return {...none,guard:true}
    const gap=cpu.x-player.x
    return cpu.guard&&gap<215?{...none,kick:true}:gap<158?{...none,jab:true}:{...none,dir:1}
  },
  beginner:person(.15),
  regular:person(.5),
  skilled:person(.9)
}
// Counted from the start of a move. Sora's knee is only up after about seven ticks.
const reaction:Record<string,number>={beginner:26,regular:22,skilled:18,'block and answer':18}

export interface Result{wins:number,seconds:number,left:number}
export function play(name:string,aya:boolean,rounds:number,start=initial,tick=advance):Result{
  let wins=0,ticks=0,left=0
  for(let seed=1;seed<=rounds;seed++){
    const rng=createRng(seed*7919),s=start(aya),decide=players[name]!(rng),delay=reaction[name]??0
    const past:View[]=[]
    // People never start on the same tick.
    const wait=Math.floor(rng()*40)
    s.phase='fight'
    let t=0
    for(;t<60*120&&s.phase==='fight';t++){
      past.push({player:{...s.player},cpu:{...s.cpu}})
      if(past.length>delay+1)past.shift()
      // Nobody needs to react to their own fighter.
      const seen={player:s.player,cpu:past[0]!.cpu}
      tick(s,t<wait?none:decide(seen,t))
    }
    if(s.phase==='Victory'){wins++;left+=s.player.hp}
    ticks+=t
  }
  return {wins:wins/rounds,seconds:ticks/rounds/60,left:wins?left/wins:0}
}

if(import.meta.main){
  const rounds=Number(process.argv[2]??400)
  console.log(`${'player'.padEnd(20)}${'Ren wins'.padEnd(22)}Aya wins   (${rounds} rounds each: win rate, length, health left)`)
  for(const name of Object.keys(players)){
    const cells=[false,true].map(aya=>{
      const r=play(name,aya,rounds)
      return `${(100*r.wins).toFixed(0).padStart(3)}%  ${r.seconds.toFixed(0).padStart(3)}s  ${r.left.toFixed(0).padStart(3)}hp`
    })
    console.log(name.padEnd(20)+cells.join('     '))
  }
}
