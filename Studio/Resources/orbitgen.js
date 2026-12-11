/* GENERERAD av tools/studio_orbit.py ur seq3/src/233b-dunk-drum-machine.js och 122 (euclid) – ändra inte här. */
var S = {};
function euclid(k,n,r){const a=[];for(let i=0;i<n;i++)a.push(k>0&&((i*k)%n)<k?1:0);if(!r)return a;const m=((r%n)+n)%n;return a.slice(n-m).concat(a.slice(0,n-m))}
  const MAP=['kick','snare','clap','hat','ohat','perc','tom','rim'];
  const WAVES=['sine','triangle','sawtooth'],WN=['SINE','TRI','SAW'],MN=['DECAY','SINE','NOISE'],FT=['lowpass','bandpass','highpass'],FN=['LP','BP','HP'],EN=['EXP','LIN','CLAP'];
  const P0={name:'init',wave:0,freq:60,atk:0,dcy:300,mod:0,rate:50,amt:0,nf:0,nfreq:2000,q:.7071,st:0,ne:0,natk:0,ndcy:50,mix:50,dist:0,eqf:1000,eqg:0,lvl:0,pan:0,ov:0,nv:0,mv:0,ck:0,sub:0,crush:0};
  const RNG={wave:[0,2],freq:[20,20000],atk:[0,10000],dcy:[1,20000],mod:[0,2],rate:[.01,20000],amt:[-96,96],nf:[0,2],nfreq:[20,20000],q:[.1,8000],st:[0,1],ne:[0,2],natk:[0,10000],ndcy:[1,20000],mix:[0,100],dist:[0,100],eqf:[20,20000],eqg:[-40,40],lvl:[-60,12],pan:[-100,100],ov:[0,200],nv:[0,200],mv:[0,200],ck:[0,4],sub:[0,1],crush:[0,1]};
  const fix=o=>{const p=Object.assign({},P0);if(o&&typeof o==='object'){for(const k in P0){if(k==='name'){if(typeof o.name==='string')p.name=o.name.slice(0,24);continue}const v=+o[k];if(isFinite(v))p[k]=Math.max(RNG[k][0],Math.min(RNG[k][1],v))}}return p};

  /* ---------------- the kits (our own sounds) ---------------- */
  const B={
    kick:{name:'Kick',wave:0,freq:50,dcy:480,mod:0,rate:45,amt:28,nf:0,nfreq:1600,q:.7,ne:0,ndcy:10,mix:90,dist:22,eqf:80,eqg:3,lvl:0},
    snare:{name:'Snare',wave:1,freq:190,dcy:120,mod:0,rate:18,amt:8,nf:1,nfreq:2600,q:.8,ne:0,ndcy:170,mix:40,dist:15,eqf:5000,eqg:3,lvl:3},
    clap:{name:'Clap',wave:0,freq:900,dcy:8,mod:0,rate:5,amt:0,nf:1,nfreq:1250,q:1.5,ne:2,ndcy:220,mix:3,dist:10,eqf:2400,eqg:2,lvl:2},
    hat:{name:'Hat',wave:2,freq:7800,dcy:16,mod:1,rate:2900,amt:30,nf:2,nfreq:8000,q:1.1,st:1,ne:0,ndcy:38,mix:20,dist:5,eqf:11000,eqg:3,lvl:-6,ck:1},
    ohat:{name:'Open hat',wave:2,freq:7800,dcy:90,mod:1,rate:2900,amt:30,nf:2,nfreq:8000,q:1.1,st:1,ne:0,ndcy:320,mix:20,dist:5,eqf:11000,eqg:3,lvl:-7,ck:1},
    perc:{name:'Perc',wave:1,freq:620,dcy:110,mod:0,rate:25,amt:12,nf:1,nfreq:3000,q:4,ne:0,ndcy:25,mix:82,dist:8,eqf:1200,eqg:2,lvl:0},
    tom:{name:'Tom',wave:0,freq:110,dcy:360,mod:0,rate:70,amt:12,nf:0,nfreq:900,q:.7,ne:0,ndcy:35,mix:88,dist:12,eqf:200,eqg:2,lvl:-3},
    rim:{name:'Rim',wave:1,freq:1700,dcy:20,mod:0,rate:4,amt:7,nf:1,nfreq:4800,q:3,ne:0,ndcy:16,mix:60,dist:22,eqf:3000,eqg:2,lvl:1}};
  const kit=(name,fat,o)=>({name,fat,p:MAP.map(k=>fix(Object.assign({},B[k],o[k]||{})))});
  const KITS=[
    kit('Orbit',.35,{kick:{sub:.2}}),   /* (v359) the start kit is called Orbit, like the module (it was Dunk, read as the module's name) */
    kit('Tonal',.1,{kick:{freq:56,dcy:300,amt:22,rate:30,dist:8},snare:{freq:220,mix:60,nfreq:1800,ndcy:120,dist:6},clap:{nfreq:1600,ndcy:180},
      hat:{wave:0,freq:4200,mod:1,rate:1310,amt:48,mix:60,nfreq:9000,ndcy:26,lvl:-8},ohat:{wave:0,freq:4200,mod:1,rate:1310,amt:48,mix:60,nfreq:9000,dcy:160,ndcy:220,lvl:-9},
      perc:{name:'Pluck',wave:0,freq:820,mod:0,rate:12,amt:24,dcy:70,mix:95,dist:2},tom:{name:'Tone',wave:1,freq:160,dcy:260,amt:7},rim:{wave:0,freq:2400,dcy:30,mod:2,rate:900,amt:4,mix:80}}),
    kit('Grit',.7,{kick:{dist:70,dcy:600,crush:.25,eqf:120,eqg:5},snare:{nf:2,nfreq:1500,dist:60,crush:.2},clap:{dist:50,crush:.3},hat:{crush:.5,dist:30},ohat:{crush:.5,dist:30},
      perc:{wave:2,freq:300,dist:60,crush:.35,name:'Metal'},tom:{dist:50,crush:.2},rim:{crush:.6,dist:40}}),
    kit('Deep',.2,{kick:{freq:45,dcy:650,amt:18,rate:60,dist:6,eqf:60,eqg:4,sub:.35},snare:{freq:200,nf:0,nfreq:6000,ndcy:140,mix:30,dist:4,eqg:0},clap:{ndcy:300,nfreq:1100,lvl:-2},
      hat:{wave:0,mod:0,amt:0,mix:4,nfreq:9000,ndcy:30,lvl:-9},ohat:{wave:0,mod:0,amt:0,mix:4,nfreq:9000,ndcy:260,lvl:-10},
      perc:{name:'Conga',wave:0,freq:330,amt:6,rate:20,dcy:180,mix:97,dist:3},tom:{wave:0,freq:140,dcy:300},rim:{name:'Clave',wave:0,freq:2500,dcy:25,mix:96,amt:2}}),
    kit('Electro',.4,{kick:{wave:1,freq:55,dcy:420,amt:36,rate:25,dist:30},snare:{freq:240,nf:2,nfreq:2200,dist:20},
      hat:{mod:2,rate:6000,amt:24},ohat:{mod:2,rate:6000,amt:24},perc:{name:'Cowbell',wave:2,freq:560,mod:1,rate:270,amt:7,nf:1,nfreq:800,q:3,dcy:180,mix:92},
      tom:{wave:1,freq:120,amt:16,rate:40}}),
    kit('Boom',.5,{kick:{name:'808',freq:42,dcy:1600,amt:12,rate:90,dist:35,sub:.4,eqf:50,eqg:4,ndcy:6,lvl:-4},snare:{freq:210,ndcy:130,nfreq:3200,dist:25},clap:{ndcy:350,lvl:0},
      hat:{dcy:10,ndcy:22},ohat:{ndcy:240},perc:{wave:0,freq:700,dcy:90,amt:18,rate:10,mix:96,name:'Pluck'},tom:{name:'808 tom',freq:80,dcy:900,amt:9,rate:80,mix:98},rim:{dist:30}}),
    kit('Glass',.15,{kick:{freq:70,dcy:180,amt:40,rate:15,dist:10},snare:{wave:0,freq:330,mod:2,rate:40,amt:12,nfreq:6000,q:6,mix:45},clap:{nfreq:3000,q:3},
      hat:{wave:0,freq:10000,mod:1,rate:7000,amt:60,mix:50,ndcy:20},ohat:{wave:0,freq:10000,mod:1,rate:7000,amt:60,mix:50,dcy:200,ndcy:200},
      perc:{name:'Bell',wave:0,freq:1500,mod:1,rate:2200,amt:30,dcy:260,mix:98,dist:0},tom:{wave:0,freq:280,amt:18},rim:{wave:0,freq:3200,dcy:12}}),
    kit('Psy',.45,{kick:{freq:52,dcy:260,amt:34,rate:22,dist:35,eqf:1200,eqg:4},snare:{nfreq:3200,ndcy:110,mix:25},clap:{ndcy:140},
      hat:{wave:0,mod:0,amt:0,mix:2,nfreq:10000,ndcy:20},ohat:{wave:0,mod:0,amt:0,mix:2,nfreq:10000,ndcy:160},perc:{name:'Zap',wave:2,freq:1100,mod:0,rate:8,amt:30,dcy:60,crush:.2},tom:{freq:150,amt:20,rate:30}}),
    kit('Lo-Fi',.3,{kick:{crush:.45,nf:0,dist:20},snare:{crush:.5,nf:0,nfreq:4500},clap:{crush:.5,nf:0,nfreq:2000,q:1},hat:{crush:.6,nf:1,nfreq:7000},ohat:{crush:.6,nf:1,nfreq:7000},
      perc:{crush:.5},tom:{crush:.45},rim:{crush:.55}}),
    kit('Micro',.1,{kick:{freq:60,dcy:150,amt:20,rate:12,dist:12},snare:{dcy:60,ndcy:70,nfreq:4200,mix:30},clap:{ndcy:110,nfreq:2200},
      hat:{dcy:6,ndcy:9,nfreq:11000,lvl:-5},ohat:{dcy:30,ndcy:90,nfreq:11000},perc:{name:'Tick',wave:0,freq:1800,dcy:15,amt:14,rate:3,mix:90},tom:{freq:190,dcy:120},rim:{dcy:10,ndcy:8}})];

  /* ---------------- grooves (our own) ---------------- */
  const GROOVES=[
    ['Four floor',{kick:'X...x...X...x...',clap:'....x.......x...',hat:'x.x.x.x.x.x.x.x.',ohat:'..x...x...x...x.'}],
    ['Minimal',{kick:'X...x...X...x..x',clap:'....x.......x...',hat:'..x...x...x...x.',perc:'...x..x....x..x.',rim:'.x.....x..x.....'}],
    ['Breaks',{kick:'X.....x...x.....',snare:'....X.......X...',hat:'x.x.x.x.x.x.x.x.',ohat:'.......x........',tom:'..........x..x..'}],
    ['Electro',{kick:'X.....X...x.....',snare:'....X.......X...',hat:'X.x.X.x.X.x.X.x.',perc:'......x.......x.'}],
    ['Psy',{kick:'X...X...X...X...',clap:'....x.......x...',hat:'..x...x...x...x.',perc:'.x.x...x.x.x...x'}],
    ['Trap',{kick:'X......x..x.....',snare:'........X.......',hat:'xxxxxxxxXxxxXxXx',ohat:'..............x.',tom:'...........x....'}],
    ['Shuffle',{kick:'X...x...X...x...',clap:'....x.......x...',hat:'..x...x...x...x.',perc:'..x..x..x..x.x..',rim:'...x.......x....'}],
    ['Broken',{kick:'X..x....x.x.....',snare:'....X..x....X...',hat:'x.xxx.x.x.xxx.x.',perc:'..x.......x...x.'}],
    ['Dub',{kick:'X...x...X...x...',clap:'....x.......x...',hat:'..x...x...x...x.',perc:'...x..x....x....',rim:'......x.......x.'}],
    ['Tom roll',{kick:'X...x...X...x...',snare:'....X.......X...',hat:'x.x.x.x.x.x.x.x.',tom:'x..x..x.xx.x.xxx'}]];
  const st=()=>{if(!S.dunk||typeof S.dunk!=='object'||!Array.isArray(S.dunk.p)||S.dunk.p.length!==8){const k=KITS[0];S.dunk={kit:k.name,fat:k.fat,p:k.p.map(fix),on:false,prev:{},sel:0}}if(S.dunk.kit==='Dunk')S.dunk.kit='Orbit';
    const d=S.dunk;if(!d.p.every(x=>x&&typeof x==='object'))d.p=d.p.map(fix);if(!(d.sel>=0&&d.sel<8))d.sel=0;if(!d.prev||typeof d.prev!=='object')d.prev={};if(!isFinite(+d.fat))d.fat=.3;return d};
  const ost=()=>{let o=S.orb;if(!o||typeof o!=='object'||!Array.isArray(o.r)||o.r.length!==8)o=S.orb={r:MAP.map(()=>({s:Array(16).fill(0),l:16,rot:0})),lc:20,lv:1,mu:0,v:'c',sty:0,fe:0};
    for(let c=0;c<8;c++){let R=o.r[c];if(!R||typeof R!=='object')R=o.r[c]={};if(!Array.isArray(R.s))R.s=[];for(let k=0;k<16;k++)R.s[k]=Math.max(0,Math.min(2,R.s[k]|0));R.s.length=16;
      R.l=Math.max(1,Math.min(16,(R.l|0)||16));R.rot=R.rot|0}
    o.lc=Math.max(20,Math.min(2000,+o.lc||20));o.lv=Math.max(0,Math.min(1.5,o.lv==null||!isFinite(+o.lv)?1:+o.lv));o.mu=o.mu?1:0;o.v=o.v==='e'?'e':'c';o.sty=Math.max(0,o.sty|0);return o};
  const STYLES=[...GROOVES.map(g=>g[0]),'Euclid'];
  const rr=()=>Math.random(),pk=a=>a[Math.floor(rr()*a.length)%a.length],clp=(v,a,b)=>Math.max(a,Math.min(b,v));
  function putE(R,k,L,rot){R.s.fill(0);R.l=L;R.rot=rot;euclid(k,L,rot).forEach((v,q)=>R.s[q]=v)}
  const ROLE=[[0],[1,2],[2,1],[3,5,7,4],[4,3],[5,7,6,3],[6,5],[7,5,3]];
  const rowOf=(g,c)=>{const t=GROOVES[g][1][MAP[c]];if(!t)return null;const r=new Array(16).fill(0);for(let q=0;q<16;q++)r[q]=t[q]==='X'?2:t[q]==='x'?1:0;return r};
  const DENS=[.45,.3,.3,.85,.4,.5,.4,.4];   /* the most a ring is allowed to fill, by role */
  function genPattern(si){const o=ost();
    if(si<GROOVES.length){const wild=.04+rr()*.08;
      MAP.forEach((id,c)=>{const R=o.r[c];let A=rowOf(si,c);let B=null;for(let t=0;t<6&&!B;t++)B=rowOf(Math.floor(rr()*GROOVES.length),pk(ROLE[c]));
        if(!B)B=new Array(16).fill(0);if(!A)A=c>4&&rr()<.4?new Array(16).fill(0):B;
        const pa=c===0||c===1||c===2?.7:.5,row=new Array(16).fill(0);
        for(let beat=0;beat<4;beat++){const P=rr()<pa?A:B;for(let q=beat*4;q<beat*4+4;q++)row[q]=P[q]}   /* crossover, beat by beat */
        const back=(c===1||c===2)&&(A[4]||A[12]);
        for(let q=0;q<16;q++){if(c===0&&q%4===0&&A[q])continue;if(back&&(q===4||q===12))continue;
          if(rr()<wild*(c===3?1.4:1))row[q]=row[q]?0:(rr()<.15?2:1)}   /* mutation: flip */
        if(rr()<.25){const q=Math.floor(rr()*16),d=rr()<.5?1:-1,q2=(q+d+16)%16;if(row[q]&&!row[q2]&&!(c===0&&q%4===0)){row[q2]=row[q];row[q]=0}}   /* a hit moves a step */
        for(let q=0;q<16;q++)if(row[q])row[q]=(c===0&&q%8===0)||rr()<(q%4===0?.3:.08)?2:1;   /* accents */
        let n=row.filter(Boolean).length;const mx=Math.max(1,Math.round(16*DENS[c]));while(n>mx){const q=Math.floor(rr()*16);if(row[q]&&!(c===0&&q===0)&&!(back&&(q===4||q===12))){row[q]=0;n--}}
        let L=16;if(c>2&&rr()<(c>4?.3:.12))L=pk([12,10,14,7,9,11,13,15,6]);   /* now and then a ring that phases against the bar */
        R.l=L;R.rot=0;for(let q=0;q<16;q++)R.s[q]=q<L?row[q]:0});
      const K=o.r[0];if(!K.s.slice(0,K.l).some(x=>x)){K.s[0]=2}if(rr()<.85&&!K.s[0])K.s[0]=2;
      if(o.r.filter(R=>R.s.some(x=>x)).length<3){const R=o.r[3];R.l=16;for(let q=2;q<16;q+=4)R.s[q]=1}}
    else{const D=[[[4,16],[3,16],[5,16],[5,16]],[[2,16],[3,16]],[[2,16],[3,16],[1,16]],[[8,16],[6,16],[11,16],[7,12],[9,16],[5,8]],[[4,16],[2,16],[3,16],[3,10]],[[3,8],[5,12],[4,10],[5,7],[3,16],[7,15],[4,9]],[[1,16],[2,12],[3,10],[2,7],[3,13]],[[2,8],[3,7],[5,13],[4,11],[2,9],[5,14]]];
      MAP.forEach((id,c)=>{const R=o.r[c],[k,L]=pk(D[c]),rot=c===0?0:c===1||c===2?4%L:c===4?2:Math.floor(rr()*L);putE(R,k,L,rot);
        for(let q=0;q<L;q++)if(R.s[q]&&rr()<.18)R.s[q]=2;if(c===0&&R.s[0])R.s[0]=2;if(c>4&&rr()<.25)R.s.fill(0)})}}
  /* a made-up kit name, two invented words (as Patternarium names its patterns) */
  const SYL=['ka','lo','ver','dun','pal','ize','cre','ness','tor','mi','sa','bri','gon','ul','zen','rak','oto','fa','lum','dex','ar','qui','bel','nox'];
  const word=()=>{let w='';const n=2+(rr()<.4?1:0);for(let i=0;i<n;i++)w+=pk(SYL);return w[0].toUpperCase()+w.slice(1)};
  const GRP=[['wave','freq','atk','dcy','sub'],['mod','rate','amt'],['nf','nfreq','q','st','ne','natk','ndcy'],['mix','dist','eqf','eqg','crush']];
  function genSound(){const d=st(),J=(v,oc)=>v*Math.pow(2,(rr()*2-1)*oc),ka=pk(KITS),kb=pk(KITS),wild=.5+rr()*.8;
    d.kit=(word()+' '+word()).slice(0,24);d.fat=clp(((+ka.fat||.3)+(+kb.fat||.3))/2+(rr()-.5)*.35,0,.8);d.fill=null;d.trim=0;
    d.p=MAP.map((id,c)=>{let pa=ka.p[c],pb=kb.p[c];
      if(c>4&&rr()<.3){const oc=pk(ROLE[c].slice(1).concat([1,3]));pb=pk(KITS).p[oc]}   /* perc, tom, rim can borrow a voice from another role */
      const p=fix(pa),lv=(pa.lvl+pb.lvl)/2,d0=(pa.dist+pb.dist)/2;
      GRP.forEach(g=>{if(rr()<.5)g.forEach(k=>p[k]=pb[k])});   /* crossover by groups, so a patch stays a whole sound */
      const big=c===0||c===6;
      p.freq=J(p.freq,(big?.3:.6)*wild);p.dcy=J(p.dcy,.8*wild);p.nfreq=J(p.nfreq,.8*wild);p.ndcy=J(p.ndcy,.8*wild);
      p.rate=J(p.rate,.9*wild);p.q=clp(J(p.q,.9*wild),.3,12);p.amt=clp(p.amt*(.4+rr()*1.4),-96,96);
      p.dist=clp(p.dist+(rr()-.5)*40*wild,0,80);p.mix=clp(p.mix+(rr()-.5)*40*wild,0,100);p.eqf=J(p.eqf,.6*wild);p.eqg=clp(p.eqg+(rr()-.5)*6,-12,12);
      if(rr()<.2*wild)p.wave=Math.floor(rr()*3);if(c>0&&rr()<.15*wild)p.mod=Math.floor(rr()*3);if(c>0&&rr()<.18*wild)p.nf=Math.floor(rr()*3);if(c>0&&rr()<.12*wild)p.ne=Math.floor(rr()*3);if(c>0&&rr()<.12)p.st=p.st?0:1;
      if(c===0){p.freq=clp(p.freq,32,95);p.dcy=clp(p.dcy,90,1800);p.mix=clp(p.mix,60,100);p.mod=pa.mod;p.sub=clp(rr()*.45,0,1)}
      if(c===3||c===4){p.nfreq=clp(p.nfreq,2500,16000);p.ck=1;if(c===3)p.dcy=Math.min(p.dcy,80),p.ndcy=Math.min(p.ndcy,90)}
      if(c===6)p.freq=clp(p.freq,50,500);
      p.crush=rr()<.15?clp(rr()*.4,0,1):(rr()<.5?pa.crush:0);
      p.lvl=clp(lv-Math.max(0,p.dist-d0)*.08+(rr()-.5)*2,-30,6);p.name=(pa.name||'').slice(0,24);
      return fix(p)})}
function studioOrbit(json, what, sty) {
  S = JSON.parse(json); st(); var o = ost();
  if (what !== 's') { o.sty = sty; genPattern(sty); }
  if (what !== 'p') genSound();
  return JSON.stringify({orb: S.orb, dunk: S.dunk});
}
function studioOrbitInfo() { return JSON.stringify({styles: STYLES, map: MAP}); }
