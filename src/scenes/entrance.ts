import source from '../content/entrance-programs.json';
import {getRoom} from '../content/rooms';
import {resourceRoom} from '../core/roomIdentity';
import type {GameState,RoomData} from '../core/types';

const cache=new WeakMap<GameState,{logical:number;room:RoomData}>();
/** Bounded EN14/36 adapter. Source instructions remain auditable in entrance-programs.json. */
export function enteredRoom(s:GameState):RoomData {
  if((s.roomId===14||s.roomId===36)&&(!s.logicalRoomId||s.logicalRoomId===s.roomId))s.logicalRoomId=s.roomId===14?129:199;
  const logical=s.logicalRoomId??s.roomId;
  const instructions=(source as unknown as Record<string,[number,string][]>)[s.roomId];
  if(!instructions){cache.delete(s);return getRoom(s.roomId);}
  const old=cache.get(s);if(old?.logical===logical&&s.flags[`entrance:${s.roomId}:${logical}`])return old.room;
  const owner=s,marker=`entrance:${s.roomId}:${logical}`;
  if(s.flags[marker])s=structuredClone(s); // Reconstruct layout on load without resetting puzzle state.
  const room=structuredClone(getRoom(s.roomId));
  const addresses=new Map(instructions.map(([offset],index)=>[offset,index]));
  let result=0,pc=0;
  const val=(raw:string):number=>{
    const text=raw.trim();let m:RegExpMatchArray|null;
    if(/^\d+$/.test(text))return Number(text);
    if(text==='VAR_ROOM')return logical;
    if(text==='VAR_RESULT')return result;
    if((m=text.match(/^Var\[(\d+)\]$/)))return s.variables[Number(m[1])]??0;
    if((m=text.match(/^getState(04|08)\((\d+)\)$/)))return (s.objectStates[m[2]]??0)&Number(m[1]);
    if((m=text.match(/^getObjectOwner\((\d+)\)$/)))return s.objectOwners[m[1]]??0;
    throw Error('Unsupported entrance expression: '+text);
  };
  const condition=(text:string):boolean=>{
    if(text.startsWith('!'))return !condition(text.slice(1));
    const m=text.match(/^(.+?) (==|!=|>=|>) (.+)$/);
    if(!m)return !!val(text);
    const a=val(m[1]),b=val(m[3]);return m[2]==='=='?a===b:m[2]==='!='?a!==b:m[2]==='>='?a>=b:a>b;
  };
  for(let budget=0;budget<512;budget++){
    const row=instructions[pc];if(!row)throw Error('Invalid entrance address');
    const text=row[1];let m:RegExpMatchArray|null;pc++;
    if(text==='stopObjectCode();'){owner.flags[marker]=true;cache.set(owner,{logical,room});return room;}
    if((m=text.match(/^unless \((.*)\) goto ([\dA-F]+);$/))){if(!condition(m[1]))pc=addresses.get(parseInt(m[2],16))!;}
    else if((m=text.match(/^goto ([\dA-F]+);$/)))pc=addresses.get(parseInt(m[1],16))!;
    else if((m=text.match(/^Var\[(\d+)\] = (\d+);$/)))s.variables[Number(m[1])]=Number(m[2]);
    else if((m=text.match(/^Var\[(\d+)\]\+\+;$/)))s.variables[Number(m[1])]=(s.variables[Number(m[1])]??0)+1;
    else if((m=text.match(/^VAR_RESULT = (.*);$/)))result=val(m[1]);
    else if((m=text.match(/^(set|clear)State(02|08)\((.*)\);$/))){const id=val(m[3]),mask=Number(m[2]),v=s.objectStates[id]??0;s.objectStates[id]=m[1]==='set'?v|mask:v&~mask;}
    else if((m=text.match(/^setObjectName\((\d+),"(.*)"\);$/)))(s.objectNames??={})[m[1]]=m[2];
    else if((m=text.match(/^drawObject\((\d+),(\d+),(\d+)\);$/))){
      const id=Number(m[1]),o=room.objects.find(o=>o.object_id===id);
      if(o){const x=Number(m[2])*8,y=Number(m[3])*8;o.walk_x+=x-o.x;o.walk_y+=y-o.y;o.x=x;o.y=y;}
      s.objectStates[id]=(s.objectStates[id]??0)|8;
    }
    else if((m=text.match(/^setBoxFlags\((\d+),(\d+)\);$/))){const box=room.walkboxes[Number(m[1])];if(box)box.flags=Number(m[2]);}
    // Presentation-only source palette/light commands; authored backgrounds remain unchanged.
    else if(/^(lights|RoomColor|RoomScroll)\(/.test(text)||text.startsWith('/*')){}
    else throw Error('Unsupported entrance instruction: '+text);
  }
  throw Error('Entrance instruction budget exceeded');
}
export function destinationRoom(s:GameState,logical:number):RoomData {
  const preview=structuredClone(s);preview.logicalRoomId=logical;preview.roomId=resourceRoom(logical);
  return enteredRoom(preview);
}
