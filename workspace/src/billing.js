import { PRODUCTS } from './progression.js';

// Native bridge contract: StoreKit 2 or Google Play Billing must verify every
// transaction before returning it. Local game saves never grant paid ownership.
export function findBillingBridge(win=globalThis.window){
  if(!win)return null;
  const cap=win.Capacitor;
  const native=!!cap?.isNativePlatform?.();
  if(!native)return null;
  const platform=cap.getPlatform?.();
  if(platform!=='ios'&&platform!=='android')return null;
  const bridge=cap.Plugins?.Level29Billing;
  if(!bridge)return null;
  return {bridge,platform};
}

export function createBilling({getBridge=()=>findBillingBridge(),onChange=()=>{},timeout=120000}={}){
  let owned=[],prices={},busy=false,message='',initialized=false;
  const ids=new Set(PRODUCTS.map(p=>p.id));
  const notify=()=>onChange(snapshot());
  function snapshot(){return {owned:[...owned],prices:{...prices},busy,message,available:!!getBridge(),initialized};}
  async function call(fn){
    let timer;
    try{return await Promise.race([Promise.resolve().then(fn),new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error('The store did not respond. Use Restore purchases to check again.')),timeout);})]);}
    finally{clearTimeout(timer);}
  }
  function apply(result){
    if(!result||result.verified!==true||!Array.isArray(result.transactions))throw new Error('The store could not verify purchases.');
    const next=new Set();
    for(const t of result.transactions){
      if(t&&t.verified===true&&t.status==='purchased'&&ids.has(t.productId)&&typeof t.transactionId==='string'&&t.transactionId.length>0)next.add(t.productId);
    }
    owned=[...next];
  }
  async function exclusive(fn){
    if(busy)return {status:'busy'};
    const connection=getBridge();
    if(!connection){message='Purchases are available only in the iOS and Android apps through the App Store or Google Play.';notify();return {status:'unavailable'};}
    busy=true;notify();
    try{return await fn(connection.bridge);}
    catch(error){message=error?.message||'The store is unavailable. Please try again.';return {status:'error'};}
    finally{busy=false;notify();}
  }
  async function refresh(){
    return exclusive(async bridge=>{
      const result=await call(()=>bridge.getProducts({productIds:[...ids]}));
      prices={};
      for(const p of result?.products||[])if(p&&ids.has(p.id)&&typeof p.displayPrice==='string'&&p.displayPrice.trim())prices[p.id]=p.displayPrice.slice(0,40);
      apply(await call(()=>bridge.getEntitlements()));
      initialized=true;message='';
      return {status:'ready'};
    });
  }
  async function purchase(id){
    if(!ids.has(id))return {status:'invalid'};
    if(owned.includes(id))return {status:'owned'};
    return exclusive(async bridge=>{
      if(!prices[id]){message='This item is not currently available from the store.';return {status:'unavailable'};}
      const result=await call(()=>bridge.purchase({productId:id}));
      if(result?.status==='cancelled'){message='Purchase cancelled. Nothing was unlocked.';return {status:'cancelled'};}
      if(result?.status==='pending'){message='Purchase pending approval. The cosmetic unlocks only after the store confirms payment.';return {status:'pending'};}
      if(result?.status!=='purchased')throw new Error('Purchase was not completed.');
      apply(await call(()=>bridge.getEntitlements()));
      if(!owned.includes(id))throw new Error('Purchase verification is incomplete. Use Restore purchases to check again.');
      message='Purchase confirmed. Your cosmetic is unlocked.';
      return {status:'purchased'};
    });
  }
  async function restore(){
    return exclusive(async bridge=>{
      apply(await call(()=>bridge.restore()));
      message=owned.length?'Purchases restored.':'No previous purchases were found for this store account.';
      return {status:'restored'};
    });
  }
  async function sync(){
    if(busy||!getBridge())return {status:'skipped'};
    return exclusive(async bridge=>{apply(await call(()=>bridge.getEntitlements()));return {status:'ready'};});
  }
  return {snapshot,refresh,purchase,restore,sync};
}
