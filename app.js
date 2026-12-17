{
const $=i=>document.getElementById(i);
const KEY='mulgun.staff.v1',MSG='택배왔습니다.';
const base=new URL('.',location.href).href;
let staff=[],srcInfo='',worker=null,stream=null,lastText='';
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

function load(){try{const d=JSON.parse(localStorage.getItem(KEY)||'null');if(d&&Array.isArray(d.staff)){staff=d.staff;srcInfo=d.src||''}}catch(e){}}
function save(){try{localStorage.setItem(KEY,JSON.stringify({staff,src:srcInfo}))}catch(e){}}

function render(){
  const has=staff.length>0;
  $('setup').classList.toggle('hide',has);
  for(const id of['scan','manual','conf'])$(id).classList.toggle('hide',!has);
  $('cnt').textContent=has?`연락망 ${staff.length}명`:'';
  $('cnt2').textContent=staff.length;$('src').textContent=srcInfo;
  $('list').innerHTML=staff.map(e=>`<tr><td>${esc(e.n)}</td><td>${esc(e.r||'')}</td><td>${esc(e.p)}</td></tr>`).join('');
  if(has)startCam();
}

/* ---------- PDF ---------- */
async function readPdf(file,msgEl){
  msgEl.textContent='연락망을 읽는 중…';
  try{
    pdfjsLib.GlobalWorkerOptions.workerSrc=base+'vendor/pdf.worker.min.js';
    const doc=await pdfjsLib.getDocument({data:new Uint8Array(await file.arrayBuffer())}).promise;
    let all=[];
    for(let p=1;p<=doc.numPages;p++){const tc=await (await doc.getPage(p)).getTextContent();all=all.concat(parseItems(tc.items))}
    const seen=new Set();all=all.filter(e=>!seen.has(e.n+e.p)&&seen.add(e.n+e.p));
    if(!all.length){msgEl.textContent='이 PDF에서 이름과 휴대폰 번호를 찾지 못했습니다. 글자가 들어 있는 PDF인지 확인해 주세요.';return}
    staff=all;const d=new Date();srcInfo=`${file.name} · ${d.getFullYear()}.${d.getMonth()+1}.${d.getDate()} 불러옴`;save();
    msgEl.textContent=`${all.length}명을 불러왔습니다.`;render();
  }catch(e){msgEl.textContent='PDF를 읽지 못했습니다: '+e.message}
}
$('pdf').addEventListener('change',e=>e.target.files[0]&&readPdf(e.target.files[0],$('pdfMsg')));
$('pdf2').addEventListener('change',e=>e.target.files[0]&&readPdf(e.target.files[0],$('src')));
$('clr').onclick=()=>$('clrAsk').classList.remove('hide');
$('clrNo').onclick=()=>$('clrAsk').classList.add('hide');
$('clrYes').onclick=()=>{staff=[];srcInfo='';try{localStorage.removeItem(KEY)}catch(e){}$('clrAsk').classList.add('hide');$('out').classList.add('hide');render()};

/* ---------- camera ---------- */
async function startCam(){
  if(stream||!navigator.mediaDevices?.getUserMedia)return;
  try{
    stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'},width:{ideal:1920},height:{ideal:1440}},audio:false});
    const v=$('vid');v.srcObject=stream;await v.play();
    v.classList.remove('hide');$('box').classList.remove('hide');$('hint').classList.remove('hide');
    $('shot').classList.add('hide');$('pre').classList.add('hide');$('read').classList.remove('hide');$('again').classList.add('hide');
  }catch(e){stream=null}
}
$('read').onclick=()=>{
  const v=$('vid');if(!v.videoWidth)return;
  // crop the dashed box (inset 30% 8%) from what the user sees (object-fit:cover)
  const cw=v.clientWidth,ch=v.clientHeight,s=Math.max(cw/v.videoWidth,ch/v.videoHeight);
  const ox=(v.videoWidth*s-cw)/2,oy=(v.videoHeight*s-ch)/2;
  const bx=(cw*.08+ox)/s,by=(ch*.30+oy)/s,bw=cw*.84/s,bh=ch*.40/s;
  const c=document.createElement('canvas');c.width=bw;c.height=bh;c.getContext('2d').drawImage(v,bx,by,bw,bh,0,0,bw,bh);
  ocr(c);
};

/* ---------- photo ---------- */
function onPhoto(e){
  const f=e.target.files[0];if(!f)return;e.target.value='';
  const url=URL.createObjectURL(f),img=new Image();
  img.onload=()=>{const p=$('pre');p.src=url;p.classList.remove('hide');$('shot').classList.add('hide');$('vid').classList.add('hide');$('box').classList.add('hide');$('hint').classList.add('hide');ocr(img)};
  img.onerror=()=>stat('사진을 열지 못했습니다.');img.src=url;
}
$('photo').addEventListener('change',onPhoto);$('album').addEventListener('change',onPhoto);

function prep(src){ // scale + grayscale + stretch contrast
  const w0=src.naturalWidth||src.width,h0=src.naturalHeight||src.height,k=Math.min(1,2000/Math.max(w0,h0)),sc=w0*k<900?Math.min(2,900/(w0*k)):1;
  const w=Math.round(w0*k*sc),h=Math.round(h0*k*sc),c=document.createElement('canvas');c.width=w;c.height=h;
  const x=c.getContext('2d',{willReadFrequently:true});x.drawImage(src,0,0,w,h);
  const d=x.getImageData(0,0,w,h),a=d.data;let lo=255,hi=0;const g=new Uint8ClampedArray(w*h);
  for(let i=0,j=0;i<a.length;i+=4,j++){const v=a[i]*.299+a[i+1]*.587+a[i+2]*.114;g[j]=v;if(v<lo)lo=v;if(v>hi)hi=v}
  const r=255/Math.max(1,hi-lo);for(let i=0,j=0;i<a.length;i+=4,j++){const v=(g[j]-lo)*r;a[i]=a[i+1]=a[i+2]=v}
  x.putImageData(d,0,0);return c;
}
const stat=t=>$('stat').textContent=t;
function bar(p){$('prog').style.display=p==null?'none':'block';$('prog').firstChild.style.width=Math.round((p||0)*100)+'%'}

async function getWorker(){
  if(worker)return worker;
  stat('글자 인식기를 준비하는 중… (처음 한 번만 조금 걸립니다)');
  const data=await fetchLang();
  worker=await Tesseract.createWorker([{code:'kor',data}],1,{
    workerPath:base+'vendor/worker.min.js',corePath:base+'vendor/',workerBlobURL:false,
    logger:m=>{if(m.status==='recognizing text'){bar(m.progress);stat(`글자 읽는 중 ${Math.round(m.progress*100)}%`)}else if(/load/.test(m.status||'')){bar(m.progress||0);stat('글자 인식기를 준비하는 중… '+Math.round((m.progress||0)*100)+'%')}}
  });
  await worker.setParameters({tessedit_pageseg_mode:'11',preserve_interword_spaces:'1'}).catch(()=>{});
  return worker;
}
async function fetchLang(){ // Korean model, stored as base64 text beside the page
  const r=await fetch(base+'lang/kor.traineddata.gz.b64.txt');if(!r.ok)throw Error('한국어 글자 데이터를 받지 못했습니다 ('+r.status+')');
  const rd=r.body.getReader(),parts=[];let got=0;const total=2096448;
  for(;;){const {done,value}=await rd.read();if(done)break;parts.push(value);got+=value.length;bar(Math.min(1,got/total));stat(`글자 인식기 받는 중 ${(got/1048576).toFixed(1)} MB / 2.0 MB`)}
  const b64=new TextDecoder().decode(await new Blob(parts).arrayBuffer()),bin=atob(b64),u=new Uint8Array(bin.length);
  for(let i=0;i<bin.length;i++)u[i]=bin.charCodeAt(i);return u;
}
let busy=false;
async function ocr(src){
  if(busy)return;busy=true;$('read').disabled=true;bar(0);
  try{
    const w=await getWorker(),c=prep(src);
    const r1=await w.recognize(c);
    let text=r1.data.text;
    // second pass in block mode if nothing found (different layout analysis)
    if(!Mulgun.findMatches(text,staff).list.length){await w.setParameters({tessedit_pageseg_mode:'6'});const r2=await w.recognize(c);text+='\n'+r2.data.text;await w.setParameters({tessedit_pageseg_mode:'11'})}
    lastText=text.replace(/\n{2,}/g,'\n').trim();$('txt').value=lastText;
    stat('');show(lastText,'label');
  }catch(e){stat('글자 인식에 실패했습니다: '+(e.message||e)+'. 아래 직접 찾기를 써 주세요.');worker=null}
  finally{busy=false;$('read').disabled=false;bar(null)}
}

/* ---------- results ---------- */
function digits(p){return p.replace(/\D/g,'')}
function smsHref(p){return `sms:${digits(p)}?&body=${encodeURIComponent(MSG)}`}
function actions(e){return `<div class="row" style="margin-top:10px"><a class="btn" href="${smsHref(e.p)}">문자 보내기</a><a class="btn ghost" href="tel:${digits(e.p)}">전화 걸기</a></div><button class="ghost" style="margin-top:10px" data-copy="${esc(e.p)}">번호 복사</button>`}
function show(text,from){
  const {list}=Mulgun.findMatches(text,staff);
  $('out').classList.remove('hide');
  if(!list.length){$('outT').textContent='받는 분';$('res').innerHTML=`<p class="none">연락망에서 맞는 사람을 찾지 못했습니다.</p><p class="mut">${from==='label'?'라벨이 잘 보이게 다시 찍거나, 아래 직접 찾기에 이름 일부나 번호 4자리를 입력해 보세요.':'다른 글자로 다시 찾아 보세요.'}</p>`;return}
  const top=list[0],sure=list.length===1||top.score-list[1].score>=40;
  $('outT').textContent=sure?'받는 분':`후보 ${list.length}명`;
  let h='';
  if(sure){h=`<div class="hit"><div class="nm">${esc(top.n)}${top.r?`<span class="tag">${esc(top.r)}</span>`:''}</div><div class="ph"><a href="tel:${digits(top.p)}">${esc(top.p)}</a></div>${actions(top)}</div>`;
    if(list.length>1)h+=`<p class="mut" style="margin-top:12px">다른 후보</p>`+list.slice(1).map(cand).join('')}
  else{h=`<p class="mut">한 사람으로 좁혀지지 않았습니다. 가능성이 높은 순서입니다.</p>`+list.map(cand).join('')}
  $('res').innerHTML=h;$('out').scrollIntoView({behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'auto':'smooth',block:'start'});
}
function cand(e){return `<div class="cand"><div><b>${esc(e.n)}</b>${e.r?`<span class="tag">${esc(e.r)}</span>`:''}<br><a href="tel:${digits(e.p)}" style="color:inherit;font-weight:600">${esc(e.p)}</a></div><a class="btn" href="${smsHref(e.p)}">문자</a></div>`}
$('res').addEventListener('click',async ev=>{const b=ev.target.closest('[data-copy]');if(!b)return;try{await navigator.clipboard.writeText(b.dataset.copy);b.textContent='복사했습니다'}catch(e){b.textContent=b.dataset.copy}});

let qt;$('q').addEventListener('input',()=>{clearTimeout(qt);qt=setTimeout(()=>{const v=$('q').value.trim();if(v)show(v,'manual')},250)});
$('re').onclick=()=>show($('txt').value,'label');

load();render();
try{if('serviceWorker' in navigator&&(location.protocol==='https:'||location.hostname==='localhost')&&!location.hostname.endsWith('claude.ai')&&!location.hostname.includes('claudeusercontent'))navigator.serviceWorker.register('sw.js').catch(()=>{})}catch(e){}
}
