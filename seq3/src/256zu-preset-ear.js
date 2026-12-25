/* ================= (v497) The ear: hear a preset when you change to it, or not =================
   Victory: "när man byter presets att man kan välja att inte höra varje gång man byter, kan alltid vara en liten ikon med
   ett öra bredvid". A small ear sits beside every place a synth preset is changed: the synth screen's PRESET button (189),
   the preset browser's top row (256zi), and Wave's ‹ preset › on the synth card (256zf) and in its editor (256zg).
   Ear on (default): the new sound plays one note when you change, as before. Ear off (the ear is crossed out): it changes
   silently; "▶ note" and the keys still play it.
   Connections: one choice for the whole app, kept on this device (localStorage "blonda.prehear"; a preference, not part of
   a song, so not in the project, undo or the native engine). It only decides whether the preview note is asked for after a
   preset change; the header's ♪ (170: all the little sounds) still wins when it is off. Every ear shows the same state
   through a class on <body> (ear-off), so none of them needs repainting. The mark is our own drawing, no emoji.
   window.__ear = {on(), set(v), btn(cls)}. ================= */
(()=>{
  const on=()=>{try{return localStorage.getItem('blonda.prehear')!=='0'}catch(e){return true}};
  const paint=()=>{const v=on();document.body.classList.toggle('ear-off',!v);document.querySelectorAll('.ear-b').forEach(b=>{b.setAttribute('aria-pressed',v?'true':'false');b.title=v?'Hear each preset when you change · tap to change silently':'Presets change silently · tap to hear each one'})};
  const set=v=>{try{localStorage.setItem('blonda.prehear',v?'1':'0')}catch(e){globalThis.__el&&globalThis.__el(e)}paint();try{toast(v?'presets · heard when you change':'presets · change silently')}catch(e){globalThis.__el&&globalThis.__el(e)}};
  const SVG='<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4.2 6.6a3.9 3.9 0 0 1 7.8 0c0 2.1-1.9 2.6-1.9 4.5a2.4 2.4 0 0 1-4.4 1.3"/><path d="M6.3 6.8a1.8 1.8 0 0 1 3.6 0c0 .9-.9 1.2-.9 2.1"/><path class="ear-sl" d="M2.6 2.6l10.8 10.8"/></svg>';
  const btn=cls=>{const b=document.createElement('button');b.type='button';b.className=(cls?cls+' ':'')+'ear-b';b.setAttribute('data-noi18n','');b.setAttribute('aria-label','Hear presets when changing');b.innerHTML=SVG;
    b.addEventListener('click',e=>{e.stopPropagation();set(!on())});setTimeout(paint,0);return b};
  const css=document.createElement('style');css.textContent=`
.ear-b{display:inline-flex!important;align-items:center;justify-content:center;flex:none;padding-left:9px!important;padding-right:9px!important;min-width:32px;cursor:pointer}
.ear-b svg{display:block;flex:none}
.ear-b .ear-sl{display:none}
body.ear-off .ear-b .ear-sl{display:block}
body.ear-off .ear-b svg{opacity:.5}
.pb-ear{width:34px;height:34px;border:0;border-radius:50%;background:rgba(255,255,255,.07);color:inherit;padding:0!important}`;document.head.appendChild(css);
  /* (v546) added to the loop ear (256zc: analyze, stems, midi, fit …), not in its place: replacing it left the assistant's
     analyze_audio, stems, transcribe and check_fit without their ear since v497 */
  window.__ear=Object.assign(window.__ear||{},{on,set,btn});
  /* the synth screen: beside its PRESET button */
  try{const p=document.querySelector('#rs .rs-top [data-a="pre"]');if(p)p.after(btn('rs-pb'))}catch(e){globalThis.__el&&globalThis.__el(e)}
  paint();
})();
