#!/usr/bin/env python3
"""Hämtar Orbits generator (DUNK, SEQ.3-bit 233b) ordagrant till STUDIO: Studio/Resources/orbitgen.js.
STUDIO kör den i JavaScriptCore (OrbitGen.swift), så nya mönster och ljud blir exakt som i SEQ.3.
Kör igen när 233b ändras: python3 tools/studio_orbit.py"""
import os, re
R = os.path.dirname(os.path.abspath(__file__)) + "/.."
src = open(R + "/seq3/src/233b-dunk-drum-machine.js").read().split("\n")
eu = [l for l in open(R + "/seq3/src/122-orbit-module.js").read().split("\n") if l.startswith("function euclid")][0]
def idx(pred, start=0):
    for i in range(start, len(src)):
        if pred(src[i]): return i
    raise SystemExit("hittar inte rad i 233b")
a = idx(lambda l: l.strip().startswith("const MAP="))
st = idx(lambda l: l.strip().startswith("const st=()=>"))
st_end = idx(lambda l: l.rstrip().endswith("return d};"), st)
ob = idx(lambda l: l.strip().startswith("const ost=()=>"))
ob_end = idx(lambda l: l.rstrip().endswith("return o};"), ob)
sy = idx(lambda l: l.strip().startswith("const STYLES="))
gs = idx(lambda l: l.strip().startswith("function genSound("), sy)
end = idx(lambda l: "function msg(" in l, gs)
while end > gs and not src[end - 1].strip().startswith("/*") and False: end -= 1
kits_end = idx(lambda l: l.strip().startswith("const GROOVES="), a)
gro_end = idx(lambda l: l.rstrip().endswith("]];"), kits_end)
# bara det som behövs: konstanter, kit, grooves, st, ost, generatorn (utan sidans UI och ljud)
pu = idx(lambda l: l.strip().startswith("function putE("), sy)
ro = idx(lambda l: l.strip().startswith("const ROLE="), pu)
body = src[a:gro_end + 1] + src[st:st_end + 1] + src[ob:ob_end + 1] + src[sy:pu + 1] + src[ro:end]
body = [l for l in body if not l.strip().startswith("/* (v356)")]
out = ["/* GENERERAD av tools/studio_orbit.py ur seq3/src/233b-dunk-drum-machine.js och 122 (euclid) – ändra inte här. */",
       "var S = {};", eu] + body + [
"""function studioOrbit(json, what, sty) {
  S = JSON.parse(json); st(); var o = ost();
  if (what !== 's') { o.sty = sty; genPattern(sty); }
  if (what !== 'p') genSound();
  return JSON.stringify({orb: S.orb, dunk: S.dunk});
}
function studioOrbitInfo() { return JSON.stringify({styles: STYLES, map: MAP}); }"""]
open(R + "/Studio/Resources/orbitgen.js", "w").write("\n".join(out) + "\n")
print("orbitgen.js", sum(len(l) for l in out), "tecken")
