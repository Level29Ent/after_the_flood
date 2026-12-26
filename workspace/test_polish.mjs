import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { restoreGame } from './src/save-state.js';
import { restoreProgression, claimMilestone, createChain, activeTheme, PRODUCTS, displayedStreak, streakDay, loadPreferences, savePreferences } from './src/progression.js';
import { createBilling, findBillingBridge } from './src/billing.js';

const defaults=()=>({version:1,hp:100,hunger:100,kills:0,looted:0,jobs:0,missions:[],credits:100,xp:0,scrap:0,medkits:0,reserve:0,upgrade:0,progression:restoreProgression()});
let state=restoreGame({version:1,kills:5},defaults);
state.progression=restoreProgression(state.progression);
assert.equal(state.kills,5);
assert.deepEqual(state.progression.claimed,[]);
assert.equal(claimMilestone(state,'watch-1'),true);
assert.equal(claimMilestone(state,'watch-1'),false,'milestone reward is granted once');
assert.equal(claimMilestone(state,'watch-2'),false);
assert.equal(state.credits,140);
assert.deepEqual(restoreProgression({claimed:['watch-1','watch-1','bad'],bestChain:-2,theme:'bad'}),{claimed:['watch-1'],bestChain:0,extractions:0,theme:'classic'});

const chain=createChain(8);
assert.deepEqual(chain.add(1),{chain:1,xp:0,scrap:0});
assert.equal(chain.add(2).xp,5);
assert.equal(chain.add(3).scrap,2);
assert.equal(chain.get(12).chain,0);
assert.equal(chain.add(12).chain,1);
chain.reset();assert.equal(chain.get(12).chain,0);

const now=Date.parse('2026-12-26T12:00:00Z');
assert.equal(displayedStreak({lastReward:'2026-12-25',streak:8},now),8);
assert.equal(displayedStreak({lastReward:'2026-12-23',streak:8},now),0);
assert.deepEqual([0,1,7,8,14].map(streakDay),[0,1,7,1,7]);

const data=new Map();
const storage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)};
assert.equal(loadPreferences(storage,true).quality,'low');
assert.equal(loadPreferences(storage,false).quality,'high');
const prefs=loadPreferences(storage,true);
prefs.volume=.4;prefs.invert=true;prefs.leftHanded=true;
assert(savePreferences(storage,prefs));
assert.deepEqual(loadPreferences(storage,false),prefs);
storage.setItem('after-the-flood:preferences:v1','broken');
assert.equal(loadPreferences(storage).sensitivity,1);

// Execute the actual crafting and daily-claim handlers.
const source=fs.readFileSync(new URL('./src/main.js',import.meta.url),'utf8');
const craftStart=source.indexOf('function craft(type){');
const craftEnd=source.indexOf('function showReward(){');
let saved=true,messages=[];
const sandbox={state:defaults(),dead:false,polish:null,audio:{cue(){}},save:()=>saved,showWorkshop(){},toast:m=>messages.push(m)};
vm.createContext(sandbox);
vm.runInContext(source.slice(craftStart,craftEnd),sandbox);
sandbox.craft('ration');
assert.equal(sandbox.state.credits,100,'full health and hunger do not consume a ration');
sandbox.craft('unknown');
assert.equal(sandbox.state.credits,100,'unknown crafting action does nothing');
sandbox.state.hp=40;sandbox.craft('ration');
assert.equal(sandbox.state.credits,85);assert.equal(sandbox.state.hp,50);
sandbox.state.scrap=8;saved=false;sandbox.craft('medkit');
assert.equal(sandbox.state.medkits,1);
assert.match(messages.at(-1),/saving failed/);

const dailyStart=source.indexOf('challenge:()=>{');
const dailyEnd=source.indexOf('}};actions[action]?.();',dailyStart);
assert(dailyStart>=0&&dailyEnd>dailyStart);
Object.assign(sandbox,{
 resetDaily(){sandbox.state.challengeDate='today';sandbox.state.dailyKills=0;sandbox.state.dailyLoot=0;sandbox.state.dailyClaimed=false;},
 showJournal(){}
});
sandbox.state.dailyKills=8;sandbox.state.dailyLoot=3;
const before=sandbox.state.credits;
vm.runInContext('({'+source.slice(dailyStart,dailyEnd+1)+'}).challenge()',sandbox);
assert.equal(sandbox.state.credits,before,'expired daily challenge cannot be claimed');

// Billing: web disabled, verified native purchases only, cancellation, pending,
// duplicate prevention, restoration, and refund revocation.
assert.equal(findBillingBridge({Capacitor:{isNativePlatform:()=>false}}),null);
const web=createBilling({getBridge:()=>null});
assert.equal((await web.purchase(PRODUCTS[0].id)).status,'unavailable');
let transactions=[],mode='cancelled',purchases=0;
const id=PRODUCTS[0].id;
const bridge={
 async getProducts(){return {products:[{id,displayPrice:'€1.99'}]};},
 async getEntitlements(){return {verified:true,transactions};},
 async restore(){return {verified:true,transactions};},
 async purchase(){
   purchases++;
   if(mode==='purchased')transactions=[{productId:id,transactionId:'tx-1',status:'purchased',verified:true}];
   if(mode==='unverified'){transactions=[{productId:id,transactionId:'tx-2',status:'purchased',verified:false}];return {status:'purchased'};}
   return {status:mode};
 }
};
const billing=createBilling({getBridge:()=>({bridge,platform:'ios'})});
await billing.refresh();
assert.equal(billing.snapshot().prices[id],'€1.99');
assert.equal((await billing.purchase('unknown')).status,'invalid');
assert.equal((await billing.purchase(id)).status,'cancelled');
mode='pending';assert.equal((await billing.purchase(id)).status,'pending');
assert.deepEqual(billing.snapshot().owned,[]);
mode='unverified';assert.equal((await billing.purchase(id)).status,'error');
assert.deepEqual(billing.snapshot().owned,[]);
mode='purchased';assert.equal((await billing.purchase(id)).status,'purchased');
assert.equal((await billing.purchase(id)).status,'owned');
assert.equal(purchases,4);
state.progression.theme='gold';
assert.equal(activeTheme(state,billing.snapshot().owned).id,'gold');
assert.equal(activeTheme(state,[]).id,'classic','saved selection alone cannot grant paid cosmetics');
await billing.restore();assert.deepEqual(billing.snapshot().owned,[id]);
transactions=[];await billing.sync();assert.deepEqual(billing.snapshot().owned,[]);

const html=fs.readFileSync(new URL('./index.html',import.meta.url),'utf8');
const privacy=fs.readFileSync(new URL('./public/privacy.html',import.meta.url),'utf8');
assert.match(html,/viewport-fit=cover/);
assert.match(html,/manifest.webmanifest/);
assert.match(html,/brand\/level29-logo.png/);
for(const text of ['Level 29 Entertainment','Houston, TX','admin@level29ent.com','level29ent.com'])assert(privacy.includes(text));
for(const key of ['KeyF','Space','KeyE','KeyR'])assert(html.includes('data-key="'+key+'"'));
const manifest=JSON.parse(fs.readFileSync(new URL('./public/manifest.webmanifest',import.meta.url),'utf8'));
assert.equal(manifest.start_url,'./');
const cap=JSON.parse(fs.readFileSync(new URL('./capacitor.config.json',import.meta.url),'utf8'));
assert.equal(cap.appId,'com.level29ent.aftertheflood');
assert.equal(cap.server.url,undefined);

if(process.argv.includes('--build')){
 const dist=new URL('./dist/',import.meta.url);
 assert(fs.existsSync(new URL('sw.js',dist)));
 const sw=fs.readFileSync(new URL('sw.js',dist),'utf8');
 const assets=JSON.parse(sw.match(/const ASSETS=(.*);/)[1]);
 for(const asset of assets)assert(fs.existsSync(new URL(asset,dist)),asset);
 for(const required of ['index.html','privacy.html','models/survivor.fbx','brand/level29-logo.png'])assert(assets.includes(required));
}
console.log('PASS: progression migration, milestones, kill chains, daily rollover, crafting, preferences, verified cosmetic billing, privacy, mobile and offline configuration.');
