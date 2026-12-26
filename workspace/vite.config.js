import { defineConfig } from 'vite';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

function offlineBuild(){
 let outDir;
 return {
  name:'after-the-flood-offline',
  apply:'build',
  configResolved(config){outDir=path.resolve(config.root,config.build.outDir);},
  closeBundle(){
   const files=[];
   function walk(dir){for(const entry of fs.readdirSync(dir,{withFileTypes:true})){const full=path.join(dir,entry.name);if(entry.isDirectory())walk(full);else files.push(path.relative(outDir,full).split(path.sep).join('/'));}}
   walk(outDir);
   const assets=files.filter(f=>f!=='sw.js'&&!f.endsWith('.map')).sort();
   const hash=crypto.createHash('sha256');
   for(const f of assets){hash.update(f);hash.update(fs.readFileSync(path.join(outDir,f)));}
   const template=fs.readFileSync(new URL('./scripts/sw-template.js',import.meta.url),'utf8');
   fs.writeFileSync(path.join(outDir,'sw.js'),template.replace('__VERSION__',hash.digest('hex').slice(0,16)).replace('__ASSETS__',JSON.stringify(assets)));
   const forbidden=/googlesyndication|doubleclick\.net|google-analytics\.com|googletagmanager\.com|admob|applovin|unityads|com\.google\.android\.gms\.permission\.AD_ID/i;
   for(const f of assets.filter(f=>/\.(js|html|json|webmanifest)$/.test(f))){
    if(forbidden.test(fs.readFileSync(path.join(outDir,f),'utf8')))throw new Error('Advertising or tracking code found in '+f);
   }
  }
 };
}
export default defineConfig({
 base:'./',
 plugins:[offlineBuild()],
 build:{
  chunkSizeWarningLimit:800,
  rollupOptions:{output:{manualChunks(id){
   if(id.includes('/node_modules/three/examples/'))return 'three-addons';
   if(id.includes('/node_modules/three/'))return 'three-core';
   if(id.includes('/node_modules/@supabase/'))return 'multiplayer';
  }}}
 }
});
