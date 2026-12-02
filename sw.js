const CACHE='ms-v4';
const ASSETS=['./','./index.html','./style.css','./app.js','./manifest.json','./icon-192.png','./icon-512.png','./icon-maskable-512.png','./apple-touch-icon.png'];
function db(){return new Promise((res,rej)=>{const r=indexedDB.open('mediastudio',1);r.onupgradeneeded=()=>{r.result.createObjectStore('files',{keyPath:'id',autoIncrement:true})};r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)})}
async function saveShared(files){
  const d=await db();const tx=d.transaction('files','readwrite');const s=tx.objectStore('files');
  for(const f of files){if(f&&f.size!==undefined)s.add({name:f.name,type:f.type,size:f.size,blob:f,src:'status',added:Date.now(),fav:false,pos:0})}
  return new Promise(r=>{tx.oncomplete=r;tx.onerror=r})
}
self.addEventListener('install',e=>{e.waitUntil(caches.open(CACHE).then(c=>c.addAll(ASSETS)));self.skipWaiting()});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==CACHE).map(x=>caches.delete(x)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{
  const u=new URL(e.request.url);
  if(e.request.method==='POST'&&u.pathname.endsWith('/share-target')){
    e.respondWith((async()=>{
      const fd=await e.request.formData();
      const files=fd.getAll('media');
      await saveShared(files);
      const txt=[fd.get('url'),fd.get('text'),fd.get('title')].filter(Boolean).join(' ');
      const m=txt.match(/https?:\/\/[^\s]+/);
      let q='?shared='+(files.length?'files':'none');
      if(m)q+='&u='+encodeURIComponent(m[0]);
      return Response.redirect('./index.html'+q,303);
    })());
    return;
  }
  if(e.request.method==='GET'&&u.origin===location.origin){
    e.respondWith((async()=>{
      const c=await caches.open(CACHE);
      const hit=await c.match(e.request,{ignoreSearch:true});
      const net=fetch(e.request).then(r=>{if(r&&r.ok)c.put(e.request,r.clone());return r}).catch(()=>null);
      return hit||(await net)||new Response('offline',{status:503});
    })());
  }
});
