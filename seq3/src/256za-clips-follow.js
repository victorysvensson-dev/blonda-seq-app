/* ================= (v420) The studio's clips follow what you make. When a track gets its first notes in pattern A–D and the
   clip grid has nothing in that place (scene 1–4 = pattern A–D), the clip appears there, so the studio and the tracker show
   what a new project has (before, a new project's grid stayed empty). It only reacts to a track going from empty to having
   notes: a clip you removed stays removed, and opening a project changes nothing.
   Connected to: S.clips (saved, undo), the clip grid and the tracker read it; the app's engine plays clips only while
   clips are on, so the sound of a pattern is not changed. ================= */
(()=>{let prev=null,pk=null;
  const snap=()=>{const o=[];for(let r=0;r<4&&r<(S.pats||[]).length;r++){o[r]=TRACKS.map((_,i)=>clHas(r,i))}return o};
  function tick(){try{if(!S.pats)return;if(pk!==S.pats||!prev){pk=S.pats;prev=snap();return}   /* another project: start from what it has */
    const now=snap(),C=clp();let ch=false;
    for(let r=0;r<now.length;r++)for(let i=0;i<TRACKS.length;i++){if(now[r][i]&&!(prev[r]&&prev[r][i])&&C.sc[r]&&C.sc[r].c[i]===-1){C.sc[r].c[i]=r;ch=true}}
    prev=now;if(ch)save()}catch(e){globalThis.__el&&globalThis.__el(e)}}
  window.__clipsFollowReset=()=>{try{pk=S.pats;prev=snap()}catch(e){prev=null}};   /* called when a project is opened: its own content counts as there from the start */
  setInterval(tick,500);
})();
