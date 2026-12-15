import type {GameHooks} from '../../../src/engine/testHooks.ts'
import type {Action,State} from '../../../src/main.ts'
async (game:GameHooks<State,Action>)=>{
  game.input({type:'down',code:'KeyD'})
  game.input({type:'down',code:'KeyJ'})
  for(let i=0;i<100 && game.getState().player.hp && game.getState().cpu.hp;i++)game.step(15)
  return game.getState().phase
}
