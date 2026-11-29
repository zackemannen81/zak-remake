import {expect,it} from 'vitest';
import {GameEngine} from '../core/engine';
import {createInitialState} from '../core/state';
import {getRoom,hitTestRoomObject} from '../content/rooms';
import {serializeSave,deserializeSave} from '../save/persistence';
import {destinationRoom} from './entrance';
import {runObjectProgram} from '../core/objectInterpreter';
function corridor(logical:number){const s=createInitialState(getRoom(36),{skipIntro:true});s.logicalRoomId=logical;s.objectStates[302]=8;const e=new GameEngine(s);e.advance(1);return e;}
it('initializes all ten corridor variants and resolves every active exit to an actual arrival',()=>{
 for(let logical=196;logical<=205;logical++){
  const e=corridor(logical);
  expect(e.targetableObjects().length).toBeGreaterThan(0);
  for(const o of e.targetableObjects().filter(o=>o.object_id>=563&&o.object_id<=568)){
   const variable=44+(o.object_id-563)*2;
   const room=destinationRoom(e.state,e.state.variables[variable+1]);
   expect(room.objects.some(d=>d.object_id===e.state.variables[variable]),`${logical}:${o.object_id}`).toBe(true);
  }
 }
});
it('repairs an old corridor save and follows the visible relocated doorway into another variant',()=>{
 const e=corridor(199);const door=e.room.objects.find(o=>o.object_id===568)!;
 expect(door.x).toBe(64);expect(e.state.variables[49]).toBe(193);
 expect(hitTestRoomObject(e.room,e.state.objectOwners,e.state.objectStates,{x:door.x+2,y:door.y+10},'walk')?.object_id).toBe(568);
 e.state.actor.x=door.walk_x;e.state.actor.y=door.walk_y;e.setVerb('walk');e.handleClick({x:door.walk_x,y:door.walk_y},door);e.advance(400);
 expect(e.state.logicalRoomId).toBe(200);expect(e.state.scriptDiagnostic).toBeUndefined();
 const saved=deserializeSave(serializeSave(e.state));const before=[...saved.variables];const loaded=new GameEngine(saved);loaded.advance(1);expect(saved.variables).toEqual(before);expect(loaded.room.objects.find(o=>o.object_id===565)?.x).toBe(328);
});
it('keeps the Seattle crystal cave separate from Mars and restores its return tunnel',()=>{
 const s=createInitialState(getRoom(14),{skipIntro:true});s.logicalRoomId=129;const e=new GameEngine(s);e.advance(1);
 expect(e.state.variables[46]).toBe(281);expect(e.state.variables[47]).toBe(13);
 expect(e.targetableObjects().some(o=>o.object_id===302)).toBe(false);
 expect(runObjectProgram(e.state,297,'walk',null)).toBe('handled');e.advance(2);expect(e.state.roomId).toBe(13);
});
