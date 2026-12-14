/* ================= (v437) music theory and producer craft as code, for ask · Claude (256zb) =================
   Claude used to write every note itself, and its parts sounded like it: stiff block chords, roots on every beat, random
   melodies. Now it decides the music (chords, genre, style per part) and this piece does the craft the way producers and
   session players do it:
   - chords: voice leading (each chord voiced as close to the last as it can be; 3rd and 7th first, the root dropped when a bass
     plays it, extensions kept), no mud (no close intervals below E3), the top note moving smoothly; comping rhythms per style
     (pad, house stabs, deep house, piano pop, neo soul with anticipations, reggae skank, lo-fi strums, garage, afro, dnb, trap,
     arpeggios), strums and velocity so it does not sound like a machine.
   - bass: styles (808 with the kick, house off-beats, deep house, rolling 16ths, funk, pop 8ths, walking, dembow, garage, acid,
     dnb, long sub), roots placed in the right octave and kept near the last one, approach notes into the next chord.
   - drums: genre grooves (house, deep house, tech house, techno, minimal, trap, drill, boom bap, lo-fi, garage, 2-step, afro
     house, amapiano, dnb, reggaeton, pop, disco, psytrance) with a fill on the last bar of four, plus tempo and swing.
   - melody: a motif (rhythm + contour) stated, varied, repeated and resolved (the 3+1 / call and response shape), chord tones on
     strong steps, scale steps between, a singable range.
   (v458) more genres for making whole songs with Claude: ambient (no kick, slow), chill / downtempo, lo-fi house, melodic
   techno, eastern trap (trap with a darbuka doum–tak on the conga and the hats); eastern scales (phrygian dominant = hijaz,
   double harmonic, hungarian minor) and lydian / blues; melodies can be ornamented (a quick neighbour note before the long
   notes, the way oud, ney and vocal lines in eastern music, and many trap leads, decorate a note).
   Everything is deterministic for a seed, so "another one" gives a different take. It only computes notes; 256zb writes them
   into the project (patterns A–D, song chain), so undo, save, the native engine and the layouts work as for any edit.
   Downstream: nothing else uses it yet; the starter could later use the same voicings. ================= */
window.__mt=(()=>{
  const NN=['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'];
  const rng=seed=>{let s=((seed|0)^0x9E3779B9)>>>0||1;return ()=>{s^=s<<13;s>>>=0;s^=s>>>17;s^=s<<5;s>>>=0;return (s%1000003)/1000003}};
  const pc=n=>((n%12)+12)%12;
  /* ---- chords: c = {r: root pitch class, iv: intervals from the root} ---- */
  const ivs=c=>[...new Set(c.iv.map(pc))];
  const thirdOf=c=>{const s=ivs(c);return s.includes(3)?3:s.includes(4)?4:s.includes(2)?2:s.includes(5)?5:null};
  const fifthOf=c=>{const s=ivs(c);return s.includes(7)?7:s.includes(6)?6:s.includes(8)?8:null};
  const sevOf=c=>{const s=ivs(c);return s.includes(10)?10:s.includes(11)?11:s.includes(9)&&!s.includes(2)?9:null};
  /* the chord tones to voice, most important first: 3rd, 7th (or 6th), the colour notes, the 5th, the root */
  function tonesFor(c,n,dropRoot){const t=thirdOf(c),s7=sevOf(c),f=fifthOf(c),all=ivs(c);
    const ext=all.filter(i=>![0,t,s7,f].includes(i));const order=[t,s7,...ext,f,0].filter((x,i,a)=>x!=null&&a.indexOf(x)===i);
    let pick=dropRoot&&order.length>n?order.filter(x=>x!==0):order.slice();if(!dropRoot&&!pick.slice(0,n).includes(0))pick=[0,...pick.filter(x=>x!==0)];
    pick=pick.slice(0,n);if(pick.length<n&&!dropRoot)while(pick.length<n)pick.push(pick[pick.length%Math.max(1,pick.length)]);   /* triads in 4 notes: a doubled tone */
    return pick.map(i=>pc(c.r+i))}
  function candidates(pcs,lo,hi,maxSpan){const opts=pcs.map(p=>{const o=[];for(let m=lo;m<=hi;m++)if(pc(m)===p)o.push(m);return o});const out=[];
    const rec=(k,acc)=>{if(out.length>4000)return;if(k===opts.length){const v=acc.slice().sort((a,b)=>a-b);if(new Set(v).size!==v.length)return;if(v[v.length-1]-v[0]>maxSpan)return;out.push(v);return}
      for(const m of opts[k]){acc.push(m);rec(k+1,acc);acc.pop()}};rec(0,[]);return out}
  /* lower is better: movement from the last voicing, mud, clusters, the distance from the register's centre, a jumpy top note */
  function cost(v,prev,centre){let c=0;for(let i=0;i<v.length-1;i++){const d=v[i+1]-v[i];if(v[i]<52&&d<5)c+=8;if(v[i]<45&&d<7)c+=10;if(d===1)c+=v[i+1]>=72?2:6}
    const mean=v.reduce((a,b)=>a+b,0)/v.length;c+=Math.abs(mean-centre)*.6;
    if(prev){const a=prev.slice(),b=v.slice();const n=Math.min(a.length,b.length);for(let i=0;i<n;i++)c+=Math.abs(a[a.length-n+i]-b[b.length-n+i])*1.0;c+=Math.abs(a[a.length-1]-b[b.length-1])*.8}
    return c}
  function voiceLead(chords,o={}){const n=o.notes||4,lo=o.lo??48,hi=o.hi??76,centre=o.centre??62,span=o.span??(n>=5?19:14);let prev=null;
    return chords.map(c=>{const pcs=tonesFor(c,n,!!o.dropRoot);let C=candidates(pcs,lo,hi,span);if(!C.length)C=candidates(pcs,lo-5,hi+5,span+5);if(!C.length)return [60];
      let best=C[0],bc=1e9;for(const v of C){const k=cost(v,prev,centre);if(k<bc){bc=k;best=v}}prev=best;return best})}
  /* ---- comping rhythms (one bar of 16 steps): s step, l length, v velocity, nx: plays the next chord (an anticipation) ---- */
  const COMP={
    pad:[{s:0,l:16,v:.62}],
    whole:[{s:0,l:15.5,v:.7}],
    half:[{s:0,l:7.5,v:.72},{s:8,l:7.5,v:.64}],
    house_stabs:[{s:2,l:1,v:.82},{s:6,l:1,v:.74},{s:10,l:1,v:.82},{s:14,l:1,v:.74}],
    deep_house:[{s:0,l:1.5,v:.8},{s:3,l:1.5,v:.7},{s:6,l:2,v:.76},{s:10,l:1,v:.68},{s:12,l:2.5,v:.74}],
    piano_pop:[{s:0,l:1.8,v:.82},{s:2,l:1.8,v:.6},{s:4,l:1.8,v:.7},{s:6,l:1.8,v:.6},{s:8,l:1.8,v:.78},{s:10,l:1.8,v:.6},{s:12,l:1.8,v:.7},{s:14,l:1.8,v:.62}],
    ballad:[{s:0,l:7.8,v:.74,arp:1},{s:8,l:7.8,v:.66,arp:1}],
    neo_soul:[{s:0,l:5.5,v:.74,strum:.09},{s:7,l:2.5,v:.6,strum:.07},{s:14,l:2,v:.7,strum:.09,nx:1}],
    rnb:[{s:0,l:3.5,v:.74,strum:.08},{s:6,l:1.5,v:.62},{s:10,l:3.5,v:.7,strum:.08},{s:14,l:2,v:.64,nx:1}],
    lofi:[{s:0,l:6.5,v:.68,strum:.16},{s:7,l:1,v:.5,strum:.1},{s:10,l:5.5,v:.62,strum:.16}],
    reggae_skank:[{s:4,l:1,v:.78},{s:12,l:1,v:.78}],
    garage:[{s:0,l:1,v:.8},{s:3,l:1,v:.72},{s:7,l:1,v:.74},{s:10,l:1.5,v:.78}],
    afro:[{s:0,l:1,v:.8},{s:3,l:1,v:.72},{s:6,l:1,v:.76},{s:10,l:1,v:.72},{s:12,l:1.5,v:.7}],
    amapiano:[{s:0,l:2,v:.74,strum:.06},{s:6,l:1,v:.64},{s:10,l:2,v:.7,strum:.06},{s:14,l:1.5,v:.62,nx:1}],
    dnb:[{s:0,l:6,v:.72},{s:6,l:2,v:.62},{s:10,l:6,v:.68}],
    trap:[{s:0,l:7.5,v:.66},{s:8,l:7.5,v:.6}],
    techno_stab:[{s:0,l:.75,v:.8},{s:3,l:.75,v:.66},{s:6,l:.75,v:.74},{s:11,l:.75,v:.66}],
    disco:[{s:2,l:1.5,v:.78},{s:6,l:1.5,v:.72},{s:10,l:1.5,v:.78},{s:13,l:1,v:.62},{s:14,l:1.5,v:.72}],
  };
  const ARP={arp_up:[0,1,2,3],arp_down:[3,2,1,0],arp_updown:[0,1,2,3,2,1],arp_pulse:[0,2,1,3]};
  function comp(voicings,chords,style,o={}){const R=rng(o.seed||1),out=[];const nBar=voicings.length,per=o.perBar||1;   /* per: chords per bar (1 or 2) */
    const bars=[];for(let b=0;b<Math.ceil(nBar/per);b++){bars.push([])}
    voicings.forEach((v,k)=>{const bar=Math.floor(k/per),half=k%per,W=16/per,s0=half*W;   /* two chords in a bar: each gets the first half of the rhythm */
      if(ARP[style]){const ord=ARP[style],rate=o.rate||(style==='arp_pulse'?2:1),notes=v.slice();if(notes.length<4)notes.push(notes[0]+12);
        for(let s=0,i=0;s<W;s+=rate,i++){const n=notes[ord[i%ord.length]%notes.length];bars[bar].push({s:s0+s,l:rate*.9,n,v:+(.62+(s%4===0?.14:0)+(R()-.5)*.08).toFixed(2)})}return}
      const rh=COMP[style]||COMP.pad;rh.forEach(h=>{if(h.s>=W)return;const s=s0+h.s;const vv=h.nx&&voicings[k+1]?voicings[k+1]:v;const l=Math.max(.25,Math.min(h.l,W-h.s));
        const order=h.arp?vv.slice():vv;order.forEach((n,j)=>{const off=h.arp?j*.5:h.strum?j*h.strum:0;bars[bar].push({s:Math.min(15.75,+(s+off).toFixed(2)),l:+Math.max(.25,l-off).toFixed(2),n,v:+Math.min(1,Math.max(.2,h.v+(R()-.5)*.08-(h.strum?j*.02:0))).toFixed(2)})})})});
    return bars}
  /* ---- bass ---- */
  const BASS={
    sub808:[{s:0,l:6.5,d:'R'},{s:7,l:1,d:'R'},{s:10,l:5.5,d:'R'}],
    sub_long:[{s:0,l:15.5,d:'R'}],
    house_offbeat:[{s:2,l:1.5,d:'R'},{s:6,l:1.5,d:'R'},{s:10,l:1.5,d:'R'},{s:14,l:1.5,d:'O',ap:1}],
    deep_house:[{s:0,l:1.5,d:'R'},{s:3,l:1,d:'O'},{s:6,l:1.5,d:'R'},{s:10,l:1,d:'5'},{s:13,l:1.5,d:'O',ap:1}],
    rolling:[1,2,3,5,6,7,9,10,11,13,14,15].map(s=>({s,l:.8,d:s%4===2?'R':'R'})),
    funk:[{s:0,l:1.5,d:'R'},{s:3,l:.75,d:'O'},{s:6,l:1,d:'5'},{s:8,l:1,d:'R'},{s:10,l:.5,d:'O'},{s:11,l:.75,d:'7'},{s:14,l:1,d:'R',ap:1}],
    pop8:[0,2,4,6,8,10,12,14].map(s=>({s,l:1.6,d:'R',ap:s===14?1:0})),
    walking:[{s:0,l:3.6,d:'R'},{s:4,l:3.6,d:'3'},{s:8,l:3.6,d:'5'},{s:12,l:3.6,d:'R',ap:1}],
    dembow:[{s:0,l:2.5,d:'R'},{s:3,l:1,d:'R'},{s:8,l:2.5,d:'R'},{s:11,l:1,d:'R'}],
    garage:[{s:0,l:1.5,d:'R'},{s:6,l:1,d:'R'},{s:10,l:1.5,d:'O'},{s:13,l:1,d:'R'}],
    dnb:[{s:0,l:6,d:'R'},{s:10,l:4,d:'R'},{s:14,l:2,d:'5',ap:1}],
    trap808:[{s:0,l:5,d:'R'},{s:7,l:2,d:'R'},{s:10,l:3,d:'R'},{s:14,l:2,d:'O'}],
    acid:null,
  };
  function rootNear(r,prev,lo,hi){let best=null,bd=1e9;for(let m=lo;m<=hi;m++)if(pc(m)===r){const d=prev==null?Math.abs(m-(lo+hi)/2):Math.abs(m-prev);if(d<bd){bd=d;best=m}}return best??lo}
  function bass(chords,style,o={}){const R=rng((o.seed||1)+7),low=/808|sub/.test(style),lo=o.lo??(low?28:33),hi=o.hi??(low?40:47),per=o.perBar||1;let prev=null;const bars=[];
    chords.forEach((c,k)=>{const bar=Math.floor(k/per),half=k%per,W=16/per,s0=half*W;if(!bars[bar])bars[bar]=[];const root=rootNear(c.bass??c.r,prev,lo,hi);prev=root;   /* a slash chord: its bass note */
      const nxt=chords[(k+1)%chords.length],nr=rootNear(nxt.bass??nxt.r,root,lo,hi);const deg=d=>d==='R'?root:d==='O'?root+12:d==='5'?root+(fifthOf(c)??7):d==='3'?root+(thirdOf(c)??4):d==='7'?root+(sevOf(c)??10):root;
      if(style==='acid'){const steps=[0,2,3,5,6,8,10,11,13,14],tones=[0,0,12,(sevOf(c)??10),(fifthOf(c)??7),(thirdOf(c)??3),0,12];steps.forEach((s,i)=>{if(s>=W)return;
          const n=root+tones[Math.floor(R()*tones.length)],acc=R()<.3;bars[bar].push({s:s0+s,l:R()<.25?1.1:.6,n,v:acc?.98:.72})});return}
      const P=BASS[style]||BASS.pop8,hits=P.filter(h=>h.s<W);hits.forEach((h,hi)=>{const s=s0+h.s;let n=deg(h.d);
        if((h.ap||(per>1&&hi===hits.length-1&&hits.length>1))&&o.approach!==false&&nr!==root){n=nr+(nr>root?-1:1)}
        bars[bar].push({s:+s.toFixed(2),l:+Math.max(.25,Math.min(h.l,W-h.s)).toFixed(2),n,v:+(.82+(h.s%4===0?.1:0)+(R()-.5)*.06).toFixed(2)})})});
    return bars}
  /* ---- drums: one bar per pattern, x hit, X accent; fill = the last bar of four ---- */
  const DR={
    house:{bpm:124,swing:52,b:{kick:'X...X...X...X...',clap:'....X.......X...',ohat:'..x...x...x...x.',hat:'x.x.x.x.x.x.x.x.',shaker:'.x.x.x.x.x.x.x.x'},fill:{clap:'....X.......X.xx',hat:'x.x.x.x.x.xxxxxx'}},
    deep_house:{bpm:120,swing:56,b:{kick:'X...X...X...X...',clap:'....X.......X...',ohat:'..x...x...x...x.',shaker:'xxXxxxXxxxXxxxXx',rim:'.......x.....x..'},fill:{rim:'.......x..x..xx.'}},
    tech_house:{bpm:126,swing:54,b:{kick:'X...X...X...X...',clap:'....X.......X...',hat:'xxXxxxXxxxXxxxXx',ohat:'..x...x...x...x.',perc:'...x..x....x.x..'},fill:{perc:'...x..x..x.xxxx.'}},
    techno:{bpm:132,swing:50,b:{kick:'X...X...X...X...',ohat:'..x...x...x...x.',hat:'x.xxx.xxx.xxx.xx',rim:'...x..x....x..x.',clap:'............X...'},fill:{clap:'....X.......X.xx'}},
    minimal:{bpm:126,swing:56,b:{kick:'X...X...X...X...',tick:'..x..x.x..x..x.x',rim:'.......x...x....',clap:'....x.......x...'},fill:{rim:'.......x.x.x.xx.'}},
    trap:{bpm:140,swing:50,b:{kick:'X......x..X.....',clap:'........X.......',hat:'x.x.x.x.x.x.xxxx',ohat:'..............x.'},fill:{hat:'x.x.xxx.x.xxxxxx',kick:'X......x..X..x..'}},
    drill:{bpm:142,swing:50,b:{kick:'X.........X..x..',snare:'.......X....X...',hat:'x..x..x.x..x.x..'},fill:{snare:'.......X....X.xx'}},
    boom_bap:{bpm:90,swing:60,b:{kick:'X......x..X.....',snare:'....X.......X...',hat:'x.x.x.x.x.x.x.x.'},fill:{kick:'X......x..X..x..',snare:'....X.......X.x.'}},
    lofi:{bpm:82,swing:62,b:{kick:'X......x..x.....',snare:'....X.......X...',hat:'x.x.x.x.x.x.x.x.',rim:'.......x........'},fill:{snare:'....X.......X..x'}},
    garage:{bpm:132,swing:60,b:{kick:'X.........X.....',clap:'....X.......X...',hat:'..x...x.x.x...x.',shaker:'xxxxxxxxxxxxxxxx',rim:'.......x......x.'},fill:{rim:'.......x..x.x.x.'}},
    two_step:{bpm:134,swing:62,b:{kick:'X.........X.x...',snare:'....X.......X...',hat:'..x.x.x...x.x.x.',ohat:'......x.......x.'},fill:{snare:'....X.......X.xx'}},
    afro_house:{bpm:122,swing:54,b:{kick:'X...X...X...X...',rim:'...x..x...x..x..',conga:'..x..x..x.x..x..',shaker:'xxXxxxXxxxXxxxXx',ohat:'..x...x...x...x.'},fill:{conga:'..x..x..x.xxxxx.'}},
    amapiano:{bpm:113,swing:58,b:{kick:'X...X...X...X...',snap:'....x.......x...',shaker:'x.xxx.xxx.xxx.xx',conga:'...x..x....x..x.',kick2:'...........x..x.'},fill:{kick2:'...x.......x.xx.'}},
    dnb:{bpm:172,swing:50,b:{kick:'X.........X.....',snare:'....X.......X...',hat:'x.x.x.x.x.x.x.x.',ohat:'.......x........'},fill:{snare:'....X..x.x..X.xx'}},
    reggaeton:{bpm:95,swing:50,b:{kick:'X...X...X...X...',rim:'...x..x....x..x.',hat:'x.x.x.x.x.x.x.x.'},fill:{rim:'...x..x..x.x.xxx'}},
    pop:{bpm:112,swing:50,b:{kick:'X.......X.x.....',snare:'....X.......X...',hat:'x.x.x.x.x.x.x.x.'},fill:{snare:'....X.......XxXX'}},
    disco:{bpm:118,swing:52,b:{kick:'X...X...X...X...',snare:'....X.......X...',ohat:'..x...x...x...x.',hat:'xxxxxxxxxxxxxxxx'},fill:{snare:'....X.......Xxxx'}},
    ambient:{bpm:70,swing:50,b:{shaker:'....x.......x...',tick:'..........x.....'},fill:{tom:'............x.x.'}},
    chill:{bpm:92,swing:56,b:{kick:'X.......X.x.....',snare:'....X.......X...',hat:'x.x.x.xxx.x.x.x.',shaker:'..x...x...x...x.'},fill:{snare:'....X.......X.xx',hat:'x.x.x.xxx.x.xxxx'}},
    lofi_house:{bpm:118,swing:58,b:{kick:'X...X...X...X...',clap:'....X.......X...',hat:'..x...x...x...x.',shaker:'x.xxx.xxx.xxx.xx',rim:'.......x.....x..'},fill:{clap:'....X.......X.xx'}},
    vibe_beats:{bpm:84,swing:58,b:{kick:'X.........X.....',clap:'........X.......',hat:'x...x...x.x.x...',rim:'..............x.'},fill:{hat:'x...x...x.xxxxxx',clap:'........X.....x.'}},   /* (v473) Victory's Lushi beats */
    tech_house:{bpm:127,swing:52,b:{kick:'X...X...X...X...',clap:'....X.......X...',ohat:'..x...x...x...x.',hat:'x.x.x.x.x.x.x.x.',perc:'...x......x..x..'},fill:{clap:'....X.......X.xx',perc:'...x..x..x.xxxx.'}},   /* (v473) Victory's own demos */
    melodic_techno:{bpm:124,swing:50,b:{kick:'X...X...X...X...',clap:'....x.......x...',ohat:'..x...x...x...x.',hat:'xxxxxxxxxxxxxxxx',perc:'...x.....x....x.'},fill:{perc:'...x..x..x.xxxx.',hat:'xxxxxxxxxxxxXXXX'}},
    eastern_trap:{bpm:140,swing:50,b:{kick:'X......x...X....',clap:'........X.......',hat:'x.x.x.x.x.x.x.x.',conga:'X.X...x.X...x...',perc:'...x.......x..x.'},fill:{hat:'x.x.xxxxx.x.xxxx',conga:'X.X.x.xxX.x.xxxx',kick:'X......x...X..x.'}},
    psytrance:{bpm:142,swing:50,b:{kick:'X...X...X...X...',ohat:'..x...x...x...x.',hat:'.x.x.x.x.x.x.x.x',clap:'....x.......x...'},fill:{clap:'....x.......x.xx'}},
  };
  const DRUM_IDS=['kick','snare','clap','hat','ohat','perc','tom','rim','shaker','bell','conga','clave','snap','tick','kick2','snare2'];
  function drums(genre,nBars){const g=DR[genre];if(!g)return null;const bars=[];for(let b=0;b<nBars;b++){const fill=nBars>=4&&b===nBars-1;bars.push(Object.assign({},g.b,fill?g.fill:{}))}return {bpm:g.bpm,swing:g.swing,bars}}
  /* ---- melody ---- */
  const SCALES={major:[0,2,4,5,7,9,11],minor:[0,2,3,5,7,8,10],dorian:[0,2,3,5,7,9,10],mixolydian:[0,2,4,5,7,9,10],phrygian:[0,1,3,5,7,8,10],penta_minor:[0,3,5,7,10],penta_major:[0,2,4,7,9],harmonic_minor:[0,2,3,5,7,8,11],lydian:[0,2,4,6,7,9,11],blues:[0,3,5,6,7,10],phrygian_dominant:[0,1,4,5,7,8,10],double_harmonic:[0,1,4,5,7,8,11],hungarian_minor:[0,2,3,6,7,8,11]};
  function keyOf(chords){let best=null;for(let r=0;r<12;r++)for(const m of ['major','minor']){const sc=SCALES[m].map(i=>(r+i)%12);let s=0;chords.forEach((c,k)=>ivs(c).forEach(i=>{if(sc.includes(pc(c.r+i)))s+=1;else s-=1.5}));
      if(chords[0]&&chords[0].r===r&&((m==='minor')===(thirdOf(chords[0])===3)))s+=2;if(!best||s>best.s)best={r,m,s}}return best}
  const RH={sparse:[[0,3],[6,2],[10,5]],medium:[[0,1.5],[3,1],[6,2],[10,1],[12,3]],busy:[[0,1],[2,1],[3,1],[6,1.5],[8,1],[10,1],[11,1],[14,2]],hook:[[0,1],[2,1],[4,2],[7,1],[8,3],[12,1],[14,2]]};
  /* motif shapes in scale steps (what hooks are made of: small steps, one leap, a turn back) */
  const SHAPES=[[0,1,2,1,0,-1,0,1],[0,-1,-2,0,2,1,0,-1],[0,2,1,0,-1,0,2,1],[0,0,1,2,-1,0,0,1],[0,1,0,-2,-1,0,1,2],[0,3,2,1,0,1,0,-1]];
  function melody(chords,o={}){const R=rng((o.seed||1)+31),K=o.key||keyOf(chords),sc=(SCALES[o.scale]||SCALES[K.m]).map(i=>(K.r+i)%12),lo=o.lo??60,hi=o.hi??79,per=o.perBar||1,centre=(lo+hi)/2;
    const SN=[];for(let m=lo-3;m<=hi+3;m++)if(sc.includes(pc(m)))SN.push(m);const idxOf=m=>{let b=0;SN.forEach((x,i)=>{if(Math.abs(x-m)<Math.abs(SN[b]-m))b=i});return b};
    const rh=(RH[o.density]||RH.medium),nB=Math.ceil(chords.length/per),shape=SHAPES[Math.floor(R()*SHAPES.length)];
    const chordAt=(b,s)=>chords[Math.min(chords.length-1,b*per+(per>1&&s>=8?1:0))];
    const ctOf=c=>[thirdOf(c),fifthOf(c),sevOf(c),2,0].filter(x=>x!=null).map(x=>pc(c.r+x));
    const snapCT=(m,c,pref)=>{const ct=ctOf(c);let best=null;for(let d=0;d<=4;d++)for(const sg of [pref||1,-(pref||1)]){const x=m+sg*d;if(ct.includes(pc(x))&&x>=lo-2&&x<=hi+2&&(best==null))best=x}return best??m};
    const bars=[];let anchor=snapCT(Math.round(centre-2),chordAt(0,0),1);
    for(let b=0;b<nB;b++){const role=b%4,end=b===nB-1,notes=[];const sh=role===1?shape.map(x=>-x):shape;   /* bar 2 answers (the shape upside down) */
      const rhB=role===1||role===3?rh.map(([s,l],i)=>[i===rh.length-2&&s+1<16?s+1:s,l]):rh;   /* small rhythmic change in the answer */
      if(role===2||role===0)anchor=snapCT(anchor+(role===2?2:0),chordAt(b,0),1);
      let i0=idxOf(anchor);rhB.forEach(([s,l],i)=>{const c=chordAt(b,s),strong=s%4===0;let k=i0+(sh[i%sh.length]||0);
        if(Math.abs(SN[k]-centre)>7)k+=SN[k]>centre?-2:2;let n=SN[Math.max(0,Math.min(SN.length-1,k))];
        if(strong)n=snapCT(n,c,n>=centre?-1:1);
        if(end&&i===rhB.length-1){const tg=[c.r,pc(c.r+(thirdOf(c)??4))];for(let d=0;d<7;d++){if(tg.includes(pc(n-d))){n-=d;break}if(tg.includes(pc(n+d))){n+=d;break}}}
        notes.push({s,l:end&&i===rhB.length-1?Math.max(l,16-s):l,n,v:+((strong?.86:.72)+(R()-.5)*.06).toFixed(2)})});
      /* (v458) ornaments: a quick upper neighbour (in the scale) on the step before a long note, where that step is free */
      if(o.ornament)notes.slice().forEach(x=>{if(x.l<2||x.s<1||notes.some(y=>y!==x&&y.s<=x.s-1&&y.s+y.l>x.s-1))return;if(R()<.35)return;
        const k=idxOf(x.n),up=SN[Math.min(SN.length-1,k+1)];notes.push({s:x.s-1,l:1,n:up,v:+(x.v*.8).toFixed(2)})});
      notes.sort((a,b)=>a.s-b.s);bars.push(notes)}
    return {bars,key:NN[K.r]+' '+K.m}}
  return {NN,rng,voiceLead,comp,bass,drums,melody,keyOf,COMP:Object.keys(COMP).concat(Object.keys(ARP)),BASS:Object.keys(BASS),DRUMS:Object.keys(DR),DRUM_IDS,SCALES:Object.keys(SCALES),tonesFor}})();
