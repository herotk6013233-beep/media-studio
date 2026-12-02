const CACHE='ms-v3';
const ASSETS=['./','./index.html','./manifest.json','./icon-192.png','./icon-512.png'];
function db(){return new Promise((res,rej)=>{const r=indexedDB.open('mediastudio',1);r.onupgradeneeded=()=>{r.result.createObjectStore('files',{keyPath:'id',autoIncrement:true})};r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)})}
async function saveShared(files){const d=await db();const tx=d.transaction('files','readwrite');const s=tx.objectStore('files');for(const f of files){s.add({name:f.name,type:f.type,size:f.size,blob:f,src:'status',added:Date.now()})}return new Promise(r=>tx.oncomplete=r)}
self.addEventListener('install',e=>{e.waitUntil(caches.open(CACHE).then(c=>c.addAll(ASSETS)));self.skipWaiting()});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==CACHE).map(x=>caches.delete(x)))));self.clients.claim()});
self.addEventListener('fetch',e=>{
  const u=new URL(e.request.url);
  if(e.request.method==='POST'&&u.pathname.endsWith('/share-target')){
    e.respondWith((async()=>{const fd=await e.request.formData();await saveShared(fd.getAll('media'));return Response.redirect('./index.html?shared=1',303)})());
    return;
  }
  if(e.request.method==='GET'&&u.origin===location.origin){
    e.respondWith(caches.match(e.request).then(r=>r||fetch(e.request)));
  }
});
