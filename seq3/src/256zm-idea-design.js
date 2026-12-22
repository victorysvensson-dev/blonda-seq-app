/* ================= (v478) IDEA SOUND DESIGN: every new idea gets its sounds treated, not just chosen.
   Measured against Victory's own songs (BLONDA demos 001–006, 16 excerpts; Lushi, 16 excerpts) the ideas were: almost mono
   above 400 Hz (side 10–12 dB under the songs), still (the sounds did not move over the bars), emptier between the hits and
   too bright on top. So each layer the Starter plays now gets a small effect chain on its synth track, chosen for the style's
   family (club / vibe / synth / any, 256k) from a few variants with their settings drawn inside a range, so two ideas in
   one style are treated differently:
   - chords: movement and width (a slow filter that opens and closes over the bars, chorus or phaser, a dub echo or a small
     plate; in vibe: tape wobble, a slow pan as on a Rhodes, a room)
   - top line: an echo in time (ping pong or tape echo, dotted 8ths or quarters) and a plate
   - air: chorus into a long hall, moving slowly
   - sub: only a little tape weight, never anything that widens it (the bass stays in the middle)
   - hats and percussion: a small room (or an echo in time) so the top is spread out as in the songs
   Thought through before building:
   - they are ordinary rack effects on the tracks (213; worklet 212, native bfx.cpp – every type used exists in both), so they
     are seen, changed, turned off or removed on the track's fx, and are saved, undone and played by the native engine like any.
   - (v481) a new idea empties the racks of every track that is not locked first (256zn: a new idea starts clean), so what
     follows about effects you changed or added holds for "new sounds"; lock a track to keep its effects through a new idea.
   - marked auto:'idea': a new idea (or "new sounds") replaces them; one the user changed by hand loses the mark (213) and
     stays; an effect the user added is never touched; a locked or muted-off layer's track is left alone (locked) or cleared.
   - the idea screen's own undo and its memories keep the chains with the idea (197 snapI / loadI: fxa), so going back to an
     older idea brings its treatment back; an idea saved before v478 has none and keeps what is there.
   - at most 3 per layer and never past the rack's 8; the sub's chain adds no stereo.
   ================= */
(()=>{
  const act=window.__duoActs,RK=window.__rk;if(!act||typeof act.idea!=='function'||!RK||!RK.DEFS)return;
  const R=Math.random,r=(a,b)=>+(a+R()*(b-a)).toFixed(3),pk=a=>a[Math.floor(R()*a.length)],E=(t,p)=>({t,p});
  const LTRK=typeof STX_LTRK!=='undefined'?STX_LTRK:{ack:'keys',klo:'lead',sub:'bass',luft:'pad'};
  /* delay times (213 SYNC_DLY): 3 = 1/8, 4 = dotted 1/8, 6 = 1/4 */
  const sweep=(lo,hi,d)=>E('autofilter',{rate:r(.05,.11),sync:0,freq:r(lo,hi),depth:d||r(.22,.38),reso:r(.8,1.3),type:0,stereo:r(.15,.4),mix:1});
  const chorus=(m)=>E('chorus',{rate:r(.25,.7),depth:r(.3,.5),delay:r(9,15),voices:3,width:1,mix:m||r(.28,.4)});
  const plate=(m,dk)=>E('plate',{decay:dk||r(.4,.6),predelay:Math.round(r(8,24)),size:1,damp:r(.35,.6),tone:r(.45,.65),mod:.4,lowcut:r(220,320),mix:m});
  const hall=(m,dk)=>E('hall',{decay:dk||r(3,5),predelay:Math.round(r(18,40)),size:1.2,damp:r(.5,.7),mod:.5,lowcut:r(180,260),mix:m});
  const hollow=(m,dk)=>E('hall',{decay:dk,predelay:Math.round(r(40,70)),size:r(1.6,2),damp:r(.2,.3),mod:.6,lowcut:r(350,500),mix:m});   /* (v540) long and hollow */
  const room=(m)=>E('room',{decay:r(.5,.9),predelay:Math.round(r(2,8)),size:1,damp:.45,early:.7,mod:.25,lowcut:200,mix:m});
  const ping=(sy,m,tone)=>E('pingpong',{sync:sy,feedback:r(.32,.48),tone:tone||r(2400,3600),width:1,mix:m});
  const techo=(sy,m)=>E('tapeecho',{sync:sy,feedback:r(.3,.42),wow:r(.25,.45),tone:r(2000,2800),drive:.25,mix:m});
  const phaser=()=>E('phaser',{rate:r(.05,.12),depth:r(.4,.6),center:r(700,1100),feedback:r(.2,.4),stages:6,stereo:120,mix:r(.3,.42)});
  const tapeW=(w)=>E('tape',{drive:r(.22,.35),tone:r(.5,.62),wow:w,flutter:w*.45,hiss:.04,rate:r(.4,.7),drift:w*.8,age:r(.2,.35),bump:.3,mix:1});
  const weight=()=>E('tape',{drive:r(.28,.4),tone:.6,wow:0,flutter:0,hiss:0,rate:.55,drift:0,age:.15,bump:r(.3,.45),mix:1});
  const pan=()=>E('autopan',{rate:.5,sync:1,depth:r(.22,.36),shape:0,stereo:1});
  const CH={
    club:{ack:[()=>[sweep(900,1500),chorus(r(.4,.5)),plate(r(.12,.18))],()=>[sweep(1100,1900),ping(4,r(.16,.22),r(2200,3000)),chorus(r(.35,.45))],()=>[phaser(),chorus(.35),room(r(.14,.2))]],
      klo:[()=>[ping(4,r(.18,.26)),plate(r(.12,.18))],()=>[techo(3,r(.16,.22)),chorus(.25)],()=>[ping(6,r(.14,.2)),plate(r(.14,.2))]],
      luft:[()=>[chorus(.5),hall(r(.26,.36))],()=>[phaser(),hall(r(.24,.32))]],sub:[()=>[weight()]]},
    vibe:{ack:[()=>[tapeW(r(.28,.42)),chorus(.3),room(r(.14,.2))],()=>[chorus(.38),pan(),plate(r(.16,.22),r(.45,.6))],()=>[tapeW(r(.2,.32)),plate(r(.18,.24))]],
      klo:[()=>[techo(pk([4,6]),r(.18,.25)),plate(r(.16,.22))],()=>[chorus(.25),hall(r(.2,.28),r(2.2,3.2))]],
      luft:[()=>[chorus(.5),hall(r(.3,.4))],()=>[tapeW(r(.3,.45)),hall(r(.28,.36))]],sub:[()=>[weight()]]},
    synth:{ack:[()=>[chorus(.42),plate(r(.16,.22))],()=>[sweep(1300,2200),chorus(.35),ping(4,r(.12,.18))]],
      klo:[()=>[ping(4,r(.22,.3),r(3000,4500)),hall(r(.18,.26),r(2.5,3.5))],()=>[chorus(.3),ping(6,r(.18,.24))]],
      luft:[()=>[chorus(.55),hall(r(.3,.4))]],sub:[()=>[weight()]]},
    /* (v540) eastern bass: delayed fragments on the top line (echoes in time, a long hall), tape and echo on the stabs, a long hollow
       hall on the air (a high low-cut, little damping: the "long hollow reverb tails" of the stems); the sub only weight */
    east:{ack:[()=>[tapeW(r(.3,.45)),ping(4,r(.18,.24),r(2000,2800)),hall(r(.16,.22),r(4,6))],()=>[chorus(.35),techo(pk([4,6]),r(.2,.26)),hall(r(.18,.24),r(4.5,6.5))]],
      klo:[()=>[ping(4,r(.24,.32),r(2200,3200)),hall(r(.2,.28),r(5,8))],()=>[techo(pk([4,6]),r(.24,.3)),hall(r(.2,.26),r(5,7))]],
      luft:[()=>[chorus(.45),hollow(r(.4,.5),r(7,10))],()=>[tapeW(r(.3,.45)),hollow(r(.38,.48),r(6,9))]],sub:[()=>[weight()]]},
    any:{ack:[()=>[chorus(),plate(r(.12,.18))],()=>[sweep(1100,1800),chorus(.3),room(.14)]],klo:[()=>[ping(pk([3,4]),r(.16,.24)),plate(r(.12,.18))]],
      luft:[()=>[chorus(.5),hall(r(.26,.34))]],sub:[()=>[weight()]]}};
  /* the drums' top: in the songs the hats and percussion are spread out (side 4–6 dB under the middle above 2.5 kHz), in the
     ideas they sat in one point. A small room spreads the hats, the percussion gets an echo in time (club) or a room (vibe).
     The kick, snare and clap keep their butter (199) and stay in the middle. */
  const air=(m)=>E('room',{decay:r(.32,.5),predelay:Math.round(r(1,5)),size:1,damp:r(.06,.14),early:.8,mod:.25,lowcut:300,mix:m});   /* a bright short room: it spreads the top too */
  const DR={club:{hat:()=>[air(r(.26,.34))],ohat:()=>[air(r(.26,.34))],perc:()=>[ping(pk([3,4]),r(.14,.2),r(2500,3500))]},
    east:{hat:()=>[air(r(.26,.34))],ohat:()=>[air(r(.3,.38))],perc:()=>[ping(pk([3,4]),r(.2,.28),r(2200,3200))]},
    vibe:{hat:()=>[air(r(.26,.34))],ohat:()=>[air(r(.28,.36))],perc:()=>[room(r(.18,.26))]},
    any:{hat:()=>[air(r(.2,.28))],ohat:()=>[air(r(.2,.28))],perc:()=>[room(r(.14,.2))]}};
  /* and the small percussion (shaker, ride, tambourine, the extra drum tracks) is placed left and right of the hat, which sits
     right of the middle (210): each one that plays gets its own side, further out the more of them there are */
  const SIDE=['shaker','ride','tamb','tick','clave','conga','bell','snap','rim','tom'];
  const DARK={shaker:.36,ride:.5,tamb:.5};
  function spread(){let k=0;SIDE.forEach(id=>{const i=TRACKS.findIndex(t=>t.id===id),p=S.params&&S.params[id];if(i<0||!p||(S.lock&&S.lock[id])||!plays(id))return;
      p.pan=+((k%2?1:-1)*Math.min(.6,.36+.08*Math.floor(k/2))).toFixed(2);k++;
      /* the bright ones as dark and as far back as the hats (210): from the track's own default every time, never from the last idea */
      if(DARK[id]){const D=(typeof DEF_P!=='undefined'&&DEF_P[id])||{};p.tone=Math.min(p.tone??.5,.36);if(D.level!=null)p.level=+(D.level*DARK[id]).toFixed(3)}try{applyTrack(i)}catch(e){globalThis.__el&&globalThis.__el(e)}})}
  const plays=id=>{const i=TRACKS.findIndex(t=>t.id===id),pt=S.pats&&S.pats[S.pat];return i>=0&&pt&&pt[i]&&pt[i].some(c=>c&&c.v>0)};
  const uid=()=>Math.random().toString(36).slice(2,9);
  const full=(t,p)=>{const d=RK.DEFS[t];if(!d)return null;const o={};d.ps.forEach(q=>o[q.k]=q.def);return Object.assign(o,p)};
  const put=(id,list)=>{const tg='c:'+id,A=RK.arrOf(tg);let ch=false;for(let i=A.length-1;i>=0;i--)if(A[i].auto==='idea'){A.splice(i,1);ch=true}
    (list||[]).forEach(e=>{if(A.length>=8||A.some(x=>x.auto!=='idea'&&x.t===e.t))return;   /* the user's own effect of that kind is there already: no second one */
      const p=full(e.t,e.p);if(!p)return;A.push({id:uid(),t:e.t,on:e.on===0?0:1,p,auto:'idea'});ch=true});
    if(ch)RK.changed(null,true,tg)};
  function apply(){try{const P=stx();if(!P||!P.ls)return;const fam=(window.__ideaFam&&__ideaFam())||'any',C=CH[fam]||CH.any;
      for(const l in LTRK){const id=LTRK[l];if(S.lock&&S.lock[id])continue;put(id,P.on&&P.lay&&P.lay[l]&&P.ls[l]?pk(C[l])():[])}
      const D=DR[fam]||DR.any;for(const id in D){if(S.lock&&S.lock[id])continue;put(id,plays(id)?D[id]():[])}
      if(fam==='club'||fam==='vibe'||fam==='east')spread()}catch(e){globalThis.__el&&globalThis.__el(e)}}
  ['idea','snd'].forEach(k=>{const f=act[k];if(typeof f!=='function')return;act[k]=function(){const m=f.apply(this,arguments);apply();return m}});
  /* with the idea in the idea screen's undo and memories (197) */
  const IDS=()=>[...Object.values(LTRK),'hat','ohat','perc'];
  const snap=()=>{const o={};IDS().forEach(id=>{o[id]=RK.arrOf('c:'+id).filter(e=>e.auto==='idea').map(e=>({t:e.t,on:e.on,p:e.p}))});return o};
  const load=o=>{try{if(!o)return;IDS().forEach(id=>{if(S.lock&&S.lock[id])return;if(Array.isArray(o[id]))put(id,o[id])})}catch(e){globalThis.__el&&globalThis.__el(e)}};
  window.__ideaFx={apply,snap,load,CH};
})();
