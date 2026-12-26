const PREFIX='after-the-flood:';
const CACHE=PREFIX+'812dedd8b59e0c2a';
const ASSETS=["assets/index-DpBhWADo.css","assets/index-INYEfsX4.js","assets/multiplayer-s3XNS0mn.js","assets/three-addons-DApM111X.js","assets/three-core-BwIIrJSB.js","audio/ambience.mp3","audio/shot.mp3","brand/apple-touch-icon.png","brand/icon-1024.png","brand/icon-192.png","brand/icon-512.png","brand/icon-maskable-512.png","brand/level29-logo.png","index.html","manifest.webmanifest","models/attack.fbx","models/idle.fbx","models/infected.fbx","models/run.fbx","models/shoot.fbx","models/survivor.fbx","models/zombie_walk.fbx","privacy.html"];
const scope=new URL(self.registration.scope);
const urls=new Set(ASSETS.map(asset=>new URL(asset,scope).href));
self.addEventListener('install',event=>{
 event.waitUntil((async()=>{
  const cache=await caches.open(CACHE);
  for(let i=0;i<ASSETS.length;i+=4){
   await cache.addAll(ASSETS.slice(i,i+4).map(asset=>new Request(new URL(asset,scope),{cache:'no-cache'})));
  }
 })());
});
self.addEventListener('activate',event=>{
 event.waitUntil((async()=>{
  for(const key of await caches.keys())if(key.startsWith(PREFIX)&&key!==CACHE)await caches.delete(key);
  await self.clients.claim();
 })());
});
async function ranged(response,range){
 if(!response||!range)return response;
 const match=/^bytes=(\d*)-(\d*)$/.exec(range);
 if(!match)return response;
 const data=await response.arrayBuffer(),size=data.byteLength;
 let start,end;
 if(match[1]===''){const suffix=Number(match[2]);start=Math.max(0,size-suffix);end=size-1;}
 else{start=Number(match[1]);end=match[2]===''?size-1:Math.min(size-1,Number(match[2]));}
 if(start>=size||start>end)return new Response(null,{status:416,headers:{'Content-Range':'bytes */'+size}});
 return new Response(data.slice(start,end+1),{status:206,headers:{'Content-Type':response.headers.get('Content-Type')||'application/octet-stream','Content-Range':'bytes '+start+'-'+end+'/'+size,'Content-Length':String(end-start+1),'Accept-Ranges':'bytes'}});
}
self.addEventListener('fetch',event=>{
 const request=event.request;
 if(request.method!=='GET')return;
 const url=new URL(request.url);
 if(url.origin!==scope.origin||!url.href.startsWith(scope.href))return;
 url.search='';url.hash='';
 const navigation=request.mode==='navigate';
 const key=navigation&&(url.pathname===scope.pathname||url.pathname===scope.pathname+'index.html')?new URL('index.html',scope).href:url.href;
 if(!urls.has(key))return;
 event.respondWith((async()=>{
  const cache=await caches.open(CACHE);
  // Serve one consistent installed version; updates activate after existing tabs close.
  const cached=await cache.match(key);
  if(cached)return ranged(cached,request.headers.get('range'));
  return fetch(request);
 })());
});
