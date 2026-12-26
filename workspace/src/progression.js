export const PRODUCTS = Object.freeze([
  {id:'com.level29ent.aftertheflood.supporter', name:'Level 29 Supporter Pack', description:'Gold Signal cosmetic theme and a permanent supporter badge.', theme:'gold'},
  {id:'com.level29ent.aftertheflood.neon', name:'Crescent Neon', description:'Violet interface accents and violet weapon tracers. Cosmetic only.', theme:'neon'},
]);

export const THEMES = [
  {id:'classic',name:'Weathered Amber',color:'#dfb571',trace:0xe2b76e,test:()=>true,requirement:'Available to every survivor'},
  {id:'bayou',name:'Bayou Lantern',color:'#8fd6b0',trace:0x8ff0bf,test:s=>s.kills>=5,requirement:'Defeat 5 infected'},
  {id:'copper',name:'Houston Copper',color:'#f0a080',trace:0xffa477,test:s=>s.looted>=10,requirement:'Search 10 relief caches'},
  {id:'signal',name:'Restored Signal',color:'#8ec9ee',trace:0x8ed8ff,test:s=>s.missions.length>=2,requirement:'Restore 2 district radios'},
  {id:'dawn',name:'New Dawn',color:'#f5e6b5',trace:0xfff2c2,test:s=>s.missions.length>=4,requirement:'Restore all 4 district radios'},
  {id:'gold',name:'Gold Signal',color:'#ffd447',trace:0xffd447,product:PRODUCTS[0].id,requirement:'Optional supporter purchase'},
  {id:'neon',name:'Crescent Neon',color:'#d5a0ff',trace:0xd5a0ff,product:PRODUCTS[1].id,requirement:'Optional cosmetic purchase'},
];

export const MILESTONES = [
  {id:'watch-1',title:'Neighborhood watch',description:'Defeat 5 infected.',goal:5,value:s=>s.kills,credits:40,xp:60},
  {id:'relief-1',title:'Open the relief line',description:'Search 6 relief caches.',goal:6,value:s=>s.looted,credits:50,xp:80},
  {id:'courier-1',title:'Keep supplies moving',description:'Complete 3 relief courier jobs.',goal:3,value:s=>s.jobs,credits:80,xp:100},
  {id:'chain-1',title:'Hold your ground',description:'Reach a chain of 3 infected defeated.',goal:3,value:s=>s.progression?.bestChain||0,credits:70,xp:100},
  {id:'radio-1',title:'Two voices in the dark',description:'Restore 2 district radios.',goal:2,value:s=>s.missions.length,credits:100,xp:150},
  {id:'extract-1',title:'Bring it home',description:'Secure 3 successful extractions.',goal:3,value:s=>s.progression?.extractions||0,credits:90,xp:120},
  {id:'watch-2',title:'The South stands',description:'Defeat 50 infected.',goal:50,value:s=>s.kills,credits:150,xp:250},
  {id:'radio-2',title:'A connected coast',description:'Restore all 4 district radios.',goal:4,value:s=>s.missions.length,credits:200,xp:300},
];

const count=v=>Number.isFinite(v)?Math.max(0,Math.min(1e8,Math.floor(v))):0;
export function restoreProgression(saved){
  const s=saved&&typeof saved==='object'&&!Array.isArray(saved)?saved:{};
  return {
    claimed:[...new Set(Array.isArray(s.claimed)?s.claimed.filter(id=>MILESTONES.some(m=>m.id===id)):[])],
    bestChain:count(s.bestChain),
    extractions:count(s.extractions),
    theme:THEMES.some(t=>t.id===s.theme)?s.theme:'classic',
  };
}
export function claimMilestone(state,id){
  const m=MILESTONES.find(m=>m.id===id);
  if(!m)return false;
  state.progression=restoreProgression(state.progression);
  if(state.progression.claimed.includes(id)||m.value(state)<m.goal)return false;
  state.progression.claimed.push(id);
  state.credits+=m.credits;state.xp+=m.xp;
  return true;
}
export function themeAvailable(theme,state,owned=[]){
  if(!theme)return false;
  return theme.product?owned.includes(theme.product):!!theme.test(state);
}
export function activeTheme(state,owned=[]){
  const t=THEMES.find(t=>t.id===state.progression?.theme);
  return themeAvailable(t,state,owned)?t:THEMES[0];
}
export function createChain(window=8){
  let chain=0,last=-Infinity;
  return {
    add(now){chain=now-last<=window?chain+1:1;last=now;return {chain,xp:chain>=2?Math.min(20,(chain-1)*5):0,scrap:chain%3===0?2:0};},
    get(now){if(now-last>window)chain=0;return {chain,remaining:chain?Math.max(0,window-(now-last)):0};},
    reset(){chain=0;last=-Infinity;},
  };
}
export function displayedStreak(state,now=Date.now()){
  const today=new Date(now).toISOString().slice(0,10);
  const yesterday=new Date(now-86400000).toISOString().slice(0,10);
  return state.lastReward===today||state.lastReward===yesterday?state.streak:0;
}
export function streakDay(streak){return streak>0?((streak-1)%7)+1:0;}

export const PREFS_KEY='after-the-flood:preferences:v1';
export function loadPreferences(storage,mobile=false,reduced=false){
  let p={};
  try{const v=JSON.parse(storage.getItem(PREFS_KEY)||'{}');if(v&&typeof v==='object'&&!Array.isArray(v))p=v;}catch{}
  const num=(v,min,max,f)=>Number.isFinite(v)?Math.max(min,Math.min(max,v)):f;
  const bool=(v,f)=>typeof v==='boolean'?v:f;
  return {
    quality:p.quality==='low'||p.quality==='high'?p.quality:mobile?'low':'high',
    sensitivity:num(p.sensitivity,.3,2,1),
    invert:bool(p.invert,false),
    volume:num(p.volume,0,1,1),
    haptics:bool(p.haptics,true),
    reducedMotion:bool(p.reducedMotion,reduced),
    leftHanded:bool(p.leftHanded,false),
  };
}
export function savePreferences(storage,p){
  try{storage.setItem(PREFS_KEY,JSON.stringify({quality:p.quality,sensitivity:p.sensitivity,invert:p.invert,volume:p.volume,haptics:p.haptics,reducedMotion:p.reducedMotion,leftHanded:p.leftHanded}));return true;}catch{return false;}
}
