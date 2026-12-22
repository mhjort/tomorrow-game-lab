import type {GameHooks} from '../../../src/engine/testHooks.ts'
import type {Action} from '../../../src/main.ts'
import type {State} from '../../../src/duel.ts'
// Block punches, back away from kicks and kick under a raised guard.
async (game:GameHooks<State,Action>)=>{
  let held=''
  const press=(code:string)=>{
    if(code===held)return
    if(held)game.input({type:'up',code:held})
    game.input({type:'down',code});held=code
  }
  for(let i=0;i<7200;i++){
    const {player,cpu,phase}=game.getState(),gap=cpu.x-player.x
    if(phase!=='ready'&&phase!=='fight')break
    press(cpu.move==='kick'?'KeyA':cpu.move==='jab'&&cpu.age<9?'KeyL':
      cpu.guard&&gap<215?'KeyK':gap<158?'KeyJ':'KeyD')
    game.step(1)
  }
  if(held)game.input({type:'up',code:held})
  return game.getState().phase
}
