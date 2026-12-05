/* ================= (v417) one shot | adsr in the sample editor's chop bar (instead of "hold"), with attack, decay, sustain and
   release when adsr is on. Saved with the project: S.chopHold[id] (adsr on), S.chopEnv[id] = {a, d, s, r}. ================= */
(()=>{const hb=document.getElementById('sedHold');if(!hb)return;hb.style.display='none';
  const st=document.createElement('style');st.textContent=`.sed-env{display:inline-flex;align-items:center;gap:4px;margin-left:6px}.sed-env .sed-b.on{background:#ECEAE3!important;color:#111211!important;box-shadow:none!important}
.sed-envk{display:none;align-items:center;gap:2px;margin-left:6px}.sed-envk.on{display:inline-flex}.sed-envk .knob{transform:scale(.72);margin:-8px -6px}`;document.head.appendChild(st);
  const w=document.createElement('span');w.className='sed-env';w.innerHTML='<button class="sed-b" data-m="1shot" title="The part plays to its end">one shot</button><button class="sed-b" data-m="adsr" title="Attack, decay, sustain while held (a step is held one step), release when let go">adsr</button>';
  const k=document.createElement('span');k.className='sed-envk';hb.after(w);w.after(k);
  const id=()=>typeof SE!=='undefined'?SE.tid:null,on=()=>!!(S.chopHold&&S.chopHold[id()]);
  const env=()=>{if(!S.chopEnv||typeof S.chopEnv!=='object')S.chopEnv={};const t=id();if(!S.chopEnv[t])S.chopEnv[t]=Object.assign({},chopEnvOf(t));return S.chopEnv[t]};
  const ms=v=>v<1?Math.round(v*1000)+' ms':v.toFixed(2)+' s';
  let built='';
  function build(){const t=id();built=t;k.innerHTML='';if(!t)return;const col=(TRACKS.find(x=>x.id===t)||{}).hex||'#F2C418';
    [['a','attack',0,2,ms],['d','decay',0,2,ms],['s','sustain',0,1,v=>Math.round(v*100)+'%'],['r','release',.003,3,ms]].forEach(([kk,l,mn,mx,f])=>{
      const kn=knob(k,{label:l,min:mn,max:mx,def:{a:0,d:0,s:1,r:.012}[kk],color:col,fmt:f,get:()=>chopEnvOf(t)[kk],set:v=>{env()[kk]=v;clearTimeout(k._t);k._t=setTimeout(save,250)}});kn.style.setProperty('--kc',col)})}
  function paint(){const t=id();if(!t)return;if(built!==t)build();const a=on();w.querySelectorAll('[data-m]').forEach(b=>b.classList.toggle('on',(b.dataset.m==='adsr')===a));k.classList.toggle('on',a)}
  w.onclick=e=>{const b=e.target.closest('[data-m]');if(!b)return;e.stopPropagation();pushHist();if(!S.chopHold||typeof S.chopHold!=='object')S.chopHold={};const t=id();
    if(b.dataset.m==='adsr'){S.chopHold[t]=1;env()}else delete S.chopHold[t];save();paint();toast(b.dataset.m==='adsr'?'adsr · the part follows the envelope, held pads and steps let go':'one shot · the part plays to its end')};
  setInterval(()=>{if(typeof SE!=='undefined'&&SE.open)paint()},300);
})();
