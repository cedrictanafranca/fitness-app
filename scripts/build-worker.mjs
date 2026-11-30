import { readdir, readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
const dir='dist/client';
const files=(await readdir(dir,{recursive:true,withFileTypes:true})).filter(f=>f.isFile()).map(f=>(f.parentPath+'/'+f.name).slice(dir.length));
const hash=createHash('sha256');
for(const file of files.sort()) hash.update(await readFile(dir+file));
const cache='fuel-shell-'+hash.digest('hex').slice(0,16);
await writeFile(dir+'/sw.js',`
const name=${JSON.stringify(cache)};
self.addEventListener('install',event=>event.waitUntil(caches.open(name).then(cache=>cache.addAll(${JSON.stringify(['/',...files])}))));
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key.startsWith('fuel-shell-')&&key!==name).map(key=>caches.delete(key))))));
self.addEventListener('fetch',event=>{
  const request=event.request, url=new URL(request.url);
  if(request.method!=='GET'||url.origin!==self.location.origin||url.pathname.startsWith('/api/'))return;
  event.respondWith(caches.open(name).then(async cache=>{
    if(request.mode==='navigate') {
      const controller = new AbortController();
      const timer = setTimeout(()=>controller.abort(),4000);
      try {
        const response = await fetch(request,{signal:controller.signal});
        if(response.status < 500) return response;
      } catch { /* Serve the installed shell. */ }
      finally { clearTimeout(timer); }
      // Home HTML contains Home hydration state. Match its actual URL first.
      if(url.pathname!=='/' || url.search) return Response.redirect(self.location.origin+'/',302);
      return await cache.match('/') || Response.error();
    }
    return await cache.match(request)||fetch(request);
  }));
});`);
