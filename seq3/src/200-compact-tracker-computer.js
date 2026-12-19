/* ---------- compact tracker (computer) ----------
   (v486) the tracker is a view that can be made more than once (trkView): the idea screen has one, and the studio's tracker
   shows a second one as its "simple" mode (piece 256zs, through DUO.trk). Each view has its own bar / follow state; all of
   them read and write the same things (S.pats, the Starter's edit layer), so an edit in one shows in the other. */
const TRK={on:(()=>{try{return localStorage.getItem('blonda.duo.trk')!=='0'}catch(e){return true}})(),bar:0,fol:true,key:'',row:-1};
const TRKV=[];
const nName=n=>STX_NN[((n%12)+12)%12]+(Math.floor(n/12)-1);
const DAB=['BD','SD','CP','HH','OH','PC'];
function trkView(root,vis,T){const V={root,vis,st:T,box:root.querySelector('.d-tr'),head:root.querySelector('.d-tc')},trkBox=V.box;
  V.head.innerHTML='<span></span>'+DR.map((i,k)=>`<span style="--c:${DC[i]}" title="${TRACKS[i].name}"><i></i>${DAB[k]}</span>`).join('')+[['ack','ackord'],['sub','sub'],['klo','topp']].map(([l,n])=>`<span style="--c:${LC[l]}"><i></i>${n}</span>`).join('');
  root.querySelector('[data-fol]').onclick=()=>{T.fol=!T.fol;trkPaint1(V,true)};
  root.querySelectorAll('[data-bar]').forEach(b=>b.onclick=()=>{T.bar=+b.dataset.bar;T.fol=false;trkPaint1(V,true)});
  /* click a drum cell = on/off, shift- or right-click = accent */
  trkBox.addEventListener('pointerdown',e=>{const c=e.target.closest('.dc');if(!c)return;e.preventDefault();const i=+c.dataset.i,st=+c.dataset.s,cell=S.pats[S.pat][i][st];if(!cell)return;
  push();const acc=e.shiftKey||e.button===2;cell.v=acc?(cell.v===2?1:2):(cell.v?0:1);if(cell.v&&cell.n==null)cell.n=defN((TRACKS[i]||{}).id);initAudio();ctx.resume();commit();trkPaint(true)});
  trkBox.addEventListener('contextmenu',e=>{if(e.target.closest('.dc,.sc'))e.preventDefault()});
  trkEdit(trkBox);TRKV.push(V);return V}
const trkVis=()=>TRK.on&&DUO.open&&getComputedStyle($d('.d-trk')).display!=='none';
function trkSet(on){TRK.on=on;try{localStorage.setItem('blonda.duo.trk',on?'1':'0')}catch(e){globalThis.__el&&globalThis.__el(e)}el.classList.toggle('trk',on);TRK.key='';draw();trkPaint(true)}
el.classList.toggle('trk',TRK.on);
$d('[data-trk]').onclick=()=>trkSet(!TRK.on);
/* rows: what the Starter plays in each step of the current bar (the plan is 64 steps: 4 bars), the drums loop their pattern */
function trkPaint(force){for(const V of TRKV){try{trkPaint1(V,force)}catch(e){globalThis.__el&&globalThis.__el(e)}}}
function trkPaint1(V,force){if(!V.vis())return;const TRK=V.st,trkBox=V.box,pat=S.pats[S.pat],P=stx(),g=hG(),gb=g>=0?((g%64)+64)%64:-1;
  if(TRK.fol&&gb>=0)TRK.bar=gb>>4;
  let pl=null;try{pl=stxPlanCached()}catch(e){globalThis.__el&&globalThis.__el(e)}
  const key=[TRK.bar,TRK.fol,JSON.stringify(pat.slice(0,6).map(r=>r.map(c=>c.v).join(''))),S.mute.slice(0,6).join(''),P.on,P.lay.ack,P.lay.sub,P.lay.klo,pl?pl.steps.length+':'+(pl.ch||[]).map(c=>c.name).join(',')+':'+pl.steps.map(e=>e?((e.klo&&e.klo.n)||'')+'/'+((e.sub&&e.sub.n)||''):'').join(','):'',P.root].join('|');   /* (v486) the notes too, so a change made somewhere else shows */
  if(force||key!==TRK.key){TRK.key=key;let h='';
    /* the Starter's held notes: a step inside a note shows a thin line */
    const held={ack:new Array(64).fill(0),sub:new Array(64).fill(0),klo:new Array(64).fill(0)};
    if(pl&&P.on)for(let q=0;q<64;q++){const ev=pl.steps[q];if(!ev)continue;['ack','sub','klo'].forEach(l=>{if(ev[l]&&P.lay[l])for(let k=1;k<(ev[l].l||1)&&q+k<64;k++)held[l][q+k]=1})}
    for(let r=0;r<16;r++){const q=TRK.bar*16+r;h+=`<div class="d-r" data-q="${q}"><b>${(q).toString(16).toUpperCase().padStart(2,'0')}</b>`;
      DR.forEach(i=>{const row=pat[i],c=row[q%row.length]||{v:0},mu=S.mute[i]?' k-mu':'';h+=`<span class="dc${c.v===2?' k-ac':c.v?' k-on':''}${mu}" data-i="${i}" data-s="${q%row.length}" style="--c:${DC[i]}">${c.v===2?'X':c.v?'x':'·'}</span>`});
      const ev=pl&&P.on?pl.steps[q]:null;
      const cellS=(l,txt)=>`<span class="sc ${txt?'k-st':held[l][q]?'k-hd':''}" data-l="${l}" data-q="${q}" style="--c:${LC[l]}">${txt||(held[l][q]?'│':'·')}</span>`;
      h+=cellS('ack',ev&&ev.ack&&P.lay.ack?((pl.ch[ev.ci]||{}).name||'♪'):'');
      h+=cellS('sub',ev&&ev.sub&&P.lay.sub?nName(ev.sub.n):'');
      h+=cellS('klo',ev&&ev.klo&&P.lay.klo?nName(ev.klo.n):'');
      h+='</div>'}
    trkBox.innerHTML=h;TRK.row=-1;
    V.root.querySelectorAll('[data-bar]').forEach(b=>b.classList.toggle('on',+b.dataset.bar===TRK.bar));V.root.querySelector('[data-fol]').classList.toggle('on',TRK.fol)}
  V.root.querySelectorAll('[data-bar]').forEach(b=>b.classList.toggle('pl',gb>=0&&(gb>>4)===+b.dataset.bar));
  const row=gb>=0&&(gb>>4)===TRK.bar?gb&15:-1;if(row!==TRK.row){const o=trkBox.children[TRK.row];if(o)o.classList.remove('pl');const n=trkBox.children[row];if(n)n.classList.add('pl');TRK.row=row}}
trkView($d('.d-trk'),trkVis,TRK);DUO.trk={view:trkView,paint:trkPaint};
