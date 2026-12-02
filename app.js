'use strict';
/* ميديا ستوديو v4 */
const $=(s,r=document)=>r.querySelector(s),$$=(s,r=document)=>[...r.querySelectorAll(s)];
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const s10=d=>`<span class="s10">${ic(d>0?'fwd10':'back10')}<i>10</i></span>`;
const ic=(n,c='')=>`<svg class="ic ${c}" aria-hidden="true"><use href="#i-${n}"/></svg>`;
const iso=x=>'\u2066'+x+'\u2069';
const sz=b=>iso(_sz(b));
const _sz=b=>!b?'0 KB':b>=1073741824?(b/1073741824).toFixed(2)+' GB':b>=1048576?(b/1048576).toFixed(b>=10485760?0:1)+' MB':Math.max(1,Math.round(b/1024))+' KB';
const dur=s=>{if(!isFinite(s)||s<0)s=0;s=Math.floor(s);const h=Math.floor(s/3600),m=Math.floor(s%3600/60),x=s%60;return iso((h?h+':'+String(m).padStart(2,'0'):m)+':'+String(x).padStart(2,'0'))};
const ago=t=>{const m=Math.round((Date.now()-t)/60000);if(m<1)return 'الآن';if(m<60)return 'منذ '+m+' د';const h=Math.round(m/60);if(h<24)return 'منذ '+h+' ساعة';const d=Math.round(h/24);return d===1?'أمس':'منذ '+d+' يوم'};
const uid=()=>Math.random().toString(36).slice(2,10);
const LS=(k,d)=>{try{return JSON.parse(localStorage.getItem(k))??d}catch(e){return d}};

/* ---------- settings ---------- */
const S=Object.assign({theme:'system',accent:'blue',maxdl:2,wifi:false,sort:'new',layout:'list'},LS('ms4',{}));
function applyTheme(){
  const dark=S.theme==='dark'||(S.theme==='system'&&matchMedia('(prefers-color-scheme:dark)').matches);
  document.body.classList.toggle('dark',dark);document.body.dataset.accent=S.accent;
  const c={blue:'#2563EB',green:'#059669',violet:'#7C3AED',rose:'#E11D48'}[S.accent];
  $('#tc').content=dark?'#0A0F1E':c;
}
function saveS(){localStorage.setItem('ms4',JSON.stringify(S));applyTheme()}
matchMedia('(prefers-color-scheme:dark)').addEventListener('change',applyTheme);

/* ---------- database ---------- */
let DB,FILES=[];
const openDB=()=>new Promise((res,rej)=>{const r=indexedDB.open('mediastudio',1);r.onupgradeneeded=()=>r.result.createObjectStore('files',{keyPath:'id',autoIncrement:true});r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)});
const dbAll=()=>new Promise(r=>{const q=DB.transaction('files').objectStore('files').getAll();q.onsuccess=()=>r(q.result);q.onerror=()=>r([])});
const dbPut=o=>new Promise(r=>{const t=DB.transaction('files','readwrite');const q=t.objectStore('files').put(o);t.oncomplete=()=>r(q.result);t.onerror=()=>r(null)});
const dbDel=id=>new Promise(r=>{const t=DB.transaction('files','readwrite');t.objectStore('files').delete(id);t.oncomplete=r});
const dbClear=()=>new Promise(r=>{const t=DB.transaction('files','readwrite');t.objectStore('files').clear();t.oncomplete=r});
const byId=id=>FILES.find(f=>f.id===+id);
async function refresh(){FILES=await dbAll();FILES.sort((a,b)=>b.added-a.added)}
function kind(f){const t=f.type||'';if(t.startsWith('video'))return 'video';if(t.startsWith('audio'))return 'audio';if(t.startsWith('image'))return 'image';const n=(f.name||'').toLowerCase();if(/\.(mp4|mkv|webm|3gp|mov|m4v)$/.test(n))return 'video';if(/\.(mp3|m4a|aac|ogg|wav|opus|flac|amr)$/.test(n))return 'audio';if(/\.(jpg|jpeg|png|gif|webp|bmp)$/.test(n))return 'image';return 'other'}
const KIC={video:'video',audio:'music',image:'image',other:'file'};
const KAR={video:'فيديو',audio:'صوت',image:'صورة',other:'ملف'};

/* ---------- thumbnails ---------- */
const TH=new Map();
function thumbUrl(f){if(!f.thumb)return null;let u=TH.get(f.id);if(!u){u=URL.createObjectURL(f.thumb);TH.set(f.id,u)}return u}
function dropThumb(id){const u=TH.get(id);if(u){URL.revokeObjectURL(u);TH.delete(id)}}
function drawThumb(src,w,h,cb){const m=Math.min(1,360/Math.max(w,h));const c=document.createElement('canvas');c.width=Math.max(1,Math.round(w*m));c.height=Math.max(1,Math.round(h*m));c.getContext('2d').drawImage(src,0,0,c.width,c.height);c.toBlob(cb,'image/jpeg',.78)}
function genThumb(f){return new Promise(res=>{
  const k=kind(f),url=URL.createObjectURL(f.blob),end=o=>{URL.revokeObjectURL(url);res(o||{})};
  if(k==='image'){const im=new Image();im.onload=()=>drawThumb(im,im.naturalWidth,im.naturalHeight,b=>end({thumb:b}));im.onerror=()=>end();im.src=url;return}
  if(k==='video'){const v=document.createElement('video');v.muted=true;v.preload='auto';v.playsInline=true;
    const to=setTimeout(()=>end(),10000);let d=0;
    v.onloadedmetadata=()=>{d=v.duration;v.currentTime=Math.min(1,(d||2)*.15)};
    v.onseeked=()=>{clearTimeout(to);try{drawThumb(v,v.videoWidth,v.videoHeight,b=>end({thumb:b,dur:d}))}catch(e){end({dur:d})}};
    v.onerror=()=>{clearTimeout(to);end()};v.src=url;return}
  if(k==='audio'){const a=new Audio();a.preload='metadata';a.onloadedmetadata=()=>end({dur:a.duration});a.onerror=()=>end();a.src=url;return}
  end();
})}
let thumbBusy=false;
async function processThumbs(){
  if(thumbBusy)return;thumbBusy=true;
  try{for(const f of FILES.filter(x=>!x.td)){const r=await genThumb(f);Object.assign(f,r,{td:1});await dbPut(f);softRender()}}finally{thumbBusy=false}
}
let softT;function softRender(){clearTimeout(softT);softT=setTimeout(()=>{const a=document.activeElement;if(a&&/INPUT|TEXTAREA/.test(a.tagName)&&$('#page').contains(a))return;if(OV.length)return;render(false)},350)}

/* ---------- import ---------- */
async function addFiles(list,src){
  const arr=[...list].filter(f=>kind(f)!=='other'||/^(video|audio|image)\//.test(f.type));
  if(!arr.length){toast('النوع ده مش مدعوم');return 0}
  let i=0;for(const f of arr){await dbPut({name:f.name||('file-'+Date.now()),type:f.type,size:f.size,blob:f,src,added:Date.now()+i++,fav:false,pos:0,saved:false})}
  await refresh();render(false);processThumbs();toast('تمت إضافة '+arr.length+(arr.length>10?' ملف':' ملف'));return arr.length;
}
let PICK='files';
function pick(src){PICK=src;const p=$('#picker');p.accept=src==='status'?'image/*,video/*':'video/*,audio/*,image/*';p.click()}
$('#picker').onchange=e=>{const l=[...e.target.files];e.target.value='';if(l.length)addFiles(l,PICK==='status'?'status':'local')};

/* ---------- toast + overlays ---------- */
function toast(m){const t=$('#toast');t.textContent=m;t.classList.add('on');clearTimeout(t._t);t._t=setTimeout(()=>t.classList.remove('on'),2600)}
const OV=[];
function pushOv(el,onclose){$('#layer').appendChild(el);OV.push({el,onclose});history.pushState({ov:OV.length},'')}
function closeOv(){if(OV.length)history.back()}
addEventListener('popstate',()=>{const d=(history.state&&history.state.ov)||0;while(OV.length>d){const o=OV.pop();o.el.remove();if(o.onclose)o.onclose()}});
function sheet(html,bind){const el=document.createElement('div');el.className='scrim';el.innerHTML=`<div class="sheet">${html}</div>`;el.onclick=e=>{if(e.target===el)closeOv()};pushOv(el);if(bind)bind(el.firstChild);return el}
function dialog({title,msg,input,ok='تأكيد',danger,cancel='إلغاء'}){return new Promise(res=>{
  const el=document.createElement('div');el.className='scrim mid';let out=null;
  el.innerHTML=`<div class="dlg"><h3>${esc(title)}</h3>${msg?`<p>${esc(msg)}</p>`:''}${input!=null?`<div class="field"><input id="dli" value="${esc(input)}"></div>`:''}<div class="btns"><button class="btn ghost" data-r="0">${cancel}</button><button class="btn ${danger?'danger':''}" data-r="1">${ok}</button></div></div>`;
  el.onclick=e=>{if(e.target===el){closeOv();return}const b=e.target.closest('[data-r]');if(!b)return;out=b.dataset.r==='1'?(input!=null?$('#dli',el).value.trim():true):null;closeOv()};
  pushOv(el,()=>res(out));if(input!=null)setTimeout(()=>{const i=$('#dli',el);i.focus();i.select()},50);
})}

/* ---------- state + routing ---------- */
const ST={q:'',ff:'all',sf:'all',sel:null,url:'',an:null};
const TABS=[['home','home','الرئيسية'],['status','status','الحالات'],['files','folder','ملفاتي'],['dl','download','التحميل'],['more','sliders','المزيد']];
let CTX=[],cur='';
const tabNow=()=>{const h=location.hash.slice(1);return TABS.some(t=>t[0]===h)?h:'home'};
function go(tab,o){if(o)Object.assign(ST,o);ST.sel=null;if(tabNow()===tab&&cur===tab){render()}else location.hash=tab}
addEventListener('hashchange',()=>{if(!OV.length){ST.sel=null;render()}});
function render(anim=true){
  const t=tabNow();const changed=t!==cur;cur=t;
  const V={home:vHome,status:vStatus,files:vFiles,dl:vDl,more:vMore}[t];
  const sy=scrollY;const pg=$('#page');pg.innerHTML=`<div class="${anim&&changed?'pg':''}">${V()}</div>`;
  if(!changed)scrollTo(0,sy);else if(anim)scrollTo(0,0);
  renderNav();renderSel();afterRender(t);
}
function renderNav(){
  const act=DL.list.filter(d=>d.status==='running'||d.status==='queued').length;
  $('#nav').innerHTML=`<div class="in">${TABS.map(t=>`<button data-act="tab" data-t="${t[0]}" class="${t[0]===cur?'on':''}" aria-label="${t[2]}"><span class="pill">${ic(t[1])}</span>${t[2]}${t[0]==='dl'&&act?`<i class="dot">${act}</i>`:''}</button>`).join('')}</div>`;
}

/* ---------- shared UI pieces ---------- */
function thumbHTML(f,o={}){
  const k=kind(f),u=thumbUrl(f);
  const inner=u?`<img src="${u}" alt="" decoding="async">`:`<div class="ph ${k}">${ic(KIC[k])}</div>`;
  const bd=(k==='video'||k==='audio')&&f.dur?`<span class="badge">${ic(k==='video'?'play':'music',k==='video'?'fill':'')}${dur(f.dur)}</span>`:'';
  const pl=o.play&&k==='video'?`<span class="pl"><i>${ic('play','fill')}</i></span>`:'';
  const fv=f.fav&&!o.nofav?`<span class="fv">${ic('star')}</span>`:'';
  const pr=o.prog&&f.dur?`<div class="prog"><i style="width:${Math.min(100,f.pos/f.dur*100)}%"></i></div>`:'';
  return `<div class="th">${inner}${pl}${bd}${fv}${pr}</div>`;
}
function emptyHTML(i,t,d,btn){return `<div class="empty"><div class="eb">${ic(i)}</div><b>${t}</b>${d||''}${btn||''}</div>`}
function barHTML(title,sub,acts=''){return `<div class="bar"><h1>${title}</h1>${acts}</div>${sub?`<div class="sub">${sub}</div>`:''}`}
function openCtx(f,ctx){
  CTX=ctx;const k=kind(f);
  if(k==='audio')return playAudio(f.id,ctx.filter(i=>kind(byId(i)||{})==='audio'));
  const list=ctx.filter(i=>{const x=byId(i);return x&&(kind(x)==='video'||kind(x)==='image')});openViewer(list,Math.max(0,list.indexOf(f.id)));
}
function sortFiles(l){const s=S.sort;const c=l.slice();if(s==='old')c.sort((a,b)=>a.added-b.added);else if(s==='name')c.sort((a,b)=>a.name.localeCompare(b.name,'ar'));else if(s==='size')c.sort((a,b)=>b.size-a.size);return c}

/* ---------- HOME ---------- */
let EST=null;
function vHome(){
  const st=FILES.filter(f=>f.src==='status'),tot=FILES.reduce((x,f)=>x+f.size,0);
  const cont=FILES.filter(f=>kind(f)==='video'&&f.dur&&f.pos>5&&f.pos<f.dur-3).sort((a,b)=>(b.last||0)-(a.last||0)).slice(0,8);
  const rec=FILES.slice(0,10);
  const standalone=matchMedia('(display-mode:standalone)').matches||navigator.standalone;
  CTX=FILES.map(f=>f.id);
  return `<div class="bar"><div class="logo">${ic('play','fill')}</div><h1>ميديا ستوديو</h1><button class="ibtn" data-act="theme" aria-label="تبديل المظهر">${ic(document.body.classList.contains('dark')?'sun':'moon')}</button></div>
  <div class="hero"><h2>أهلاً بيك</h2><p>حالاتك وملفاتك وتحميلاتك في مكان واحد</p>
   <div class="field">${ic('search')}<input id="hq" placeholder="ابحث في ملفاتك" enterkeyhint="search" autocomplete="off"></div>
   <div class="meter"><div class="m"><b>${FILES.length}</b><span>ملف</span></div><div class="m"><b>${st.length}</b><span>حالة</span></div><div class="m"><b>${sz(tot)}</b><span>المساحة</span></div></div></div>
  ${!standalone&&DEF?`<div class="card" style="display:flex;gap:12px;align-items:center;margin:0 16px 14px"><div class="set si" style="width:44px;height:44px;border-radius:14px;background:var(--prs);color:var(--pr);display:grid;place-items:center">${ic('phone')}</div><div style="flex:1"><h3>ثبّت التطبيق</h3><p>يفتح زي أي تطبيق وبيستقبل مشاركات واتساب</p></div><button class="btn sm" data-act="install">تثبيت</button></div>`:''}
  <div class="feats">
   <button class="feat wide f-st" data-act="tab" data-t="status"><span class="fi">${ic('status')}</span><span><b>حفظ حالات واتساب</b><span class="d">احفظ صور وفيديوهات الحالات بضغطة</span></span><span class="go">${ic('next')}</span></button>
   <button class="feat f-fi" data-act="tab" data-t="files"><span class="fi">${ic('folder')}</span><span><b>مدير الملفات</b><span class="d">مشغل فيديو وصوت متكامل</span></span></button>
   <button class="feat f-dl" data-act="tab" data-t="dl"><span class="fi">${ic('download')}</span><span><b>تحميل من رابط</b><span class="d">روابط مباشرة للملفات</span></span></button>
  </div>
  ${cont.length?`<div class="sec"><h2>كمّل المشاهدة</h2></div><div class="hs">${cont.map(f=>`<button class="mc" data-act="open" data-id="${f.id}">${thumbHTML(f,{play:1,prog:1,nofav:1})}<b>${esc(f.name)}</b><span>باقي ${dur(f.dur-f.pos)}</span></button>`).join('')}</div>`:''}
  <div class="sec"><h2>آخر الملفات</h2>${FILES.length?`<button data-act="tab" data-t="files">عرض الكل</button>`:''}</div>
  ${rec.length?`<div class="hs">${rec.map(f=>`<button class="mc" data-act="open" data-id="${f.id}">${thumbHTML(f,{play:1,nofav:1})}<b>${esc(f.name)}</b><span>${KAR[kind(f)]} · ${sz(f.size)}</span></button>`).join('')}</div>`:`<div class="card flat" style="margin:0 16px">${emptyHTML('folder','لسه مفيش ملفات','<p>ضيف ملفات من موبايلك أو احفظ حالات واتساب</p>',`<button class="btn" data-act="pick" data-s="local">${ic('plus')} إضافة ملفات</button>`)}</div>`}`;
}

/* ---------- selection + lists ---------- */
function itemsHTML(l,{grid,status}){
  if(grid)return `<div class="grid ${status?'':'two'}">${l.map(f=>{const on=ST.sel&&ST.sel.has(f.id);const k=kind(f);
    return `<div class="gi ${on?'on':''}" data-id="${f.id}" data-act="item">${thumbHTML(f,{play:1,nofav:0})}<span class="chk ${on?'on':''}">${ic('check')}</span>${status?`<button class="sv ${f.saved?'done':''}" data-act="save" data-id="${f.id}" aria-label="حفظ">${ic(f.saved?'check':'download')}</button>`:`<span class="nm">${esc(f.name)}</span>`}</div>`}).join('')}</div>`;
  return `<div class="rows">${l.map(f=>{const on=ST.sel&&ST.sel.has(f.id);
    return `<div class="row ${on?'on':''}" data-id="${f.id}" data-act="item"><span class="chk ${on?'on':''}">${ic('check')}</span>${thumbHTML(f,{play:1,nofav:1})}<div class="inf"><b>${esc(f.name)}</b><span>${KAR[kind(f)]} · ${sz(f.size)}${f.dur?' · '+dur(f.dur):''}${f.fav?' '+ic('star','fill'):''}</span></div><button class="more" data-act="menu" data-id="${f.id}" aria-label="خيارات">${ic('more')}</button></div>`}).join('')}</div>`;
}
function renderSel(){
  $$('.selbar').forEach(x=>x.remove());document.body.classList.toggle('selmode',!!ST.sel);
  if(!ST.sel)return;
  const n=ST.sel.size,el=document.createElement('div');el.className='selbar';
  el.innerHTML=`<button data-act="selx" aria-label="إلغاء">${ic('x')}</button><span>${n} محدد</span><button data-act="selall" aria-label="تحديد الكل">${ic('check')}</button><button data-act="selfav" aria-label="مفضلة">${ic('star')}</button><button data-act="selsave" aria-label="حفظ">${ic('download')}</button><button data-act="selshare" aria-label="مشاركة">${ic('share')}</button><button data-act="seldel" aria-label="حذف">${ic('trash')}</button>`;
  $('#app').appendChild(el);
}
function renderList(){
  const c=$('#flist');if(!c)return;
  if(cur==='status')c.innerHTML=statusList();else if(cur==='files')c.innerHTML=filesList();
  renderSel();
}

/* ---------- STATUS ---------- */
function statusItems(){return FILES.filter(f=>f.src==='status'&&(kind(f)==='image'||kind(f)==='video')&&(ST.sf==='all'||kind(f)===ST.sf))}
function statusList(){
  const l=statusItems();CTX=l.map(f=>f.id);
  if(!l.length)return FILES.some(f=>f.src==='status')?emptyHTML('status','مفيش حاجة في الفلتر ده'):emptyHTML('status','مفيش حالات محفوظة لسه','<p>اختار الحالات من موبايلك، أو شاركها من واتساب للتطبيق</p>',`<button class="btn" data-act="pick" data-s="status">${ic('plus')} اختيار الحالات</button>`);
  return `<div class="${ST.sel?'sel':''}">${itemsHTML(l,{grid:1,status:1})}</div>`;
}
function vStatus(){
  const all=FILES.filter(f=>f.src==='status'),im=all.filter(f=>kind(f)==='image').length,vi=all.filter(f=>kind(f)==='video').length;
  return barHTML('حالات واتساب','احفظ الحالات قبل ما تختفي بعد 24 ساعة',`<button class="ibtn" data-act="statushelp" aria-label="طريقة الاستخدام">${ic('info')}</button><button class="ibtn pr" data-act="pick" data-s="status" aria-label="إضافة">${ic('plus')}</button>`)+
  `<div class="wrap"><div class="card" style="background:linear-gradient(135deg,#059669,#10B981 60%,#34D399);color:#fff;border:0"><div style="display:flex;gap:12px;align-items:center"><div class="feat" style="min-height:0;padding:0;background:none;box-shadow:none;flex:none"><span class="fi">${ic('status')}</span></div><div style="flex:1"><h3>أسرع طريقة للحفظ</h3><p style="color:#fff;opacity:.9">في واتساب: افتح الحالة، اضغط مشاركة، واختار ميديا ستوديو.</p></div></div><div style="display:flex;gap:8px;margin-top:12px"><button class="btn sm" style="background:#fff;color:#047857;box-shadow:none;flex:1" data-act="pick" data-s="status">${ic('image')} اختيار من الموبايل</button><button class="btn sm" style="background:#ffffff33;box-shadow:none" data-act="statushelp">الشرح</button></div></div></div>
  <div class="chips">${[['all','الكل',all.length],['image','صور',im],['video','فيديو',vi]].map(c=>`<button class="chip ${ST.sf===c[0]?'on':''}" data-act="sf" data-v="${c[0]}">${c[1]} <small>${c[2]}</small></button>`).join('')}</div>
  <div id="flist">${statusList()}</div>`;
}

/* ---------- FILES ---------- */
function filesItems(){
  let l=FILES;
  if(ST.ff==='fav')l=l.filter(f=>f.fav);else if(ST.ff!=='all')l=l.filter(f=>kind(f)===ST.ff);
  if(ST.q){const q=ST.q.toLowerCase();l=l.filter(f=>f.name.toLowerCase().includes(q))}
  return sortFiles(l);
}
function filesList(){
  const l=filesItems();CTX=l.map(f=>f.id);
  if(!l.length)return FILES.length?emptyHTML('search','مفيش نتايج','<p>جرّب بحث أو فلتر تاني</p>'):emptyHTML('folder','مفيش ملفات لسه','<p>ضيف فيديوهات وصوتيات وصور من موبايلك</p>',`<button class="btn" data-act="pick" data-s="local">${ic('plus')} إضافة ملفات</button>`);
  return `<div class="${ST.sel?'sel':''}">${itemsHTML(l,{grid:S.layout==='grid'})}</div>`;
}
function vFiles(){
  const c=k=>k==='all'?FILES.length:k==='fav'?FILES.filter(f=>f.fav).length:FILES.filter(f=>kind(f)===k).length;
  const tot=FILES.reduce((x,f)=>x+f.size,0);
  return barHTML('ملفاتي',FILES.length?`${FILES.length} ملف · ${sz(tot)}`:'',`<button class="ibtn" data-act="layout" aria-label="العرض">${ic(S.layout==='grid'?'list':'grid')}</button><button class="ibtn" data-act="sort" aria-label="ترتيب">${ic('sort')}</button>`)+
  `<div class="wrap"><div class="field">${ic('search')}<input id="fq" placeholder="ابحث باسم الملف" value="${esc(ST.q)}" autocomplete="off"></div></div>
  <div class="chips" style="padding-top:12px">${[['all','الكل'],['video','فيديو'],['audio','صوت'],['image','صور'],['fav','المفضلة']].map(x=>`<button class="chip ${ST.ff===x[0]?'on':''}" data-act="ff" data-v="${x[0]}">${x[1]} <small>${c(x[0])}</small></button>`).join('')}</div>
  <div id="flist">${filesList()}</div>
  <button class="fab" data-act="pick" data-s="local">${ic('plus')} إضافة</button>`;
}

/* ---------- MORE ---------- */
function vMore(){
  const standalone=matchMedia('(display-mode:standalone)').matches||navigator.standalone;
  return barHTML('المزيد')+`<div class="wrap">
  <div class="card"><h3 style="margin-bottom:12px">المظهر</h3>
   <div class="seg" id="thseg">${[['light','فاتح','sun'],['dark','داكن','moon'],['system','تلقائي','phone']].map(x=>`<button class="${S.theme===x[0]?'on':''}" data-act="th" data-v="${x[0]}">${ic(x[2])}${x[1]}</button>`).join('')}</div>
   <div class="set" style="border:0;padding-bottom:0"><div class="st"><b>لون التطبيق</b></div><div class="dots">${[['blue','#2563EB'],['green','#059669'],['violet','#7C3AED'],['rose','#E11D48']].map(x=>`<button class="${S.accent===x[0]?'on':''}" style="background:${x[1]}" data-act="ac" data-v="${x[0]}" aria-label="${x[0]}"></button>`).join('')}</div></div></div>
  <div class="card"><h3>التحميل</h3>
   <div class="set"><span class="si">${ic('download')}</span><div class="st"><b>تحميلات في نفس الوقت</b><span>الباقي ينتظر في الطابور</span></div><div class="step"><button data-act="mx" data-v="-1">−</button><b>${S.maxdl}</b><button data-act="mx" data-v="1">+</button></div></div>
   <div class="set"><span class="si">${ic('phone')}</span><div class="st"><b>واي فاي فقط</b><span>ما تحمّلش بباقة الموبايل</span></div><button class="sw ${S.wifi?'on':''}" data-act="wifi" role="switch" aria-checked="${S.wifi}"></button></div></div>
  <div class="card"><h3>المساحة</h3><div class="usage"><i id="usebar" style="width:${EST?Math.max(2,EST.u/EST.q*100):2}%"></i></div><p id="usetx">${EST?`${sz(EST.u)} مستخدمة من ${sz(EST.q)} المتاحة للتطبيق`:'بحسب المساحة…'}</p>
   <div style="display:flex;gap:8px;margin-top:12px"><button class="btn tonal sm" data-act="persist">${ic('lock')} حماية الملفات من المسح</button><button class="btn danger sm" data-act="wipe">${ic('trash')} مسح كل الملفات</button></div></div>
  ${!standalone?`<div class="card"><h3>تثبيت التطبيق</h3><p>${DEF?'اضغط تثبيت وهيتضاف على شاشتك الرئيسية.':'من قايمة كروم (⋮) اختار "إضافة إلى الشاشة الرئيسية". بعدها هيظهر في قايمة المشاركة بواتساب.'}</p>${DEF?`<button class="btn sm" style="margin-top:12px" data-act="install">${ic('phone')} تثبيت</button>`:''}</div>`:''}
  <div class="card about"><div class="logo">${ic('play','fill')}</div><h3>ميديا ستوديو</h3><p>الإصدار 4.0 · مجاني بالكامل</p><p style="margin-top:10px">كل ملفاتك محفوظة على موبايلك فقط، ومفيش حاجة بتترفع لأي سيرفر. مسح بيانات المتصفح بيمسح الملفات.</p>
  <p style="margin-top:10px">مش بيدعم التحميل من يوتيوب وتيك توك وإنستجرام وفيسبوك وX وسمول لأنه بيخالف شروطهم.</p></div></div>`;
}

/* ---------- DOWNLOADS ---------- */
const BLOCK=/(^|\.)(youtube\.com|youtu\.be|googlevideo\.com|ytimg\.com|tiktok\.com|tiktokcdn\.com|tiktokv\.com|instagram\.com|instagr\.am|cdninstagram\.com|facebook\.com|fb\.watch|fb\.com|fbcdn\.net|twitter\.com|x\.com|twimg\.com|t\.co|smule\.com)$/i;
const DL={list:[],hist:LS('ms4h',[])};
const EXT={'video/mp4':'.mp4','video/webm':'.webm','video/3gpp':'.3gp','audio/mpeg':'.mp3','audio/mp4':'.m4a','audio/ogg':'.ogg','audio/wav':'.wav','audio/aac':'.aac','image/jpeg':'.jpg','image/png':'.png','image/webp':'.webp','image/gif':'.gif'};
function addHist(h){DL.hist.unshift(h);DL.hist=DL.hist.slice(0,40);localStorage.setItem('ms4h',JSON.stringify(DL.hist))}
function nameFromUrl(u){let n='';try{n=decodeURIComponent(new URL(u).pathname.split('/').pop()||'')}catch(e){}return n||'download'}
function parseLinks(txt){const out=[],bad=[];for(const raw of txt.split(/\s+/).filter(Boolean)){let u;try{u=new URL(raw)}catch(e){bad.push(raw);continue}if(!/^https?:$/.test(u.protocol)){bad.push(raw);continue}out.push(u)}return{out,bad}}
function vDl(){
  return barHTML('التحميل من رابط','للروابط المباشرة للملفات (mp4 · mp3 · صور)')+
  `<div class="wrap"><div class="card"><div class="field" style="align-items:flex-start;padding-top:2px">${ic('link')}<textarea id="dlu" class="ltr" rows="2" placeholder="https://example.com/video.mp4" style="margin-top:2px">${esc(ST.url)}</textarea></div>
   <div style="display:flex;gap:8px;margin-top:12px"><button class="btn tonal" data-act="paste">${ic('paste')} لصق</button><button class="btn" style="flex:1" data-act="analyze">${ic('search')} تحليل الرابط</button></div>
   <div id="anres">${ST.an?anHTML():''}</div></div>
   <div class="note in">${ic('info')}<span>التحميل بيحصل جوه التطبيق لو الموقع بيسمح. لو منع، هتلاقي زرار "تحميل من المتصفح".</span></div>
   <div class="note">${ic('alert')}<span>مش مدعوم: يوتيوب، تيك توك، إنستجرام، فيسبوك، X، سمول. بيخالفوا شروط استخدامهم.</span></div></div>
  <div id="dlist">${dlListHTML()}</div>`;
}
function anHTML(){
  const a=ST.an;if(a.blocked)return `<div class="note er" style="margin:12px 0 0">${ic('alert')}<span>التحميل من ${esc(a.host)} مش مدعوم لأنه بيخالف شروطه.</span></div>`;
  return `<div style="margin-top:14px"><div class="field">${ic('file')}<input id="ann" class="ltr" value="${esc(a.name)}"></div>
  <div style="display:flex;gap:8px;flex-wrap:wrap;margin:10px 0"><span class="chip" style="height:30px;font-size:12.5px">${esc(a.type||'نوع غير معروف')}</span><span class="chip" style="height:30px;font-size:12.5px">${a.size?sz(a.size):'الحجم غير معروف'}</span>${a.n>1?`<span class="chip on" style="height:30px;font-size:12.5px">${a.n} روابط</span>`:''}</div>
  ${a.cors?`<div class="note" style="margin:0 0 10px">${ic('alert')}<span>الموقع ده مش بيسمح للتطبيق يقرأ الملف مباشرة. التحميل هيتم من المتصفح.</span></div>`:''}
  <button class="btn full" data-act="startdl">${ic('download')} ${a.cors?'تحميل من المتصفح':a.n>1?'إضافة الكل للتحميل':'بدء التحميل'}</button></div>`;
}
async function analyze(){
  const {out,bad}=parseLinks($('#dlu').value);ST.url=$('#dlu').value;
  if(!out.length)return toast(bad.length?'الرابط مش صحيح':'الصق رابط الأول');
  const u=out[0];
  if(out.some(x=>BLOCK.test(x.hostname))){ST.an={blocked:1,host:out.find(x=>BLOCK.test(x.hostname)).hostname};$('#anres').innerHTML=anHTML();return}
  ST.an={urls:out.map(x=>x.href),name:nameFromUrl(u.href),type:'',size:0,cors:false,n:out.length};
  $('#anres').innerHTML=`<p style="margin-top:12px">بحلل الرابط…</p>`;
  try{const r=await fetch(u.href,{method:'HEAD'});if(r.ok){ST.an.type=(r.headers.get('content-type')||'').split(';')[0];ST.an.size=+r.headers.get('content-length')||0}else throw 0}
  catch(e){try{const r=await fetch(u.href,{headers:{Range:'bytes=0-0'}});if(r.ok||r.status===206){ST.an.type=(r.headers.get('content-type')||'').split(';')[0];const cr=r.headers.get('content-range');ST.an.size=cr?+cr.split('/')[1]||0:+r.headers.get('content-length')||0}else ST.an.cors=false}catch(e2){ST.an.cors=true}}
  if(cur==='dl'&&$('#anres'))$('#anres').innerHTML=anHTML();
}
function startFromAnalysis(){
  const a=ST.an;if(!a||a.blocked)return;
  if(S.wifi&&navigator.connection&&navigator.connection.type==='cellular')return toast('واي فاي فقط مفعّل. اتصل بالواي فاي');
  if(a.cors){const x=document.createElement('a');x.href=a.urls[0];x.download=a.name;x.target='_blank';x.rel='noopener';document.body.appendChild(x);x.click();x.remove();addHist({name:a.name,url:a.urls[0],ok:true,t:Date.now(),ext:1});toast('اتفتح في المتصفح');return}
  const nm=($('#ann')||{}).value||a.name;
  a.urls.forEach((u,i)=>addDl(u,a.urls.length>1||!nm?nameFromUrl(u):nm,i===0?a:{}));
  ST.an=null;ST.url='';$('#dlu').value='';$('#anres').innerHTML='';toast(a.urls.length>1?'اتضافت '+a.urls.length+' تحميلات':'بدأ التحميل');
}
function addDl(url,name,m={}){
  DL.list.unshift({id:uid(),url,name,type:m.type||'',total:m.size||0,got:0,status:'queued',parts:[],speed:0,ranges:false,err:''});pump();renderNav();updDl(true);
}
function pump(){
  let run=DL.list.filter(d=>d.status==='running').length;
  for(const d of DL.list.slice().reverse()){if(run>=S.maxdl)break;if(d.status==='queued'){run++;runDl(d)}}
}
async function runDl(d){
  d.status='running';d.ctrl=new AbortController();d.err='';let last=performance.now(),lastGot=d.got,ui=0;
  try{
    const h={};if(d.got>0)h.Range='bytes='+d.got+'-';
    const r=await fetch(d.url,{headers:h,signal:d.ctrl.signal});
    if(!r.ok&&r.status!==206)throw {http:r.status};
    if(d.got>0&&r.status!==206){d.parts=[];d.got=0}
    d.type=(r.headers.get('content-type')||'').split(';')[0]||d.type;
    const cl=+r.headers.get('content-length')||0;d.total=cl?(r.status===206?d.got+cl:cl):d.total;
    const rd=r.body.getReader();
    for(;;){
      const {done,value}=await rd.read();if(done)break;
      d.parts.push(value);d.got+=value.length;
      const now=performance.now();if(now-last>700){d.speed=(d.got-lastGot)/((now-last)/1000);last=now;lastGot=d.got}
      if(now-ui>250){ui=now;updDl()}
    }
    let nm=d.name;if(!/\.[a-z0-9]{2,5}$/i.test(nm)&&EXT[d.type])nm+=EXT[d.type];
    const blob=new Blob(d.parts,{type:d.type||'application/octet-stream'});d.parts=[];
    const f=new File([blob],nm,{type:d.type});
    if(kind(f)==='other'){const x=document.createElement('a');x.href=URL.createObjectURL(blob);x.download=nm;document.body.appendChild(x);x.click();x.remove()}
    else await addFiles([f],'dl');
    d.status='done';d.name=nm;d.total=blob.size;addHist({name:nm,url:d.url,ok:true,t:Date.now(),size:blob.size});toast('تم التحميل: '+nm);
  }catch(e){
    if(e&&e.name==='AbortError'){if(d.status==='running')d.status='paused'}
    else{d.status=(e instanceof TypeError)?'cors':'error';d.err=e&&e.http?'خطأ '+e.http+' من الموقع':'';if(d.status==='error')addHist({name:d.name,url:d.url,ok:false,t:Date.now()})}
  }
  renderNav();updDl(true);pump();
}
let dlT=0;function updDl(force){const n=performance.now();if(!force&&n-dlT<200)return;dlT=n;const c=$('#dlist');if(c&&cur==='dl')c.innerHTML=dlListHTML()}
function dlListHTML(){
  const L=DL.list,H=DL.hist.filter(h=>!DL.list.some(d=>d.url===h.url&&d.status==='done'));
  let h='';
  if(L.length){h+=`<div class="sec"><h2>التحميلات</h2>${L.some(d=>d.status==='done'||d.status==='error'||d.status==='cors')?`<button data-act="clrdl">مسح المنتهي</button>`:''}</div><div class="wrap">`+L.map(d=>{
    const pc=d.total?Math.min(100,d.got/d.total*100):0,st=d.status;
    const cls=st==='done'?'ok':st==='error'||st==='cors'?'er':st==='paused'?'wa':'';
    const label={queued:'في الانتظار',running:(d.speed?sz(d.speed)+'/ث · ':'')+(d.total&&d.speed?'باقي '+dur((d.total-d.got)/d.speed):'جاري التحميل'),paused:'متوقف مؤقتا',done:'اكتمل',error:d.err||'فشل التحميل',cors:'الموقع منع التحميل جوه التطبيق'}[st];
    return `<div class="dcard"><div class="h"><span class="fi ${cls}">${ic(st==='done'?'check':st==='error'||st==='cors'?'alert':st==='paused'?'pause':'download')}</span><div class="nm"><b>${esc(d.name)}</b><span>${label}</span></div></div>
    ${st==='done'||st==='error'||st==='cors'?'':`<div class="pbar ${d.total?'':'ind'}"><i style="width:${pc}%"></i></div>`}
    <div class="ft"><span>${st==='done'?sz(d.total):sz(d.got)+(d.total?' / '+sz(d.total):'')}${d.total&&st!=='done'&&st!=='error'&&st!=='cors'?' · '+Math.round(pc)+'%':''}</span><div class="bs">
    ${st==='running'?`<button data-act="dlpause" data-id="${d.id}" aria-label="إيقاف">${ic('pause','fill')}</button>`:''}
    ${st==='paused'||st==='error'?`<button data-act="dlresume" data-id="${d.id}" aria-label="استئناف">${ic('play','fill')}</button>`:''}
    ${st==='cors'?`<button data-act="dlbrowser" data-id="${d.id}" aria-label="من المتصفح">${ic('share')}</button>`:''}
    ${st==='done'?`<button data-act="tab" data-t="files" aria-label="الملفات">${ic('folder')}</button>`:''}
    <button class="rd" data-act="dlcancel" data-id="${d.id}" aria-label="إلغاء">${ic(st==='done'||st==='error'||st==='cors'?'trash':'x')}</button></div></div></div>`}).join('')+`</div>`}
  if(H.length){h+=`<div class="sec"><h2>السجل</h2><button data-act="clrhist">مسح</button></div><div class="wrap">`+H.slice(0,12).map(x=>`<div class="row"><span class="th" style="width:44px;height:44px;border-radius:14px;background:${x.ok?'var(--oks)':'var(--errs)'};color:${x.ok?'var(--ok)':'var(--err)'}">${ic(x.ok?'check':'alert')}</span><div class="inf"><b class="ltr" style="text-align:right">${esc(x.name)}</b><span>${ago(x.t)}${x.size?' · '+sz(x.size):''}${x.ext?' · من المتصفح':''}</span></div><button class="more" data-act="again" data-u="${esc(x.url)}" aria-label="تحميل تاني">${ic('refresh')}</button></div>`).join('')+`</div>`}
  if(!h)h=emptyHTML('download','مفيش تحميلات','<p>الصق رابط مباشر فوق وابدأ</p>');
  return h;
}

/* ---------- VIEWER (video + image) ---------- */
let V=null;
function openViewer(ids,i){
  if(!ids.length)return;V={ids,i,url:null,t:0,hide:false};
  const el=document.createElement('div');el.className='viewer';el.id='vw';
  el.innerHTML=`<div class="stage" id="vst"></div><div class="ui top"><button class="vb" data-act="vclose" aria-label="إغلاق">${ic('x')}</button><b id="vtt"></b><small id="vcn"></small></div><div id="vnav"></div><div class="ui bot" id="vbot"></div>`;
  pushOv(el,()=>{vStop(true);V=null;if($('#layer'))render(false)});
  pauseAudioForVideo=!AU.paused;showItem();
}
let pauseAudioForVideo=false;
function vStop(save){const v=$('#vvid');if(v){if(save)savePos(v);v.pause();v.removeAttribute('src');v.load()}if(V&&V.url){URL.revokeObjectURL(V.url);V.url=null}if(document.fullscreenElement)document.exitFullscreen().catch(()=>{});try{screen.orientation.unlock()}catch(e){}}
function savePos(v){const f=V&&byId(V.ids[V.i]);if(!f||!v||!isFinite(v.duration))return;f.pos=v.currentTime>v.duration-2?0:v.currentTime;f.dur=v.duration;f.last=Date.now();dbPut(f)}
const SPD=[1,1.25,1.5,2,0.75];
function showItem(){
  const f=byId(V.ids[V.i]);if(!f)return closeOv();
  vStop(true);const k=kind(f),url=URL.createObjectURL(f.blob);V.url=url;
  if(k==='video'&&AU&&!AU.paused)AU.pause();
  const st=$('#vst');st.innerHTML=k==='video'?`<video id="vvid" src="${url}" playsinline preload="auto" style="animation:fade .25s"></video>`:`<img src="${url}" alt="" style="animation:fade .25s">`;
  $('#vtt').textContent=f.name;$('#vcn').textContent=V.ids.length>1?iso((V.i+1)+' / '+V.ids.length):'';
  const multi=V.ids.length>1;
  $('#vnav').innerHTML=multi?`${V.i<V.ids.length-1?`<button class="vb nav-ar l" data-act="vnext" aria-label="التالي">${ic('next')}</button>`:''}${V.i>0?`<button class="vb nav-ar r" data-act="vprev" aria-label="السابق">${ic('prev')}</button>`:''}`:'';
  const tools=`<div class="vtools">
   ${f.src==='status'?`<button class="pillb sv" data-act="save" data-id="${f.id}">${ic(f.saved?'check':'download')} ${f.saved?'تم الحفظ':'حفظ'}</button>`:`<button class="pillb" data-act="save" data-id="${f.id}">${ic('download')} حفظ</button>`}
   <button class="pillb" data-act="share" data-id="${f.id}" aria-label="مشاركة">${ic('share')}</button>
   ${k==='video'?`<button class="pillb" id="vspd" data-act="vspd">1×</button>`:''}
   ${k==='video'&&document.pictureInPictureEnabled?`<button class="pillb" data-act="vpip">${ic('pip')}</button>`:''}
   ${k==='video'?`<button class="pillb" data-act="vfull">${ic('full')}</button>`:''}
   <button class="pillb" data-act="vfav" data-id="${f.id}">${ic('star',f.fav?'fill':'')}</button>
   <button class="pillb" data-act="vdel" data-id="${f.id}">${ic('trash')}</button></div>`;
  $('#vbot').innerHTML=k==='video'?`<div class="seekrow"><span id="vcur">0:00</span><input type="range" id="vseek" min="0" max="1000" value="0" aria-label="التقدم"><span id="vdur">0:00</span></div><div class="vctl"><button class="vb" data-act="vseek" data-d="-10" aria-label="رجوع 10">${s10(-1)}</button><button class="vb big" id="vpp" data-act="vpp" aria-label="تشغيل">${ic('play','fill')}</button><button class="vb" data-act="vseek" data-d="10" aria-label="تقديم 10">${s10(1)}</button></div>${tools}`:tools;
  const vw=$('#vw');vw.classList.remove('hide');
  if(k==='video'){
    const v=$('#vvid');
    v.onloadedmetadata=()=>{$('#vdur').textContent=dur(v.duration);if(f.pos>3&&f.pos<v.duration-3)v.currentTime=f.pos;f.dur=v.duration};
    v.ontimeupdate=()=>{const s=$('#vseek');if(!s)return;if(!s._d){s.value=v.currentTime/(v.duration||1)*1000;s.style.setProperty('--v',s.value/10+'%')}$('#vcur').textContent=dur(v.currentTime);if(Date.now()-V.t>4000){V.t=Date.now();savePos(v)}};
    v.onplay=()=>{$('#vpp').innerHTML=ic('pause','fill');autoHide()};v.onpause=()=>{const p=$('#vpp');if(p)p.innerHTML=ic('play','fill');$('#vw')&&$('#vw').classList.remove('hide');if(V)savePos(v)};
    v.onended=()=>{f.pos=0;dbPut(f);const nx=V.ids.slice(V.i+1).findIndex(i=>kind(byId(i))==='video');if(nx>=0){V.i+=nx+1;showItem()}};
    const s=$('#vseek');s.oninput=()=>{s._d=1;s.style.setProperty('--v',s.value/10+'%');$('#vcur').textContent=dur(s.value/1000*v.duration)};s.onchange=()=>{v.currentTime=s.value/1000*v.duration;s._d=0};
    v.play().catch(()=>{});
  }
}
let hideT;function autoHide(){clearTimeout(hideT);hideT=setTimeout(()=>{const v=$('#vvid'),w=$('#vw');if(w&&v&&!v.paused)w.classList.add('hide')},3200)}
function vMove(d){const n=V.i+d;if(n<0||n>=V.ids.length)return;V.i=n;showItem()}
function bump(side,txt){const b=document.createElement('div');b.className='bump '+side;b.textContent=txt;$('#vst').appendChild(b);setTimeout(()=>b.remove(),600)}
let tapT=0,tapX=0,tapTimer,tx0=0,ty0=0;
document.addEventListener('touchstart',e=>{if(e.target.closest('#vst')){tx0=e.touches[0].clientX;ty0=e.touches[0].clientY}},{passive:true});
document.addEventListener('touchend',e=>{if(!e.target.closest('#vst')||!V)return;const dx=e.changedTouches[0].clientX-tx0,dy=e.changedTouches[0].clientY-ty0;if(Math.abs(dx)>70&&Math.abs(dy)<60){vMove(dx>0?1:-1);tapT=0}},{passive:true});
function stageTap(e){
  const v=$('#vvid'),now=Date.now(),r=$('#vst').getBoundingClientRect(),x=e.clientX-r.left;
  if(v&&now-tapT<300&&Math.abs(x-tapX)<80){clearTimeout(tapTimer);const right=x>r.width/2;v.currentTime=Math.max(0,Math.min(v.duration,v.currentTime+(right?10:-10)));bump(right?'r':'l',right?'+10':'−10');tapT=0;return}
  tapT=now;tapX=x;clearTimeout(tapTimer);tapTimer=setTimeout(()=>{const w=$('#vw');if(!w)return;w.classList.toggle('hide');if(!w.classList.contains('hide'))autoHide()},260);
}

/* ---------- AUDIO ---------- */
const AU=$('#au');
const Q={ids:[],i:-1,shuffle:false,repeat:'off',url:null};
function playAudio(id,ids){
  if(!ids.includes(id))ids=[id];Q.ids=ids.slice();Q.i=Q.ids.indexOf(id);loadAudio(true);
}
function loadAudio(play){
  const f=byId(Q.ids[Q.i]);if(!f)return stopAudio();
  if(Q.url)URL.revokeObjectURL(Q.url);Q.url=URL.createObjectURL(f.blob);AU.src=Q.url;
  if(play)AU.play().catch(()=>{});
  document.body.classList.add('hasmini');renderMini();syncAudio();
  if('mediaSession' in navigator){
    navigator.mediaSession.metadata=new MediaMetadata({title:f.name.replace(/\.[^.]+$/,''),artist:'ميديا ستوديو',artwork:[{src:'icon-512.png',sizes:'512x512',type:'image/png'}]});
    const h=(a,fn)=>{try{navigator.mediaSession.setActionHandler(a,fn)}catch(e){}};
    h('play',()=>AU.play());h('pause',()=>AU.pause());h('nexttrack',()=>aNext());h('previoustrack',()=>aPrev());
    h('seekbackward',()=>AU.currentTime-=10);h('seekforward',()=>AU.currentTime+=10);
    h('seekto',e=>{AU.currentTime=e.seekTime});
  }
}
function stopAudio(){AU.pause();AU.removeAttribute('src');if(Q.url){URL.revokeObjectURL(Q.url);Q.url=null}Q.ids=[];Q.i=-1;document.body.classList.remove('hasmini');renderMini();if($('#apl'))closeOv()}
function aNext(auto){
  if(!Q.ids.length)return;
  if(Q.shuffle&&Q.ids.length>1){let n;do{n=Math.floor(Math.random()*Q.ids.length)}while(n===Q.i);Q.i=n}
  else if(Q.i<Q.ids.length-1)Q.i++;
  else if(Q.repeat==='all')Q.i=0;
  else if(auto){AU.pause();syncAudio();return}else return;
  loadAudio(true);
}
function aPrev(){if(AU.currentTime>3){AU.currentTime=0;return}if(Q.i>0){Q.i--;loadAudio(true)}else AU.currentTime=0}
AU.onended=()=>{if(Q.repeat==='one'){AU.currentTime=0;AU.play()}else aNext(true)};
AU.onplay=AU.onpause=AU.onloadedmetadata=()=>syncAudio();
AU.ontimeupdate=()=>syncAudio(true);
function renderMini(){
  const m=$('#mini'),f=Q.i>=0&&byId(Q.ids[Q.i]);
  if(!f){m.hidden=true;m.innerHTML='';return}
  m.hidden=false;
  m.innerHTML=`<div class="art" data-act="aopen">${ic('music')}</div><div class="t" data-act="aopen"><b>${esc(f.name.replace(/\.[^.]+$/,''))}</b><span id="mst">${iso((Q.i+1)+' / '+Q.ids.length)}</span></div><div class="m3"><button data-act="aprev" aria-label="السابق">${ic('skipp','fill')}</button><button class="pp" data-act="appp" id="mpp" aria-label="تشغيل">${ic(AU.paused?'play':'pause','fill')}</button><button data-act="anext" aria-label="التالي">${ic('skipn','fill')}</button></div><button data-act="astop" aria-label="إغلاق">${ic('x')}</button><div class="bp"><i id="mbar"></i></div>`;
}
function syncAudio(tick){
  const pct=AU.duration?AU.currentTime/AU.duration*100:0;
  const b=$('#mbar');if(b)b.style.width=pct+'%';
  const mp=$('#mpp');if(mp&&!tick)mp.innerHTML=ic(AU.paused?'play':'pause','fill');
  const a=$('#apl');if(!a)return;
  a.classList.toggle('pl',!AU.paused);
  const s=$('#aseek');if(s&&!s._d){s.value=pct*10;s.style.setProperty('--v',pct+'%')}
  $('#acur').textContent=dur(AU.currentTime);$('#adur').textContent=dur(AU.duration);
  if(!tick){const ap=$('#app2');if(ap)ap.innerHTML=ic(AU.paused?'play':'pause','fill');const f=byId(Q.ids[Q.i]);if(f){$('#atit').textContent=f.name.replace(/\.[^.]+$/,'');$('#ameta').textContent=iso((Q.i+1)+' / '+Q.ids.length)+' · '+sz(f.size)}
    $('#ash').classList.toggle('on',Q.shuffle);$('#arp').classList.toggle('on',Q.repeat!=='off');$('#arp').innerHTML=ic('repeat')+(Q.repeat==='one'?'<b style="font-size:10px;position:absolute;margin-top:-2px">1</b>':'');$('#aspd').textContent=AU.playbackRate+'×'}
}
function openAudio(){
  if(Q.i<0)return;const el=document.createElement('div');el.className='apl';el.id='apl';
  el.innerHTML=`<div class="tb"><button class="ibtn" data-act="aclose" aria-label="تصغير">${ic('down')}</button><span>يتم التشغيل الآن</span><span style="width:42px"></span></div>
  <div class="cover">${ic('music')}</div><h2 id="atit"></h2><div class="meta" id="ameta"></div>
  <div class="seekrow"><span id="acur">0:00</span><input type="range" id="aseek" min="0" max="1000" value="0" aria-label="التقدم"><span id="adur">0:00</span></div>
  <div class="vctl"><button class="vb" id="ash" data-act="ashuf" aria-label="عشوائي">${ic('shuffle')}</button><button class="vb" data-act="aprev" aria-label="السابق">${ic('skipp','fill')}</button><button class="vb big" id="app2" data-act="appp" aria-label="تشغيل">${ic('play','fill')}</button><button class="vb" data-act="anext" aria-label="التالي">${ic('skipn','fill')}</button><button class="vb" id="arp" data-act="arep" style="position:relative" aria-label="تكرار">${ic('repeat')}</button></div>
  <div class="vctl"><button class="vb" data-act="aseekd" data-d="-10" aria-label="رجوع 10">${s10(-1)}</button><button class="vb spd" id="aspd" data-act="aspd">1×</button><button class="vb" data-act="aseekd" data-d="10" aria-label="تقديم 10">${s10(1)}</button></div>`;
  pushOv(el);const s=$('#aseek');s.oninput=()=>{s._d=1;s.style.setProperty('--v',s.value/10+'%');$('#acur').textContent=dur(s.value/1000*AU.duration)};s.onchange=()=>{AU.currentTime=s.value/1000*AU.duration;s._d=0};syncAudio();
}

/* ---------- file actions ---------- */
function saveToPhone(f){
  const a=document.createElement('a');a.href=URL.createObjectURL(f.blob);a.download=f.name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),20000);
  if(!f.saved){f.saved=true;dbPut(f)}toast('بدأ الحفظ في تنزيلات الموبايل');
}
async function shareFiles(fs){
  try{const files=fs.map(f=>new File([f.blob],f.name,{type:f.type}));if(navigator.canShare&&navigator.canShare({files}))await navigator.share({files});else toast('المشاركة مش مدعومة هنا. استخدم حفظ')}catch(e){}
}
async function delFiles(fs){
  const ok=await dialog({title:fs.length>1?`حذف ${fs.length} ملفات؟`:'حذف الملف؟',msg:fs.length>1?'مش هتقدر ترجعهم تاني.':fs[0].name,ok:'حذف',danger:1});if(!ok)return false;
  for(const f of fs){await dbDel(f.id);dropThumb(f.id);if(Q.ids[Q.i]===f.id)stopAudio()}
  await refresh();return true;
}
async function renameFile(f){const n=await dialog({title:'إعادة تسمية',input:f.name,ok:'حفظ'});if(n&&n!==f.name){f.name=n;await dbPut(f);render(false)}}
function fileMenu(f){
  const k=kind(f);
  sheet(`<div class="sh-t">${thumbHTML(f,{nofav:1})}<div style="min-width:0"><b>${esc(f.name)}</b><span>${KAR[k]} · ${sz(f.size)}${f.dur?' · '+dur(f.dur):''}</span></div></div>
  <button class="act" data-m="open">${ic('play')} ${k==='image'?'عرض':'تشغيل'}</button>
  <button class="act" data-m="fav">${ic('star',f.fav?'fill':'')} ${f.fav?'إزالة من المفضلة':'إضافة للمفضلة'}</button>
  <button class="act" data-m="save">${ic('download')} حفظ على الموبايل</button>
  <button class="act" data-m="share">${ic('share')} مشاركة</button>
  <button class="act" data-m="ren">${ic('edit')} إعادة تسمية</button>
  <button class="act" data-m="sel">${ic('check')} تحديد</button>
  <button class="act dg" data-m="del">${ic('trash')} حذف</button>`,sh=>{
    sh.onclick=async e=>{const b=e.target.closest('[data-m]');if(!b)return;const m=b.dataset.m;closeOv();await new Promise(r=>setTimeout(r,60));
      if(m==='open')openCtx(f,CTX);else if(m==='fav'){f.fav=!f.fav;await dbPut(f);render(false)}else if(m==='save')saveToPhone(f);else if(m==='share')shareFiles([f]);else if(m==='ren')renameFile(f);else if(m==='sel'){ST.sel=new Set([f.id]);renderList()}else if(m==='del'){if(await delFiles([f]))render(false)}};
  });
}

/* ---------- event handling ---------- */
let DEF=null;
addEventListener('beforeinstallprompt',e=>{e.preventDefault();DEF=e;if(cur==='home'||cur==='more')render(false)});
addEventListener('appinstalled',()=>{DEF=null;toast('تم التثبيت');render(false)});
let lpT,lpFired=false;
document.addEventListener('pointerdown',e=>{
  const it=e.target.closest('[data-act="item"]');if(!it||e.target.closest('button'))return;lpFired=false;clearTimeout(lpT);
  lpT=setTimeout(()=>{lpFired=true;const id=+it.dataset.id;if(!ST.sel){ST.sel=new Set([id]);renderList();navigator.vibrate&&navigator.vibrate(15)}},480);
});
['pointerup','pointercancel','pointermove','scroll'].forEach(ev=>document.addEventListener(ev,()=>clearTimeout(lpT),{passive:true}));
document.addEventListener('contextmenu',e=>{if(e.target.closest('[data-act="item"]'))e.preventDefault()});
function selFiles(){return[...(ST.sel||[])].map(byId).filter(Boolean)}
const A={
  tab:(d)=>go(d.t),
  theme(){S.theme=document.body.classList.contains('dark')?'light':'dark';saveS();render(false)},
  install(){if(!DEF)return toast('من قايمة كروم اختار إضافة إلى الشاشة الرئيسية');DEF.prompt();DEF.userChoice.finally(()=>{DEF=null;render(false)})},
  pick:d=>pick(d.s),
  open(d){const f=byId(d.id);if(f)openCtx(f,CTX.length?CTX:FILES.map(x=>x.id))},
  async item(d,e){
    if(lpFired){lpFired=false;return}const f=byId(d.id);if(!f)return;
    if(ST.sel){ST.sel.has(f.id)?ST.sel.delete(f.id):ST.sel.add(f.id);if(!ST.sel.size)ST.sel=null;renderList();return}
    openCtx(f,CTX);
  },
  menu(d){const f=byId(d.id);if(f)fileMenu(f)},
  save(d,e){e.stopPropagation&&e.stopPropagation();const f=byId(d.id);if(f){saveToPhone(f);if(V){const b=e.target.closest('.pillb');if(b)b.innerHTML=ic('check')+' تم الحفظ'}else renderList()}},
  share(d){const f=byId(d.id);if(f)shareFiles([f])},
  sf:d=>{ST.sf=d.v;ST.sel=null;render(false)},ff:d=>{ST.ff=d.v;ST.sel=null;render(false)},
  layout(){S.layout=S.layout==='grid'?'list':'grid';saveS();render(false)},
  sort(){sheet(`<h3>ترتيب الملفات</h3>${[['new','الأحدث أولا'],['old','الأقدم أولا'],['name','الاسم'],['size','الحجم (الأكبر أولا)']].map(x=>`<button class="act" data-v="${x[0]}">${ic(S.sort===x[0]?'check':'sort')} ${x[1]}</button>`).join('')}`,sh=>sh.onclick=e=>{const b=e.target.closest('[data-v]');if(!b)return;S.sort=b.dataset.v;saveS();closeOv();setTimeout(()=>render(false),60)})},
  statushelp(){sheet(`<h3>إزاي تحفظ حالات واتساب</h3><div class="note in" style="margin-bottom:10px">${ic('info')}<span>متصفح الموبايل مش بيقدر يقرا مجلد حالات واتساب لوحده. فيه طريقتين مضمونين:</span></div><b style="margin:0 4px">الطريقة الأولى: مشاركة (الأسهل)</b><ol class="steps"><li>ثبّت التطبيق على الشاشة الرئيسية.</li><li>افتح الحالة في واتساب واضغط مشاركة أو ⋮.</li><li>اختار ميديا ستوديو، والحالة تتحفظ هنا.</li></ol><b style="margin:0 4px">الطريقة الثانية: اختيار يدوي</b><ol class="steps"><li>اضغط زرار + في صفحة الحالات.</li><li>افتح مجلد <span class="ltr">Android/media/com.whatsapp/WhatsApp/Media/.Statuses</span>.</li><li>اختار الحالات اللي عايزها.</li></ol><button class="btn full" style="margin-top:6px" data-act="closeov">فهمت</button>`)},
  closeov:()=>closeOv(),
  selx(){ST.sel=null;renderList()},
  selall(){const ids=CTX.slice();ST.sel=(ST.sel&&ST.sel.size===ids.length)?null:new Set(ids);renderList()},
  async selfav(){const fs=selFiles(),all=fs.every(f=>f.fav);for(const f of fs){f.fav=!all;await dbPut(f)}ST.sel=null;toast(all?'اتشالت من المفضلة':'اتضافت للمفضلة');render(false)},
  async selsave(){const fs=selFiles();for(const f of fs){saveToPhone(f);await new Promise(r=>setTimeout(r,350))}toast('بدأ حفظ '+fs.length+' ملف');ST.sel=null;render(false)},
  selshare(){shareFiles(selFiles())},
  async seldel(){const fs=selFiles();if(await delFiles(fs)){ST.sel=null;render(false)}},
  /* downloads */
  async paste(){try{const t=await navigator.clipboard.readText();$('#dlu').value=t;ST.url=t;analyze()}catch(e){toast('اللصق مش متاح، الصق بإيدك')}},
  analyze:()=>analyze(),startdl:()=>startFromAnalysis(),
  dlpause(d){const x=DL.list.find(i=>i.id===d.id);if(x){x.status='paused';x.ctrl&&x.ctrl.abort()}},
  dlresume(d){const x=DL.list.find(i=>i.id===d.id);if(x){x.status='queued';pump();renderNav();updDl(true)}},
  dlcancel(d){const x=DL.list.find(i=>i.id===d.id);if(x){if(x.ctrl&&x.status==='running'){x.status='cancel';x.ctrl.abort()}DL.list=DL.list.filter(i=>i!==x);updDl(true);renderNav();pump()}},
  dlbrowser(d){const x=DL.list.find(i=>i.id===d.id);if(x){const a=document.createElement('a');a.href=x.url;a.download=x.name;a.target='_blank';a.rel='noopener';document.body.appendChild(a);a.click();a.remove()}},
  clrdl(){DL.list=DL.list.filter(d=>d.status==='running'||d.status==='queued'||d.status==='paused');updDl(true);renderNav()},
  clrhist(){DL.hist=[];localStorage.removeItem('ms4h');updDl(true)},
  again(d){ST.url=d.u;go('dl')},
  /* settings */
  th(d){S.theme=d.v;saveS();render(false)},ac(d){S.accent=d.v;saveS();render(false)},
  mx(d){S.maxdl=Math.max(1,Math.min(5,S.maxdl+ +d.v));saveS();render(false);pump()},
  wifi(){S.wifi=!S.wifi;saveS();render(false)},
  async persist(){const ok=navigator.storage&&navigator.storage.persist&&await navigator.storage.persist();toast(ok?'الملفات محمية من المسح التلقائي':'المتصفح رفض. ثبّت التطبيق وجرب تاني')},
  async wipe(){if(await dialog({title:'مسح كل الملفات؟',msg:'هتتمسح كل الملفات والحالات من التطبيق. مش هتقدر ترجعها.',ok:'مسح الكل',danger:1})){stopAudio();await dbClear();TH.forEach(u=>URL.revokeObjectURL(u));TH.clear();await refresh();render(false);toast('تم المسح')}},
  /* viewer */
  vclose:()=>closeOv(),vnext:()=>vMove(1),vprev:()=>vMove(-1),
  vpp(){const v=$('#vvid');v&&(v.paused?v.play():v.pause())},
  vseek(d){const v=$('#vvid');if(v){v.currentTime=Math.max(0,Math.min(v.duration,v.currentTime+ +d.d));bump(+d.d>0?'r':'l',(+d.d>0?'+':'−')+'10')}},
  vspd(){const v=$('#vvid');if(!v)return;const i=(SPD.indexOf(v.playbackRate)+1)%SPD.length;v.playbackRate=SPD[i];$('#vspd').textContent=SPD[i]+'×'},
  vpip(){const v=$('#vvid');if(v)v.requestPictureInPicture().catch(()=>toast('الوضع ده مش مدعوم'))},
  async vfull(){const w=$('#vw');try{if(document.fullscreenElement){await document.exitFullscreen();screen.orientation.unlock()}else{await w.requestFullscreen();const v=$('#vvid');if(v&&v.videoWidth>v.videoHeight)await screen.orientation.lock('landscape')}}catch(e){}},
  vfav(d){const f=byId(d.id);if(f){f.fav=!f.fav;dbPut(f);const b=$('[data-act=vfav]');if(b)b.innerHTML=ic('star',f.fav?'fill':'')}},
  async vdel(d){const f=byId(d.id);if(!f)return;if(await delFiles([f])){const i=V.ids.indexOf(f.id);V.ids.splice(i,1);if(!V.ids.length)closeOv();else{V.i=Math.min(V.i,V.ids.length-1);showItem()}}},
  /* audio */
  aopen:()=>openAudio(),aclose:()=>closeOv(),appp(){AU.paused?AU.play():AU.pause()},anext:()=>aNext(),aprev:()=>aPrev(),astop:()=>stopAudio(),
  ashuf(){Q.shuffle=!Q.shuffle;syncAudio()},arep(){Q.repeat={off:'all',all:'one',one:'off'}[Q.repeat];syncAudio()},
  aseekd(d){AU.currentTime=Math.max(0,Math.min(AU.duration||0,AU.currentTime+ +d.d))},
  aspd(){const l=[1,1.25,1.5,2,0.75];AU.playbackRate=l[(l.indexOf(AU.playbackRate)+1)%l.length];syncAudio()}
};
document.addEventListener('click',e=>{
  if(e.target.closest('#vst')&&V){stageTap(e);return}
  const t=e.target.closest('[data-act]');if(!t)return;
  const fn=A[t.dataset.act];if(fn){if(t.dataset.act==='item'&&e.target.closest('button'))return;fn(t.dataset,e)}
});
document.addEventListener('input',e=>{
  if(e.target.id==='fq'){ST.q=e.target.value;renderList()}
  if(e.target.id==='hq'){}
});
document.addEventListener('keydown',e=>{
  if(e.target.id==='hq'&&e.key==='Enter'){ST.q=e.target.value;ST.ff='all';go('files')}
  if(e.target.id==='dlu'&&e.key==='Enter'){e.preventDefault();analyze()}
});
function afterRender(t){
  if(t==='more'||t==='home'){if(navigator.storage&&navigator.storage.estimate)navigator.storage.estimate().then(r=>{EST={u:r.usage,q:r.quota};const b=$('#usebar');if(b){b.style.width=Math.max(2,Math.min(100,r.usage/r.quota*100))+'%';$('#usetx').textContent=sz(r.usage)+' مستخدمة من '+sz(r.quota)+' المتاحة للتطبيق'}})}
}

/* ---------- boot ---------- */
(async()=>{
  applyTheme();
  try{DB=await openDB();await refresh()}catch(e){toast('التخزين مش متاح في المتصفح ده')}
  const q=new URLSearchParams(location.search);
  if(q.get('shared')){
    if(q.get('u')){ST.url=q.get('u');location.hash='dl';setTimeout(()=>{if($('#dlu'))analyze()},300)}
    else if(q.get('shared')==='files'){location.hash='status';toast('تم حفظ الحالة في التطبيق')}
    history.replaceState(null,'',location.pathname+location.hash);
  }
  render();processThumbs();
  if('serviceWorker' in navigator)navigator.serviceWorker.register('sw.js',{updateViaCache:'none'}).catch(()=>{});
  if(navigator.storage&&navigator.storage.persist)navigator.storage.persist();
})();
