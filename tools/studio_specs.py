#!/usr/bin/env python3
"""Plockar ut SEQ.3:s synthbeskrivningar ur seq3/src till Studio/Resources/seq3specs.js (STUDIO kör dem med JavaScriptCore):
ENG (motorer, rattar med etiketter och värdeformat, val), RS_EXTRA och RS_SEC (den stora synthens sektioner), DEFS (standardvärden),
DEF_P (spårens grundrattar) och hjälpfunktionerna de behöver. Inget skrivs om för hand: kör om efter ändringar i SEQ.3."""
import re, sys, os
R = os.path.join(os.path.dirname(__file__), '..')
src = lambda f: open(os.path.join(R, 'seq3/src', f), encoding='utf-8').read()
def block(text, start):
    i = text.index(start); j = text.index('{', i); d = 0
    for k in range(j, len(text)):
        c = text[k]
        if c == '{': d += 1
        elif c == '}':
            d -= 1
            if d == 0:
                e = k + 1
                while e < len(text) and text[e] in ';': e += 1
                return text[i:e]
    raise SystemExit('unbalanced ' + start)
def line(text, start):
    i = text.index(start); return text[i:text.index('\n', i)]
e213 = src('213-fx-rack-effects-you-choose-from-a-librar.js')
e105, e188, e102 = src('105-instrument-engines.js'), src('188-the-full-synth-riktig-synth-seq-3-v134.js'), src('102-drum-models-alternative-voices-per-drum.js')
parts = [
  '/* GENERERAD av tools/studio_specs.py ur seq3/src – ändra inte här. */',
  line(src('109-bris-6-voice-poly-analog-one-vco-sub-per.js'), 'const brT='),
  line(src('106-sh-101-clone-modulator-tri-sq-rand-noise.js'), 'const shT='),
  line(e105, 'const pc=v=>'), line(e105, 'const FM_R='), line(e105, 'function acidHz('),
  block(e105, 'const ENG={'), "ENG.wave={name:'Wave',tag:'serum 2 presets · app engine',dot:'#7FE3D0',ps:[],opts:[]};",
  line(e105, 'const ENG_ORDER=').split(';if(')[0] + ";ENG_ORDER.splice(1,0,'wave');",
  line(e188, 'const pcF='), block(e188, 'const RS_EXTRA={'), block(e188, 'const RS_SEC={'), line(e188, 'const RS_WAVE='),
  block(e102, 'const DEF_P={'), block(e102, 'const DEFS={'),
  '/* FX-racket (213) */', line(e213, 'const SYNC_LFO='), line(e213, 'const P=(k,l,min,max,def,o)'), line(e213, 'const CAT='), line(e213, 'const MIX='),
  block(e213, 'const DEFS={').replace('const DEFS={', 'const FXDEFS={', 1), line(e213, 'const ORDER=').replace('const ORDER=', 'const FX_ORDER=', 1),
  "function studioFx(){return {order:FX_ORDER,cat:CAT,defs:Object.fromEntries(FX_ORDER.map(t=>[t,{n:FXDEFS[t].n,cat:FXDEFS[t].cat,init:FXDEFS[t].init||{},ps:FXDEFS[t].ps.map(q=>({k:q.k,l:q.l,min:q.min,max:q.max,def:q.def,u:q.u||'',log:q.log?1:0,int:q.int?1:0,step:q.step||0,opts:q.opts||null}))}]))}}",
  '''/* STUDIO: rattarna för en motor som enkel data (formatet görs med fmt) */
function studioParams(e){const D=ENG[e]||{},seen=new Set(),out=[];(D.ps||[]).concat(D.adv||[],RS_EXTRA[e]||[]).forEach(q=>{if(!seen.has(q.k)){seen.add(q.k);out.push({k:q.k,l:q.l,max:q.max==null?1:q.max,step:q.step||0})}});return out}
function studioEngine(e){const D=ENG[e]||{};return {name:D.name||e,tag:D.tag||'',dot:D.dot||'#EDEBE3',params:studioParams(e),opts:(D.opts||[]).map(o=>({k:o.k,ch:o.ch})),sections:RS_SEC[e]||null,defs:e==='analog'?DEFS.synth.bass:(DEFS.eng[e]||{})}}
function studioFmt(e,k,v){const q=(ENG[e]&&(ENG[e].ps||[]).concat(ENG[e].adv||[]).find(x=>x.k===k))||(RS_EXTRA[e]||[]).find(x=>x.k===k);if(!q||!q.f)return String(Math.round(v*100))+'%';try{const r=q.f(v);return r[0]+(r[1]?' '+r[1]:'')}catch(_){return String(v)}}
function studioAll(){return {order:ENG_ORDER,engines:Object.fromEntries(ENG_ORDER.concat(['enkel','smp']).map(e=>[e,studioEngine(e)])),defP:DEF_P}}''']
out = os.path.join(R, 'Studio/Resources/seq3specs.js')
open(out, 'w', encoding='utf-8').write('\n'.join(parts) + '\n')
print('wrote', out)
