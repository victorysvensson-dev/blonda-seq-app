/* ================= (v534) MODULAR FX – the worklet part: Split (lanes with their own effects) and the ensemble effects =================
   Victory: "mer att saker kan påverka varandra, mer ihop kopplat, och mer att ett singel ljud kan bli en hel grime bass ensamble
   med rätt fx kedja" (inspiration: Exo Audio Strukt, Phase Fiasco KAZU / Tape Fiasco / Annulus, Neutone Terra).
   This text is added to the rack's worklet source (212 BFX_SRC + BFX_MOD), so every effect here runs in the same processor as the
   others ('blonda-fx', one node per effect) and uses its building blocks (DL with Hermite reads, SVF, EQF, syncHz). The C++ rack
   (Core bfx.cpp) has the same effects, line for line, so the app's engine plays what the page plays.
   - unison: up to eight copies of the sound, each pitch-shifted a few cents (a two-tap delay-line shifter with a triangle
     crossfade, so the jumps are never heard), spread over the stereo field, with a slow random drift; an octave down and an
     octave up voice can be added. One sound → an ensemble.
   - harmony: three voices at set intervals (−24…+24 semitones) with their own level, panned left / right / centre.
   - formant: three band-passes on a vowel table (a e i o u), morphed by a knob and an LFO (free or in time): a bass that talks.
   - fold: a shaper with five curves (soft, hard, fold, rectify, asym) – antiderivative anti-aliasing (first order), so heavy
     drive stays clean without oversampling; bias, tone, output.
   - ott: three-band upward and downward compression (crossovers 88 Hz and 2.5 kHz, Linkwitz-Riley as the DJ EQ).
   - split: the signal is divided into lanes – 3 bands (two crossovers), transient / body, mid / side, or parallel – and every
     lane runs its own little chain (up to four effects from the worklet's list), then they are added with a level per lane.
     The lanes' effects come with the node's first values (p.__lanes) and their knob values arrive as p.__sub (213 sends them),
     so no change to the processor class is needed. A sub effect is run exactly as the processor runs an effect: knobs glide,
     bypass crossfades, the same mix laws.
   Real-time safe: every buffer is made in init / the constructor. ================= */
const BFX_MOD='\n('+function(){
  const TAUm=Math.PI*2;
  /* a two-tap pitch shifter on a shared delay line: ph runs 0..1, the taps sit half a window apart, triangle weights add to 1 */
  const shiftRd=(d,ph,W)=>{const p2=ph+.5>=1?ph-.5:ph+.5;return d.rd(3+ph*W)*(1-Math.abs(2*ph-1))+d.rd(3+p2*W)*(1-Math.abs(2*p2-1))};
  const xs=s=>{s^=s<<13;s>>>=0;s^=s>>>17;s^=s<<5;return s>>>0};
  FX.unison={law:'lin',init(){this.d=new DL(SR*.2);this.ph=new Float64Array(10);for(let v=0;v<10;v++)this.ph[v]=(v*.37)%1;this.dr=new Float64Array(8);this.dv=new Float64Array(8);this.rs=77777;this.rv=new Float64Array(10);this.pg=new Float64Array(16)},
    run(iL,iR,oL,oR,n,c){const N=Math.max(1,Math.min(8,Math.round(c.voices))),W=SR*.045,W2=SR*.06,det=c.detune,wid=c.width,drf=c.drift;
      /* the drift: a slow random walk per voice, a new step every block */
      for(let v=0;v<N;v++){this.rs=xs(this.rs);this.dv[v]+=((this.rs/4294967296)*2-1)*.06;if(this.dv[v]>1)this.dv[v]=1;if(this.dv[v]<-1)this.dv[v]=-1;this.dr[v]+=(this.dv[v]-this.dr[v])*.02}
      for(let v=0;v<N;v++){const pos=N>1?v/(N-1)*2-1:0,ct=det*pos+drf*det*.6*this.dr[v];this.rv[v]=(1-Math.pow(2,ct/1200))/W;const pn=pos*wid;this.pg[v*2]=Math.sqrt(.5*(1-pn));this.pg[v*2+1]=Math.sqrt(.5*(1+pn))}
      const rs=(1-.5)/W2,ru=(1-2)/W2,nm=Math.sqrt(2/N)*1.4,sb=c.sub*.8,up=c.up*.55,d=this.d,ph=this.ph;
      for(let i=0;i<n;i++){d.push((iL[i]+iR[i])*.5);let l=0,r=0;
        for(let v=0;v<N;v++){let p=ph[v]+this.rv[v];p-=Math.floor(p);ph[v]=p;const y=shiftRd(d,p,W);l+=y*this.pg[v*2];r+=y*this.pg[v*2+1]}
        let s=0;if(sb>0){let p=ph[8]+rs;p-=Math.floor(p);ph[8]=p;s+=shiftRd(d,p,W2)*sb}
        if(up>0){let p=ph[9]+ru;p-=Math.floor(p);ph[9]=p;s+=shiftRd(d,p,W2)*up}
        oL[i]=l*nm+s;oR[i]=r*nm+s}}};
  FX.harmony={law:'eq',init(){this.d=new DL(SR*.4);this.ph=new Float64Array(3)},
    run(iL,iR,oL,oR,n,c){const W=SR*Math.max(.02,Math.min(.15,c.size*.001)),I=[c.i1,c.i2,c.i3],G=[c.g1,c.g2,c.g3],wid=c.width,pans=[-wid,wid,0],rt=[0,0,0],gl=[0,0,0],gr=[0,0,0];
      for(let v=0;v<3;v++){rt[v]=(1-Math.pow(2,Math.round(I[v])/12))/W;gl[v]=G[v]*Math.sqrt(.5*(1-pans[v]))*1.414;gr[v]=G[v]*Math.sqrt(.5*(1+pans[v]))*1.414}
      const d=this.d,ph=this.ph;
      for(let i=0;i<n;i++){d.push((iL[i]+iR[i])*.5);let l=0,r=0;
        for(let v=0;v<3;v++){if(G[v]<=0)continue;let p=ph[v]+rt[v];p-=Math.floor(p);ph[v]=p;const y=shiftRd(d,p,W);l+=y*gl[v];r+=y*gr[v]}
        oL[i]=l;oR[i]=r}}};
  /* the vowels: three formants (Hz) and their levels */
  const VOW=[[730,1090,2440],[530,1840,2480],[270,2290,3010],[570,840,2410],[300,870,2240]],VA=[1,.63,.4];
  FX.formant={law:'lin',init(){this.f=[[new SVF(),new SVF(),new SVF()],[new SVF(),new SVF(),new SVF()]];this.ph=0},
    run(iL,iR,oL,oR,n,c){const hz=c.sync>0?syncHz(Math.round(c.sync),this.bpm)/4:c.rate;this.ph+=hz*n/SR;this.ph-=Math.floor(this.ph);
      let v=c.vowel+c.depth*2*Math.sin(TAUm*this.ph);if(v<0)v=0;if(v>4)v=4;const i0=Math.min(3,Math.floor(v)),fr=v-i0,sh=Math.pow(2,c.shift/12),Q=3+c.reso*17,k=1/Q,g=[0,0,0];
      for(let j=0;j<3;j++)g[j]=EQF(Math.exp(Math.log(VOW[i0][j])*(1-fr)+Math.log(VOW[i0+1][j])*fr)*sh);
      const dg=1+c.drive*8,dn=1/Math.sqrt(dg);
      for(let ch=0;ch<2;ch++){const I=ch?iR:iL,O=ch?oR:oL,F=this.f[ch];
        for(let i=0;i<n;i++){const x=Math.tanh(I[i]*dg)*dn;let y=0;for(let j=0;j<3;j++){F[j].run(x,g[j],k);y+=F[j].bp*k*VA[j]}O[i]=y*4}}}};
  const LCOSH=x=>{const a=Math.abs(x);return a+Math.log1p(Math.exp(-2*a))-Math.LN2};
  const shF=(m,x,b)=>m===0?Math.tanh(x):m===1?(x>1?1:x<-1?-1:x):m===2?Math.sin(x):m===3?Math.abs(x):Math.tanh(x+b)-Math.tanh(b);
  const shA=(m,x,b)=>{if(m===0)return LCOSH(x);if(m===1){const a=Math.abs(x);return a<=1?x*x*.5:a-.5}if(m===2)return -Math.cos(x);if(m===3)return x*Math.abs(x)*.5;return LCOSH(x+b)-x*Math.tanh(b)};
  FX.fold={law:'lin',init(){this.x1=[0,0];this.a1=[0,0];this.dx=[0,0];this.dy=[0,0];this.t=[new SVF(),new SVF()];this.m0=-1},
    run(iL,iR,oL,oR,n,c){const m=Math.max(0,Math.min(4,Math.round(c.mode))),g=Math.pow(10,c.drive*36/20),b=c.bias,pre=m===4?0:b*.8,og=Math.pow(10,c.out/20)*Math.pow(g,-.5),tg=EQF(500*Math.pow(40,c.tone));
      if(m!==this.m0){this.m0=m;for(let ch=0;ch<2;ch++)this.a1[ch]=shA(m,this.x1[ch],b)}
      for(let ch=0;ch<2;ch++){const I=ch?iR:iL,O=ch?oR:oL,T=this.t[ch];let x1=this.x1[ch],a1=this.a1[ch],dx=this.dx[ch],dy=this.dy[ch];
        for(let i=0;i<n;i++){const x=I[i]*g+pre,A=shA(m,x,b),df=x-x1,y=Math.abs(df)>1e-5?(A-a1)/df:shF(m,(x+x1)*.5,b);x1=x;a1=A;
          const yd=y-dx+.995*dy;dx=y;dy=yd;T.run(yd,tg,1.4142);O[i]=T.lp*og}
        this.x1[ch]=x1;this.a1[ch]=a1;this.dx[ch]=dx;this.dy[ch]=dy}}};
  /* Linkwitz-Riley 4 three-way split on one sample (as the DJ EQ): F = 9 filters, returns into o[0..2] */
  const xo3=(F,x,a,b,o)=>{const K=Math.SQRT2;F[0].run(x,a,K);F[1].run(F[0].lp,a,K);const lo0=F[1].lp;F[2].run(x,a,K);F[3].run(F[2].hp,a,K);const up=F[3].hp;
    F[4].run(up,b,K);F[5].run(F[4].lp,b,K);o[1]=F[5].lp;F[6].run(up,b,K);F[7].run(F[6].hp,b,K);o[2]=F[7].hp;F[8].run(lo0,b,K);o[0]=lo0-2*K*F[8].bp};
  const mk9=()=>{const a=[];for(let k=0;k<9;k++)a.push(new SVF());return a};
  FX.ott={law:'lin',init(){this.f=[mk9(),mk9()];this.e=new Float64Array(3);this.o=[new Float64Array(3),new Float64Array(3)]},
    run(iL,iR,oL,oR,n,c){const a=EQF(88),b=EQF(2500),at=1-Math.exp(-1/(SR*(.0005+c.time*.02))),rl=1-Math.exp(-1/(SR*(.02+c.time*.3))),dn=c.down*c.depth,up=c.up*c.depth,
        bg=[Math.pow(10,c.low/20),Math.pow(10,c.mid/20),Math.pow(10,c.high/20)],og=Math.pow(10,c.out/20),e=this.e,oo=this.o,Td=[-26,-24,-24],Tu=[-44,-42,-42];
      for(let i=0;i<n;i++){xo3(this.f[0],iL[i],a,b,oo[0]);xo3(this.f[1],iR[i],a,b,oo[1]);let l=0,r=0;
        for(let k=0;k<3;k++){const x=Math.max(Math.abs(oo[0][k]),Math.abs(oo[1][k]));e[k]+=(x-e[k])*(x>e[k]?at:rl);const lev=20*Math.log10(e[k]+1e-9);let gd=0;
          if(lev>Td[k])gd-=(lev-Td[k])*.75*dn;if(lev<Tu[k]&&lev>-72)gd+=Math.min(24,(Tu[k]-lev)*.667)*up;const g=Math.pow(10,gd/20)*bg[k];l+=oo[0][k]*g;r+=oo[1][k]*g}
        oL[i]=l*og;oR[i]=r*og}}};
  /* ---- split ---- */
  class Sub{constructor(e,bpm){this.type=e.t;this.fx=FX[e.t];this.p=Object.assign({},e.p);this.c=Object.assign({},e.p);this.disc=e.disc||[];this.byp=e.on?0:1;this.bk=this.byp;this.bpm=bpm||120;
      this.oL=new Float32Array(128);this.oR=new Float32Array(128);if(this.fx)this.fx.init.call(this)}
    set(s){if(!s)return;if(s.p)for(const k in s.p){this.p[k]=s.p[k];if(this.disc.indexOf(k)>=0)this.c[k]=s.p[k]}if(s.on!=null)this.byp=s.on?0:1}
    run(L,R,n){if(!this.fx)return;const k=1-Math.exp(-n/(SR*.015));for(const q in this.p){const t=this.p[q];if(typeof t==='number')this.c[q]+=(t-this.c[q])*k}
      if(this.byp&&this.bk>=1)return;const oL=this.oL,oR=this.oR;this.fx.run.call(this,L,R,oL,oR,n,this.c);
      const m=this.c.mix!=null?this.c.mix:1,law=this.fx.law;let dg,wg;if(law==='eq'){dg=Math.min(1,2-2*m);wg=Math.min(1,2*m)}else if(law==='lin'){dg=1-m;wg=m}else{dg=0;wg=1}
      const b0=this.bk;this.bk+=(this.byp-this.bk)*Math.min(1,n/(SR*.02)*4);if(Math.abs(this.byp-this.bk)<.001)this.bk=this.byp;
      for(let i=0;i<n;i++){const b=b0+(this.bk-b0)*(i/n);let l=dg*L[i]+wg*oL[i],r=dg*R[i]+wg*oR[i];if(!(l===l)||!(r===r)||Math.abs(l)>64||Math.abs(r)>64){this.fx.init.call(this);l=L[i];r=R[i]}
        L[i]=l*(1-b)+L[i]*b;R[i]=r*(1-b)+R[i]*b}}}
  FX.split={law:'lin',init(){const P=this.p||{};if(!this.lanes){this.lanes=[0,1,2].map(j=>((P.__lanes||[])[j]||[]).slice(0,4).filter(e=>e&&FX[e.t]&&e.t!=='split').map(e=>new Sub(e,this.bpm)));this.sub0=null}
      else this.lanes.forEach(L=>L.forEach(s=>s.fx.init.call(s)));
      this.xf=[mk9(),mk9()];this.xo=new Float64Array(3);this.ef=0;this.es=0;this.tg=0;this.B=[0,1,2].map(()=>[new Float32Array(128),new Float32Array(128)])},
    run(iL,iR,oL,oR,n,c){const P=this.p;if(P.__sub&&P.__sub!==this.sub0){this.sub0=P.__sub;P.__sub.forEach((L,j)=>(L||[]).forEach((s,k)=>{const u=this.lanes[j]&&this.lanes[j][k];if(u)u.set(s)}))}
      const md=Math.max(0,Math.min(3,Math.round(c.mode))),B=this.B,nl=md===0||md===3?3:2;
      if(md===0){const a=EQF(Math.max(20,c.f1)),b=EQF(Math.max(c.f1*1.2,c.f2)),o=this.xo;for(let ch=0;ch<2;ch++){const I=ch?iR:iL,F=this.xf[ch];for(let i=0;i<n;i++){xo3(F,I[i],a,b,o);B[0][ch][i]=o[0];B[1][ch][i]=o[1];B[2][ch][i]=o[2]}}}
      else if(md===1){const af=1-Math.exp(-1/(SR*.0005)),rf=1-Math.exp(-1/(SR*.03)),as=1-Math.exp(-1/(SR*.02)),rs=1-Math.exp(-1/(SR*(.08+c.speed*.4))),gs=1-Math.exp(-1/(SR*.002)),sn=1+c.sens*7;
        for(let i=0;i<n;i++){const x=Math.max(Math.abs(iL[i]),Math.abs(iR[i]));this.ef+=(x-this.ef)*(x>this.ef?af:rf);this.es+=(x-this.es)*(x>this.es?as:rs);
          let t=(this.ef-this.es)/(this.ef+1e-6)*sn;t=t<0?0:t>1?1:t;this.tg+=(t-this.tg)*gs;const g=this.tg;B[0][0][i]=iL[i]*g;B[0][1][i]=iR[i]*g;B[1][0][i]=iL[i]*(1-g);B[1][1][i]=iR[i]*(1-g)}}
      else if(md===2){for(let i=0;i<n;i++){const M=(iL[i]+iR[i])*.5,S=(iL[i]-iR[i])*.5;B[0][0][i]=M;B[0][1][i]=M;B[1][0][i]=S;B[1][1][i]=-S}}
      else{for(let j=0;j<3;j++){B[j][0].set(iL.subarray(0,n));B[j][1].set(iR.subarray(0,n))}}
      for(let j=0;j<nl;j++){const L=this.lanes[j];for(let k=0;k<L.length;k++)L[k].run(B[j][0],B[j][1],n)}
      const pn=md===3?1/3:1,g0=c.l0*pn,g1=c.l1*pn,g2=nl>2?c.l2*pn:0;   /* parallel: three full copies, so a third each (empty lanes = the dry sound) */
      for(let i=0;i<n;i++){oL[i]=B[0][0][i]*g0+B[1][0][i]*g1+(nl>2?B[2][0][i]*g2:0);oR[i]=B[0][1][i]*g0+B[1][1][i]*g1+(nl>2?B[2][1][i]*g2:0)}}};
  /* ---- (v537) time effects (Tape Fiasco: the effect performs the sound): repeat (slicer), tape stop, stretch / freeze, scratch.
     Each listens to its own past (a stereo delay line, always written) and takes over while 'hold' is over one half (a pattern or a
     link moves it, or the knob); it lets go with a short crossfade. Engaging is checked once a block (the C++ engine: the same). ---- */
  const DIVB=[1,.5,1/3,.25,1/6,.125];   /* repeat / scratch lengths in beats: 1/4 1/8 1/8T 1/16 1/16T 1/32 */
  const tInit=function(sec){this.b=[new DL(SR*sec),new DL(SR*sec)];this.on=0;this.x=0;this.pos=0;this.rep=0;this.g=1;this.sp=1;this.rd=0;this.an=0;this.ph=0;this.gp=0};
  const xfade=(t,on,n)=>{const st=n/(SR*.006);return on?Math.min(1,t+st):Math.max(0,t-st)};
  FX.repeat={law:'none',init(){tInit.call(this,4.5)},
    run(iL,iR,oL,oR,n,c){const L=Math.max(32,Math.round(DIVB[Math.max(0,Math.min(5,Math.round(c.div)))]*60/this.bpm*SR)),B=this.b,want=c.hold>.5,fd=Math.max(16,Math.round(SR*.0015)),gl=Math.max(fd*2,Math.round(L*Math.max(.05,c.gate))),dc=1-c.decay*.5,pr=Math.pow(2,c.shift/12);
      if(want&&!this.on){this.on=1;this.an=B[0].w;this.pos=0;this.rep=0;this.g=1}if(!want&&this.on&&this.x<=0)this.on=0;
      const x0=this.x,x1=xfade(x0,want,n);this.x=x1;
      for(let i=0;i<n;i++){B[0].push(iL[i]);B[1].push(iR[i]);let l=iL[i],r=iR[i];
        if(this.on){const p=this.pos,e=p<fd?p/fd:p>gl-fd?Math.max(0,(gl-p)/fd):1,rate=Math.pow(pr,this.rep),q=p*rate,d=((B[0].w-this.an)&B[0].m)+L-q;const wl=p<gl?B[0].rd(d)*e*this.g:0,wr=p<gl?B[1].rd(d)*e*this.g:0;
          const m=x0+(x1-x0)*(i/n);l=l*(1-m)+wl*m;r=r*(1-m)+wr*m;this.pos++;if(this.pos>=L){this.pos=0;this.rep++;this.g*=dc}}
        oL[i]=l;oR[i]=r}}};
  FX.tapestop={law:'none',init(){tInit.call(this,4.5)},
    run(iL,iR,oL,oR,n,c){const B=this.b,want=c.hold>.5,ds=n/(SR*Math.max(.03,c.time));
      if(want&&!this.on){this.on=1;this.sp=1;this.rd=0}if(!want&&this.on&&this.x<=0)this.on=0;
      const x0=this.x,x1=xfade(x0,want,n);this.x=x1;const s0=this.sp,s1=this.on&&want?Math.max(0,s0-ds*(.4+.6*s0)):s0;this.sp=s1;
      for(let i=0;i<n;i++){B[0].push(iL[i]);B[1].push(iR[i]);let l=iL[i],r=iR[i];
        if(this.on){const sp=s0+(s1-s0)*(i/n);this.rd+=1-sp;const d=3+this.rd,m=x0+(x1-x0)*(i/n),k=Math.min(1,sp*4+.15);l=l*(1-m)+B[0].rd(d)*m*k;r=r*(1-m)+B[1].rd(d)*m*k}
        oL[i]=l;oR[i]=r}}};
  FX.stretch={law:'none',init(){tInit.call(this,6)},
    run(iL,iR,oL,oR,n,c){const B=this.b,want=c.hold>.5,G=Math.max(256,Math.round(SR*c.size*.001)),sp=c.speed;
      if(want&&!this.on){this.on=1;this.rd=SR*.05+G;this.ph=0}if(!want&&this.on&&this.x<=0)this.on=0;
      const x0=this.x,x1=xfade(x0,want,n);this.x=x1;
      for(let i=0;i<n;i++){B[0].push(iL[i]);B[1].push(iR[i]);let l=iL[i],r=iR[i];
        if(this.on){this.rd+=1-sp;if(this.rd>SR*5.5)this.rd=SR*5.5;this.ph+=1/G;if(this.ph>=1)this.ph-=1;
          let wl=0,wr=0;for(let k=0;k<2;k++){const p=k?(this.ph+.5)%1:this.ph,w=Math.sin(Math.PI*p),d=this.rd-(1-sp)*p*G;wl+=B[0].rd(d)*w*w;wr+=B[1].rd(d)*w*w}
          const m=x0+(x1-x0)*(i/n);l=l*(1-m)+wl*m;r=r*(1-m)+wr*m}
        oL[i]=l;oR[i]=r}}};
  FX.scratch={law:'none',init(){tInit.call(this,4.5)},
    run(iL,iR,oL,oR,n,c){const B=this.b,want=c.hold>.5,cyc=DIVB[Math.max(0,Math.min(5,Math.round(c.div)))]*60/this.bpm,dep=(.02+c.depth*.3)*SR;
      if(want&&!this.on){this.on=1;this.an=B[0].w;this.ph=0}if(!want&&this.on&&this.x<=0)this.on=0;
      const x0=this.x,x1=xfade(x0,want,n);this.x=x1;
      for(let i=0;i<n;i++){B[0].push(iL[i]);B[1].push(iR[i]);let l=iL[i],r=iR[i];
        if(this.on){this.ph+=1/(cyc*SR);if(this.ph>=1)this.ph-=1;const off=dep*(.5-.5*Math.cos(TAUm*this.ph)),d=((B[0].w-this.an)&B[0].m)+3+off,m=x0+(x1-x0)*(i/n);l=l*(1-m)+B[0].rd(d)*m;r=r*(1-m)+B[1].rd(d)*m}
        oL[i]=l;oR[i]=r}}};
}.toString()+')();\n';
