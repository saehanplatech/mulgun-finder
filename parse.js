// shared parser (same code goes into the page)
function parseItems(items){
  const RANK=/^(회장|사장|부사장|전무|상무|이사|부장|차장|과장|대리|주임|사원|영양사|팀장|반장|책임|대표|공장장|연구소장|연구부소장|지원본부장|본부장)$/;
  const PH=/(01[016789])[-. ]?(\d{3,4})[-. ]?(\d{4})/;
  const it=items.map(i=>({s:i.str.trim(),x:i.transform[4],y:i.transform[5],w:i.width})).filter(i=>i.s);
  const out=[],seen=new Set();
  for(const p of it){const m=p.s.match(PH);if(!m)continue;
    const phone=m[1]+'-'+m[2]+'-'+m[3];
    // candidates to the left on same row (allow name inside same item: "지수진 부장 010-..")
    let name='',rank='';
    const inl=p.s.replace(PH,'').replace(/[:：]/g,' ').trim();
    const row=it.filter(q=>q!==p&&Math.abs(q.y-p.y)<3&&q.x<p.x&&p.x-q.x<170).sort((a,b)=>b.x-a.x);
    const toks=(inl?inl.split(/\s+/).reverse():[]).concat(row.map(q=>q.s));
    const words=[];for(const t of toks)for(const w of t.split(/[\s:：]+/).reverse())if(w)words.push(w);
    for(let i=0;i<words.length-1;i++)if(/^[가-힣]$/.test(words[i])&&/^[가-힣]$/.test(words[i+1])){words.splice(i,2,words[i+1]+words[i]);}
    for(const w0 of words){const w=w0.replace(/[()]/g,'').replace(/\s+/g,'');
      if(/^\d|^-$|층/.test(w))continue;
      if(RANK.test(w)||/반장$|OP$|_|\.P$/.test(w)){if(!rank&&!name)rank=w;else if(name&&!rank)rank=w;continue;}
      if(/^[가-힣]{2,4}$/.test(w)&&!name){name=w;continue;}
      if(name){if(!rank&&w.length<8)rank=w;break;}
      if(/[A-Za-z가-힣]/.test(w)&&!name)break;
    }
    if(!name)continue;
    const k=name+phone;if(seen.has(k))continue;seen.add(k);
    out.push({n:name,p:phone,r:rank});
  }
  return out;
}
if(typeof module!=='undefined')module.exports=parseItems;
