/* ================= (v382) LIGHT MODE: the menu's old colour worlds (Velvet, Acid, Chrome, Gul, Mörk, Sunset – from the glass look,
   they only changed the background) are gone; in their place one button: light / dark. Light turns the whole studio look light:
   the page is drawn inverted with the hues turned back, so the track colours keep their hue. The BLONDA yellow cannot survive
   that turn (it falls outside what the filter can draw), so in light mode the accent is a dark amber. Pictures and video are
   turned back. Saved on the device (localStorage seq3-light), not in the project. A first version: a real light theme with the
   exact yellow needs its own colours in every piece. ================= */
(()=>{
  const KEY='seq3-light';let on=false;try{on=localStorage.getItem(KEY)==='1'}catch(e){globalThis.__el&&globalThis.__el(e)}
  const st=document.createElement('style');st.textContent=`
/* (v383) retro grey, not white: the light page is toned down and a little warm (like grey hardware) */
html.light{filter:invert(1) hue-rotate(180deg) brightness(.86) sepia(.12) contrast(.96);background:#0d0d0d}
html.light :is(img,video,picture){filter:contrast(1.04) brightness(1.16) invert(1) hue-rotate(180deg)}
.dock-set #lmBtn{width:auto;min-width:96px}
#palBtn{display:none!important}`;document.head.appendChild(st);
  let btn=null;
  function set(v){on=!!v;document.documentElement.classList.toggle('light',on);try{localStorage.setItem(KEY,on?'1':'0')}catch(e){globalThis.__el&&globalThis.__el(e)}
    if(btn){btn.textContent=on?'light':'dark';btn.setAttribute('aria-pressed',on?'true':'false')}}
  /* the button, where the colour worlds were (palBtn stays hidden: other pieces still write the world's name into it) */
  const pal=document.getElementById('palBtn');
  if(pal){btn=document.createElement('button');btn.className=pal.className;btn.id='lmBtn';btn.title='Light or dark';pal.after(btn);
    btn.onclick=()=>{set(!on);toast(on?'light mode':'dark mode')}}
  set(on);window.__lightMode=set;
})();
