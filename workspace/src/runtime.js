// One owner for animation scheduling. Pause/resume never creates a second chain.
export function createRenderLoop(render,{request=requestAnimationFrame,cancel=cancelAnimationFrame,now=()=>performance.now()}={}) {
  let handle=null,previous=0,disposed=false,running=false;
  function frame(time){handle=null;if(disposed||!running)return;const dt=Math.min(Math.max(0,(time-previous)/1000),.05);previous=time;render(time,dt);if(!disposed&&running&&handle===null)handle=request(frame);}
  return {start(){if(disposed||running)return;running=true;previous=now();handle=request(frame);},stop(){running=false;if(handle!==null)cancel(handle);handle=null;},dispose(){disposed=true;this.stop();},get scheduled(){return handle!==null;}};
}
export function createAudioController({makeAudio=url=>new Audio(url),makeContext=()=>new (window.AudioContext||window.webkitAudioContext)()}={}) {
  let context=null,ambience=null,shots=[],unlocked=false,enabled=true,index=0,volume=1,revision=0;
  function applyVolume(){if(ambience)ambience.volume=.13*volume;for(const a of shots)a.volume=.24*volume;}
  async function activate(sound=true){enabled=sound;const current=revision;if(!sound){ambience?.pause();return false;}try{if(!context)context=makeContext();await context.resume();if(!enabled||current!==revision)return false;if(!ambience){ambience=makeAudio('./audio/ambience.mp3');ambience.loop=true;shots=Array.from({length:5},()=>makeAudio('./audio/shot.mp3'));applyVolume();}unlocked=true;if(ambience.paused!==false)await ambience.play();if(!enabled||current!==revision){ambience.pause();return false;}return true;}catch{return false;}}
  const patterns={hit:[720,520,.06,'triangle'],kill:[330,660,.18,'triangle'],loot:[440,660,.16,'sine'],heal:[392,784,.28,'sine'],reward:[523,1046,.4,'triangle'],reload:[180,120,.09,'square'],ready:[300,420,.07,'triangle'],dodge:[240,110,.15,'sine']};
  let activeVoices=0;
  function cue(type='action'){if(!unlocked||!enabled||context?.state!=='running'||volume<=0||activeVoices>=16)return;const pattern=patterns[type];const o=context.createOscillator(),g=context.createGain();const duration=pattern?pattern[2]:.12;o.type=pattern?pattern[3]:type==='scream'?'sawtooth':type==='armored'?'square':'sine';o.frequency.value=pattern?pattern[0]:({damage:120,scream:890,bolt:280,melee:175,ambusher:75,armored:145,walker:200})[type]||660;if(type==='scream')o.frequency.exponentialRampToValueAtTime(210,context.currentTime+.12);else if(pattern)o.frequency.exponentialRampToValueAtTime(pattern[1],context.currentTime+duration);g.gain.setValueAtTime(.035*volume,context.currentTime);g.gain.exponentialRampToValueAtTime(.001,context.currentTime+duration);o.connect(g);g.connect(context.destination);activeVoices++;o.onended=()=>{o.disconnect();g.disconnect();activeVoices--;};o.start();o.stop(context.currentTime+duration);}
  function setVolume(value){volume=Number.isFinite(value)?Math.max(0,Math.min(1,value)):1;applyVolume();}
  return {activate,cue,setVolume,shot(){if(!unlocked||!enabled)return;const a=shots[index++%shots.length];a.currentTime=0;a.play().catch(()=>{});},suspend(){revision++;ambience?.pause();for(const a of shots)a.pause();context?.suspend().catch(()=>{});},dispose(){revision++;ambience?.pause();for(const a of shots){a.pause();a.removeAttribute('src');a.load();}if(ambience){ambience.removeAttribute('src');ambience.load();}context?.close().catch(()=>{});unlocked=false;}};
}
// Keep local persistence synchronous (pagehide-safe); serialize/coalesce cloud writes.
export function createSaveQueue({writeLocal,writeCloud,status}) {
  let pending=null,busy=false,generation=0;
  async function flush(){if(busy||!pending||!writeCloud)return;busy=true;while(pending){const next=pending;pending=null;let ok=false;try{ok=await writeCloud(next.data);}catch{}if(next.generation===generation)status(ok?'Saved to cloud':'Saved locally · cloud unavailable');}busy=false;}
  return {save(data){const id=++generation;status('Saving…');try{writeLocal(data);}catch{status('Save failed · local storage unavailable');return false;}status('Saved locally');if(writeCloud){pending={data,generation:id};void flush();}return true;}};
}
