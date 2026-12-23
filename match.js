// 물건찾기 matcher: OCR text -> candidate staff
(function(g){
const MASK=/[*＊xX×●○◯◎◆■□oO○ㅇ#?]/;
function digitsOf(p){return p.replace(/\D/g,'')}
// phone fragments: 010-1234-5678, 010-****-5678, 010 1234 ****, also 4-digit groups
function phonePatterns(t){
  const s=t.replace(/[–—~_]/g,'-');
  const out=[];
  // last block may be cut short when masked ("010-1234-**"), so pad masks to 4
  const re=/0\s*1\s*[016789][\s\-.)~]*([0-9*＊xX×●○oO#?]{3,4})[\s\-.~]*([0-9]{4}|[0-9*＊xX×●○oO#?]{4}|[*＊xX×●#?]{1,3}(?![0-9]))/g;
  let m;while((m=re.exec(s))){const mid=norm(m[1]),last=norm(m[2]).padEnd(4,'?');out.push({mid,last})}
  return out;
}
function norm(x){return x.replace(/[oO]/g,c=>c).split('').map(c=>/\d/.test(c)?c:'?').join('')}
function blockScore(pat,real){ // pat may contain ? ; returns {known,ok,miss}
  if(pat.length!==real.length)return null;let known=0,miss=0;
  for(let i=0;i<pat.length;i++){if(pat[i]==='?')continue;known++;if(pat[i]!==real[i])miss++}
  return {known,miss};
}
function phoneScore(pats,phone){
  const d=digitsOf(phone),real={mid:d.slice(3,-4),last:d.slice(-4)};let best=0;
  for(const p of pats){const a=blockScore(p.mid,real.mid),b=blockScore(p.last,real.last);
    if(!a||!b)continue;const known=a.known+b.known,miss=a.miss+b.miss;if(!known)continue;
    if(miss>1||(miss===1&&known<7))continue; // allow one OCR slip on near-complete numbers
    const sc=known*12-miss*20;if(sc>best)best=sc}
  return best; // 8 digits known = 96
}
function nameTokens(t){
  const s=t.replace(/([가-힣])\s?[oO0Ｏ](?=\s?[가-힣])/g,'$1?').replace(/[*＊xX×●○◯◎◆■□ㅇ#?]/g,'?');
  const toks=s.match(/[가-힣?]{2,5}/g)||[];
  // also spaced single chars like "홍 길 동" / "홍 * 동"
  const sp=s.match(/[가-힣?](?:\s[가-힣?]){1,3}/g)||[];
  return [...new Set(toks.concat(sp.map(x=>x.replace(/\s/g,''))).filter(x=>/[가-힣]/.test(x)&&!/^\?+$/.test(x)))];
}
function nameScore(toks,name){
  let best=0;
  for(const t of toks){let sc=0;
    if(t===name)sc=100;
    else if(t.length===name.length&&t.includes('?')){let k=0,ok=true;for(let i=0;i<t.length;i++){if(t[i]==='?')continue;if(t[i]!==name[i]){ok=false;break}k++}
      if(ok&&k>=1)sc=k>=2?80:45}
    else if(t.length===name.length-1&&t.length>=2){ // one char missing
      for(let i=0;i<name.length;i++)if(name.slice(0,i)+name.slice(i+1)===t){sc=i===0?55:65;break}}
    else if(t.length>name.length&&t.includes(name)&&name.length>=3)sc=90; // stuck to neighbours e.g. 홍길동님
    else if(t.length===name.length&&name.length>=3){let d=0;for(let i=0;i<t.length;i++)if(t[i]!==name[i])d++;if(d===1&&t[0]===name[0])sc=40}
    if(sc>best)best=sc}
  return best;
}
function lastDigitsQuery(t){ // manual: "1234" or "5678"
  const q=t.replace(/\s/g,'');return /^\d{4}$/.test(q)?q:null}
function findMatches(text,staff){
  const pats=phonePatterns(text),toks=nameTokens(text),four=lastDigitsQuery(text);
  const res=[];
  for(const e of staff){
    let ps=phoneScore(pats,e.p),ns=nameScore(toks,e.n);
    if(four){const d=digitsOf(e.p);if(d.endsWith(four))ps=Math.max(ps,60);else if(d.slice(3,7)===four||d.slice(3,-4)===four)ps=Math.max(ps,50)}
    const total=ps+ns+(ps>0&&ns>0?20:0);
    if(total>=40)res.push({...e,score:total,ps,ns});
  }
  res.sort((a,b)=>b.score-a.score);
  // when one strong hit exists, drop weak name-only noise (e.g. '홍길둥' -> 홍길동)
  const list=res.length?res.filter((x,i)=>i===0||x.score>=Math.max(60,res[0].score*.5)):res;
  return {list:list.slice(0,8),pats,toks};
}
g.Mulgun={findMatches,phonePatterns,nameTokens};
if(typeof module!=='undefined')module.exports=g.Mulgun;
})(typeof window!=='undefined'?window:globalThis);
