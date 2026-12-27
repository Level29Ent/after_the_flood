import * as T from 'three';
import { PRODUCTS, THEMES, MILESTONES, claimMilestone, themeAvailable, activeTheme, createChain, loadPreferences, savePreferences } from './progression.js';
import { createBilling } from './billing.js';

const escape=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const CROSS_PROMO=[
 {name:'Jester Rush',description:'Race, sabotage, and survive the Jester arena.',url:'https://jesterrush.app/'},
 {name:'La Familia',description:'A crime-family story from Level 29 Entertainment.',url:'https://la-familia-38e.pages.dev/'},
 {name:'Blood in the Bayou',description:'Fight through the Louisiana bayou.',url:'https://bloodinthebayougame.com/'},
 {name:'Cargo Quest 2',description:'Another survival adventure from the studio.',url:'https://cargo-quest-2.pages.dev/'},
];

export function initialPreferences(){
 let storage;try{storage=window.localStorage;}catch{storage={getItem(){return null;}};}
 const mobile=window.matchMedia?.('(pointer:coarse)').matches||false;
 return loadPreferences(storage,mobile,window.matchMedia?.('(prefers-reduced-motion: reduce)').matches||false);
}

export function createPolish(ctx){
 const three=ctx.T||T;
 const $=s=>document.querySelector(s);
 const controls=ctx.controls,chain=createChain();
 const mobileQuery=window.matchMedia('(pointer:coarse), (max-width:900px)');
 let lastRank=null,bannerTimer=0,installPrompt=null,disposed=false,currentPanel='';
 const particles=[],labels=[];
 const geometry=new T.OctahedronGeometry(.065,0);
 const materials=new Map();
 const abort=new AbortController();
 const on=(el,type,fn,opts={})=>el?.addEventListener(type,fn,{...opts,signal:abort.signal});

 const billing=createBilling({onChange:()=>{applyTheme();if(currentPanel==='store'&&ctx.isModal())renderStore();}});

 function element(tag,id,parent,cls=''){
   const e=document.createElement(tag);if(id)e.id=id;if(cls)e.className=cls;parent.append(e);return e;
 }
 const app=$('#app'),hud=$('#hud');
 const low=element('div','low-health',app);
 const feed=element('div','combat-feed',hud);feed.setAttribute('aria-live','polite');
 const combo=element('div','combo-meter',hud);combo.hidden=true;
 const banner=element('div','rank-banner',app);banner.setAttribute('role','status');
 const overlay=element('div','world-labels',hud);
 const reload=element('div','reload-progress',hud);reload.hidden=true;reload.innerHTML='<i></i>';

 function persist(){
   let ok=false;try{ok=savePreferences(window.localStorage,controls);}catch{}
   applyPreferences();return ok;
 }
 function applyPreferences(){
   document.body.classList.toggle('reduced-motion',!!controls.reducedMotion);
   document.body.classList.toggle('left-handed',!!controls.leftHanded);
   ctx.audio.setVolume?.(controls.volume);
 }
 function applyTheme(){
   if(!ctx.isReady())return;
   const owned=billing.snapshot().owned,t=activeTheme(ctx.getState(),owned);
   document.documentElement.style.setProperty('--gold',t.color);
   document.body.dataset.theme=t.id;
   const badge=$('#supporter-badge');if(badge)badge.hidden=!owned.includes(PRODUCTS[0].id);
 }
 function haptic(pattern=12){
   if(!controls.haptics||document.hidden)return;
   try{
     const cap=window.Capacitor;
     const h=cap?.isNativePlatform?.()?cap.Plugins?.Haptics:null;
     if(h?.vibrate){Promise.resolve(h.vibrate({duration:Array.isArray(pattern)?pattern[0]:pattern})).catch(()=>{});}
     else if(navigator.vibrate&&(mobileQuery.matches))navigator.vibrate(pattern);
   }catch{}
 }
 function announce(title,detail=''){
   banner.innerHTML='<strong>'+escape(title)+'</strong><span>'+escape(detail)+'</span>';
   banner.classList.add('show');clearTimeout(bannerTimer);
   bannerTimer=setTimeout(()=>banner.classList.remove('show'),2600);
 }
 function addFeed(text,kind=''){
   const e=element('div','',feed,'feed-item '+kind);e.textContent=text;
   while(feed.children.length>4)feed.firstElementChild.remove();
   setTimeout(()=>e.remove(),3200);
 }
 function material(color){
   if(!materials.has(color))materials.set(color,new T.MeshBasicMaterial({color,transparent:true,opacity:1,depthWrite:false}));
   return materials.get(color);
 }
 function burst(position,color=0xe2b76e,count=8){
   if(!position||controls.reducedMotion)return;
   const limit=controls.quality==='low'?36:80;
   for(let i=0;i<count&&particles.length<limit;i++){
     const m=new three.Mesh(geometry,material(color));m.position.copy(position);ctx.scene.add(m);
     particles.push({m,v:new three.Vector3((Math.random()-.5)*4,Math.random()*3+.5,(Math.random()-.5)*4),life:0,max:.35+Math.random()*.3});
   }
 }
 function label(position,text,kind=''){
   if(!position)return;
   const e=element('div','',overlay,'combat-label '+kind);e.textContent=text;
   labels.push({e,p:position.clone(),life:0});
   while(labels.length>12)labels.shift().e.remove();
 }
 function clearEffects(){
   for(const p of particles)ctx.scene.remove(p.m);particles.length=0;
   for(const l of labels)l.e.remove();labels.length=0;
 }
 function hit(e,damage,point){
   const p=point||e.actor.group.position.clone().add(new three.Vector3(0,1.1,0));
   burst(p,activeTheme(ctx.getState(),billing.snapshot().owned).trace,5);
   label(p.clone().add(new three.Vector3(0,.65,0)),String(Math.round(damage)));
   ctx.audio.cue('hit');haptic(8);
 }
 function kill(){
   const s=ctx.getState(),c=chain.add(ctx.elapsed());
   s.progression.bestChain=Math.max(s.progression.bestChain,c.chain);
   s.xp+=c.xp;s.scrap+=c.scrap;
   addFeed('+'+ (35+c.xp)+' XP · +'+(3+c.scrap)+' scrap','kill');
   ctx.audio.cue('kill');haptic([18,30,18]);
   return c;
 }
 function enemyDown(e){
   const p=e.actor.group.position.clone().add(new three.Vector3(0,1,0));
   burst(p,0xc87858,12);
 }
 function loot(){
   addFeed('Relief cache recovered','loot');ctx.audio.cue('loot');haptic(15);
   const a=ctx.getActor();if(a)burst(a.group.position.clone().add(new three.Vector3(0,1,-.6)),0x8fd6b0,8);
 }
 function damaged(){haptic(45);chain.reset();}
 function reset(){chain.reset();clearEffects();}

 const projected=new three.Vector3();
 function update(dt,active){
   if(active){
     for(let i=particles.length-1;i>=0;i--){
       const p=particles[i];p.life+=dt;
       if(p.life>=p.max){ctx.scene.remove(p.m);particles.splice(i,1);continue;}
       p.v.y-=7*dt;p.m.position.addScaledVector(p.v,dt);p.m.scale.setScalar(1-p.life/p.max);
     }
   }
   for(let i=labels.length-1;i>=0;i--){
     const l=labels[i];if(active)l.life+=dt;
     if(l.life>.85||!ctx.isRunning()){l.e.remove();labels.splice(i,1);continue;}
     projected.copy(l.p);projected.y+=l.life*.8;projected.project(ctx.camera);
     l.e.hidden=projected.z>1||projected.z< -1;
     l.e.style.left=((projected.x*.5+.5)*innerWidth)+'px';
     l.e.style.top=((-projected.y*.5+.5)*innerHeight)+'px';
     l.e.style.opacity=String(1-l.life/.85);
   }
   const s=ctx.getState(),running=ctx.isRunning();
   const c=chain.get(ctx.elapsed());
   combo.hidden=!running||c.chain<2;
   if(!combo.hidden)combo.textContent=c.chain+'× SURVIVAL CHAIN · '+Math.ceil(c.remaining)+'s';
   low.classList.toggle('show',running&&!ctx.isDead()&&s.hp>0&&s.hp<30);
   const r=ctx.reload();reload.hidden=!running||!r;
   if(r)reload.firstElementChild.style.width=Math.round(r*100)+'%';
   const rank=1+Math.floor(s.xp/400);
   if(lastRank===null)lastRank=rank;
   else if(rank>lastRank){lastRank=rank;announce('SURVIVOR RANK '+rank,'Every day survived makes the signal stronger.');ctx.audio.cue('reward');haptic([20,40,30]);}
   else if(rank<lastRank)lastRank=rank;
   const aim=$('#touch-aim');if(aim){aim.setAttribute('aria-pressed',String(ctx.isAiming()));aim.classList.toggle('active',ctx.isAiming());}
   const claimable=MILESTONES.filter(m=>!s.progression.claimed.includes(m.id)&&m.value(s)>=m.goal).length;
   const b=$('#milestone-button');if(b)b.textContent=claimable?'Milestones · '+claimable+' ready':'Milestones';
 }
 function show(panel,html){currentPanel=panel;ctx.openModal(html);}
 function milestones(){
   const s=ctx.getState();
   show('milestones','<span class="panel-kicker">EARNED THROUGH SURVIVAL</span><h2>Survivor milestones</h2><p class="panel-intro">Permanent goals across all four districts. Defeat infected within 8 seconds of each other to build a chain: each chained defeat grants bonus XP, and every third grants extra scrap. Taking damage ends the chain.</p><div class="reward-box"><div><strong>'+s.progression.bestChain+'</strong><span>BEST CHAIN</span></div><div><strong>'+s.progression.extractions+'</strong><span>EXTRACTIONS</span></div><div><strong>'+s.progression.claimed.length+'/'+MILESTONES.length+'</strong><span>MILESTONES CLAIMED</span></div></div>'+
   MILESTONES.map(m=>{const value=Math.min(m.goal,m.value(s)),claimed=s.progression.claimed.includes(m.id);return '<div class="entry"><div class="milestone-copy"><h3>'+m.title+'</h3><p>'+m.description+' · '+value+'/'+m.goal+'</p><progress max="'+m.goal+'" value="'+value+'" aria-label="'+escape(m.title)+'"></progress><p>+'+m.credits+' credits · +'+m.xp+' XP</p></div><button class="secondary" data-l29="claim:'+m.id+'" '+(claimed||value<m.goal?'disabled':'')+'>'+(claimed?'Claimed':value>=m.goal?'Claim reward':'In progress')+'</button></div>';}).join('')+
   '<div class="panel-footer"><button class="primary" data-l29="store">Cosmetic collection</button><button class="secondary" data-action="close">Back</button></div>');
 }
 function renderStore(){
   const s=ctx.getState(),b=billing.snapshot(),selected=activeTheme(s,b.owned);
   const scroll=$('.modal-panel').scrollTop;
   const html='<span class="panel-kicker">NO ADS · NO PAY-TO-WIN</span><h2>Cosmetic collection</h2><p class="panel-intro">The complete survival game is free to play. Earn themes by playing, or optionally support Level 29 Entertainment with a one-time cosmetic purchase. Cosmetics change interface accents and weapon tracers only. No loot boxes, subscriptions, or gameplay advantages.</p>'+
   '<h3>Your themes</h3><div class="cosmetic-grid">'+THEMES.map(t=>{const available=themeAvailable(t,s,b.owned);return '<button class="cosmetic-card '+(selected.id===t.id?'selected':'')+'" data-l29="theme:'+t.id+'" '+(available?'':'disabled')+'><i style="background:'+t.color+'"></i><strong>'+t.name+'</strong><small>'+(selected.id===t.id?'Equipped':available?'Equip':t.requirement)+'</small></button>';}).join('')+'</div>'+
   '<h3>Optional supporter items</h3>'+PRODUCTS.map(p=>{const owned=b.owned.includes(p.id),price=b.prices[p.id];return '<div class="entry"><div><h3>'+p.name+'</h3><p>'+p.description+' One-time purchase.</p></div><button class="secondary" data-l29="buy:'+p.id+'" '+(owned||b.busy||!b.available||!price?'disabled':'')+'>'+(owned?'Owned':price?'Buy · '+escape(price):'Unavailable')+'</button></div>';}).join('')+
   '<p class="network-note" role="status">'+escape(b.message||(b.available?'Payments are processed by Apple App Store or Google Play.': 'Purchases are available only in the iOS and Android apps. All earned themes remain available here.'))+'</p>'+
   '<div class="panel-footer"><button class="secondary" data-l29="restore" '+(b.busy||!b.available?'disabled':'')+'>Restore purchases</button>'+(b.available?'<button class="secondary" data-l29="refresh" '+(b.busy?'disabled':'')+'>Refresh store</button>':'')+'<button class="secondary" data-l29="milestones">Earn free themes</button><a class="l29-link" href="./privacy.html" target="_blank" rel="noopener noreferrer">Privacy policy</a></div>';
   const was=currentPanel==='store'&&ctx.isModal();
   if(was){$('#modal-content').innerHTML=html;$('.modal-panel').scrollTop=scroll;}else show('store',html);
 }
 function store(){
   renderStore();
   const b=billing.snapshot();if(b.available&&!b.initialized&&!b.busy)void billing.refresh();
 }
 function hub(){
   show('hub','<div class="hub-brand"><img src="./brand/level29-logo.png" alt="Level 29 Entertainment"><div><span class="panel-kicker">LEVEL 29 ENTERTAINMENT · HOUSTON, TX</span><h2>More from Level 29</h2></div></div><p class="panel-intro">Explore other Level 29 games. These links are optional and open only when you choose them. Leaving this page saves your progress.</p><div class="promo-grid">'+
   CROSS_PROMO.map(g=>'<a class="promo-card" data-external href="'+g.url+'" target="_blank" rel="noopener noreferrer"><strong>'+g.name+'</strong><span>'+g.description+'</span><small>Open game ↗</small></a>').join('')+
   '</div><div class="panel-footer"><a class="secondary l29-link" data-external href="https://level29ent.com/beta" target="_blank" rel="noopener noreferrer">More Level 29 Games ↗</a><a class="secondary l29-link" data-external href="https://level29ent.com/" target="_blank" rel="noopener noreferrer">Visit level29ent.com ↗</a><button class="secondary" data-action="close">Back to After the Flood</button></div>');
 }
 function settings(){
   show('settings','<span class="panel-kicker">MAKE YOURSELF COMFORTABLE</span><h2>Settings & accessibility</h2>'+
   '<label class="settings-row">Visual quality <select data-pref="quality"><option value="high" '+(controls.quality==='high'?'selected':'')+'>Cinematic</option><option value="low" '+(controls.quality==='low'?'selected':'')+'>Performance</option></select></label>'+
   '<label class="settings-row">Look sensitivity <input data-pref="sensitivity" type="range" min="0.3" max="2" step="0.1" value="'+controls.sensitivity+'"></label>'+
   '<label class="settings-row">Sound volume <input data-pref="volume" type="range" min="0" max="1" step="0.05" value="'+controls.volume+'"></label>'+
   [['invert','Invert vertical look'],['haptics','Vibration on supported devices'],['reducedMotion','Reduce motion and camera shake'],['leftHanded','Swap touch controls (left-handed layout)']].map(([k,n])=>'<label class="settings-row"><input data-pref="'+k+'" type="checkbox" '+(controls[k]?'checked':'')+'> '+n+'</label>').join('')+
   '<p class="network-note" id="offline-status">'+offlineText()+'</p>'+
   '<div class="panel-footer">'+(installPrompt?'<button class="primary" data-l29="install">Install game</button>':'')+'<button class="secondary" data-l29="export">Export save</button><button class="secondary" data-action="pause">Controls & pause</button><a class="l29-link" href="./privacy.html" target="_blank" rel="noopener noreferrer">Privacy policy</a><button class="primary" data-action="close">Done</button></div>');
 }
 function offlineText(){
   if(window.Capacitor?.isNativePlatform?.())return 'Solo play is available offline in this app.';
   if(!navigator.onLine)return 'You are offline. Solo survival remains available.';
   return navigator.serviceWorker?.controller?'Offline play is ready on this device.':'Offline play becomes available after the game finishes downloading for offline use.';
 }
 function exportSave(){
   ctx.save();
   const blob=new Blob([JSON.stringify({schema_version:1,game:'after-the-flood',exportedAt:new Date().toISOString(),game_data:ctx.getState()},null,2)],{type:'application/json'});
   const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='after-the-flood-save.json';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
 }
 on(document,'click',e=>{
   const external=e.target.closest?.('[data-external]');if(external&&ctx.isReady())ctx.save();
   const b=e.target.closest?.('[data-l29]');if(!b||!ctx.isReady()||ctx.isDead()||b.disabled)return;
   const value=b.dataset.l29,split=value.indexOf(':'),action=split<0?value:value.slice(0,split),arg=split<0?'':value.slice(split+1);
   if(action==='milestones')milestones();
   else if(action==='store')store();
   else if(action==='hub')hub();
   else if(action==='settings')settings();
   else if(action==='claim'){
     if(claimMilestone(ctx.getState(),arg)){const saved=ctx.save();ctx.audio.cue('reward');haptic(25);announce('MILESTONE COMPLETE',saved?'Reward added and progress saved.':'Reward added, but local saving failed.');milestones();}
   }else if(action==='theme'){
     const t=THEMES.find(t=>t.id===arg);
     if(themeAvailable(t,ctx.getState(),billing.snapshot().owned)){ctx.getState().progression.theme=t.id;ctx.save();applyTheme();renderStore();}
   }else if(action==='buy')void billing.purchase(arg);
   else if(action==='restore')void billing.restore();
   else if(action==='refresh')void billing.refresh();
   else if(action==='export')exportSave();
   else if(action==='install'&&installPrompt){const p=installPrompt;installPrompt=null;void p.prompt();settings();}
 });
 on(document,'change',e=>{
   const k=e.target.dataset?.pref;if(!k||!ctx.isReady())return;
   if(k==='quality')ctx.setQuality(e.target.value);
   else if(k==='sensitivity'||k==='volume')controls[k]=Number(e.target.value);
   else if(['invert','haptics','reducedMotion','leftHanded'].includes(k))controls[k]=e.target.checked;
   persist();
 });
 on(window,'beforeinstallprompt',e=>{e.preventDefault();installPrompt=e;});
 on(window,'appinstalled',()=>{installPrompt=null;});
 on(window,'online',()=>{if(ctx.isReady())ctx.toast('Back online.');});
 on(window,'offline',()=>{if(ctx.isReady())ctx.toast('Offline · solo survival remains available.');});
 on(document,'contextmenu',e=>{if(e.target.closest?.('#touch-controls,#save-dock'))e.preventDefault();});
 on(document,'keydown',e=>{
   if(e.key!=='Tab'||!ctx.isModal())return;
   const items=[...document.querySelectorAll('#modal button:not([disabled]),#modal a[href],#modal input,#modal select')].filter(x=>x.getClientRects().length);
   if(!items.length)return;
   const first=items[0],last=items[items.length-1];
   if(e.shiftKey&&(document.activeElement===first||!$('#modal').contains(document.activeElement))){e.preventDefault();last.focus();}
   else if(!e.shiftKey&&(document.activeElement===last||!$('#modal').contains(document.activeElement))){e.preventDefault();first.focus();}
 });

 let billingListener=null;
 async function start(){
   applyPreferences();applyTheme();lastRank=1+Math.floor(ctx.getState().xp/400);
   const cap=window.Capacitor,native=!!cap?.isNativePlatform?.();
   if(native){
     try{
       const bridge=cap.Plugins?.Level29Billing;
       if(bridge?.addListener)billingListener=await bridge.addListener('entitlementsChanged',()=>{void billing.sync();});
       const nativeApp=cap.Plugins?.App;
       if(nativeApp?.addListener){
         await nativeApp.addListener('backButton',()=>ctx.back());
         await nativeApp.addListener('appStateChange',({isActive})=>{if(!isActive)ctx.background();else void billing.sync();});
       }
     }catch(error){console.warn('Native lifecycle integration unavailable:',error?.message||error);}
     void billing.refresh();
   }else if(import.meta.env.PROD&&'serviceWorker' in navigator&&window.isSecureContext){
     navigator.serviceWorker.register('./sw.js',{scope:'./'}).catch(error=>console.warn('Offline support unavailable:',error.message));
   }
 }
 function dispose(){
   disposed=true;abort.abort();clearTimeout(bannerTimer);clearEffects();geometry.dispose();for(const m of materials.values())m.dispose();
   try{Promise.resolve(billingListener?.remove?.()).catch(()=>{});}catch{}
 }
 return {start,persist,applyPreferences,applyTheme,haptic,announce,addFeed,hit,kill,enemyDown,loot,damaged,reset,update,burst,dispose,milestones,settings,
   traceColor:()=>activeTheme(ctx.getState(),billing.snapshot().owned).trace,
   status:()=>({chain:chain.get(ctx.elapsed()).chain,particles:particles.length,theme:activeTheme(ctx.getState(),billing.snapshot().owned).id,billing:billing.snapshot(),disposed})};
}
