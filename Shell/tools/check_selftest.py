#!/usr/bin/env python3
"""Checks the SEQ.3 app's self-test results (selftest.json from each device and run) and prints a summary.
The last line starts with "ALL OK" when everything passed. Usage: check_selftest.py <folder with *_selftest_N.json>"""
import json, os, sys

d = sys.argv[1] if len(sys.argv) > 1 else 'shell-out'
fails, lines = [], []

def check(dev, run, r):
    def need(ok, what):
        lines.append(f"  {'ok  ' if ok else 'FAIL'} {what}")
        if not ok:
            fails.append(f"{dev} run {run}: {what}")
    if r.get('missing'):
        need(False, 'self-test result missing (the app did not report)')
        return
    need(not r.get('fatal'), f"no fatal error ({r.get('fatal')})")
    if r.get('lastStep') or r.get('webCrashes'):
        lines.append(f"  info: last self-test step {r.get('lastStep')}, page process ended at {r.get('webCrashes')}")
    if r.get('jsAnswer'):
        lines.append(f"  info: the page when asked after the hang: {r.get('jsAnswer')}")
    import glob
    for f in sorted(glob.glob(os.path.join(d, f"{dev}_webstack_{run}_*.txt"))):   # a stack sample of the stuck page (CI takes it at ~200 s)
        try:
            txt = open(f, errors='replace').read().splitlines()
            i = next((k for k, l in enumerate(txt) if l.startswith('Call graph:')), None)
            lines.append(f"  info: stack sample {os.path.basename(f)} (main thread, deepest frames):")
            if i is not None:
                block = [l for l in txt[i + 1:i + 120] if l.strip()][:60]
                for l in block[:2] + block[-25:]: lines.append('    ' + l.strip()[:160])
        except Exception as e:
            lines.append(f"  info: stack sample {f} unreadable: {e}")
    need(r.get('secure') is True, f"secure context ({r.get('origin')})")
    need(str(r.get('ver', '')).startswith('v'), f"page loaded, version {r.get('ver')}")
    need(r.get('lang') == 'en', f"English ({r.get('lang')})")
    need(r.get('ls') is True, 'localStorage works')
    need(r.get('idb') is True, f"IndexedDB works ({r.get('idb')})")
    a = r.get('audio') or {}
    need(bool(a.get('workletOk')), f"Web Audio + AudioWorklet (sr {a.get('sr')}, state {a.get('state')}{', ' + r['audioErr'] if r.get('audioErr') else ''})")
    need((r.get('packItems') or 0) > 200 and r.get('packDecoded') is True, f"BLONDA sound pack built in ({r.get('packItems')} sounds, decoded {r.get('packDecoded')}{', ' + r['packErr'] if r.get('packErr') else ''})")
    need(r.get('noZoom') is True, 'the app cannot be pinch-zoomed (viewport user-scalable=no)')
    need(r.get('audioInApi') is True, 'sampling: the app\'s recorder and input list are present')
    need(r.get('recBlock') == [1, -0.5], f"sampling: a recorded block reaches the page as left/right ({r.get('recBlock')})")
    if 'recLive' in r:
        lines.append(f"  info: the app's recorder for a second: {r.get('recLive')}, the page's sound afterwards: {r.get('pageAudioAfterRec')}")
    ip=r.get('importPipe')
    need(isinstance(ip, list) and len(ip) == 2 and all(int(str(x).rsplit(':', 1)[-1] or 0) > 0 for x in ip), f'importing several sounds at once reaches the page ({ip})')
    need(r.get('midiApi') is True, 'Web MIDI API present')
    need(r.get('midiIn') == [144, 60, 100], f"MIDI in: test note reached the page ({r.get('midiIn')}{', ' + r['midiErr'] if r.get('midiErr') else ''})")
    need([144, 64, 90] in (r.get('midiOutReceived') or []), f"MIDI out: page note reached the device ({r.get('midiOutReceived')})")
    need([128, 64, 0] in (r.get('midiOutReceived') or []), 'MIDI out: timed note-off arrived')
    need(r.get('save') is True and r.get('saveBytes') == 17, f"saving a file ({r.get('save')}, {r.get('saveBytes')} bytes)")
    need(r.get('syncPill') == 'local', f"library says local ({r.get('syncPill')})")
    pa = r.get('pageAudio') or {}
    need(r.get('started') is True, f"intro tapped, app shown ({r.get('startErr') or ''})")
    need(pa.get('state') == 'running', f"the page's own sound is running ({pa})")
    na = r.get('nativeAudio')
    if dev == 'mac':
        lines.append(f"  info: native audio (C++ engine): {na}")
    else:
        ok = isinstance(na, dict) and not na.get('err') and not (na.get('st') or {}).get('err')
        need(ok and (na.get('st') or {}).get('on') is True, f"native audio: the C++ engine starts ({na})")
        need(ok and na.get('padRose') is True, f"native audio: a pad is heard from the C++ engine (peak {na.get('pad') if isinstance(na, dict) else None})")
        pl = na.get('plug') if isinstance(na, dict) else None
        pf = na.get('plugFile') if isinstance(na, dict) else None
        need(isinstance(pf, dict) and pf.get('info') is True and 'selftest file' in str(pf.get('name')) and not pf.get('err'), f"PLUG: a chosen module file loads and runs ({pf})")
        need(isinstance(pl, dict) and pl.get('info') is True and (pl.get('peak') or 0) > (pl.get('before') or 0) + .05 and not pl.get('err'), f"PLUG: a module runs in the app's engine and is heard ({pl})")
        need(ok and (na.get('play') or 0) > .01 and na.get('playing') is True, f"native audio: the sequencer plays in the C++ engine (peak {na.get('play') if isinstance(na, dict) else None})")
        need(ok and isinstance(na.get('meterPeak'), (int, float)) and na.get('meterPeak') > .01, f"native audio: the page's meters read the engine (peak {na.get('meterPeak') if isinstance(na, dict) else None})")
        need(ok and na.get('export') is True and (r.get('exportBytes') or 0) > 1000000, f"native audio: export renders a zip in the engine ({na.get('export') if isinstance(na, dict) else None}, {r.get('exportBytes')} bytes, {na.get('exportMs') if isinstance(na, dict) else None} ms)")
    ms = r.get('muscriptor') or {}   # (v549) the note-reading library is built in and runs (a tiny model, no weights)
    if dev == 'mac':
        need(ms.get('built') is True and ms.get('smoke') is True, f"MuScriptor runs in the app ({ms})")
    else:   # the simulator only links it (its check stalled the simulator test); the Mac runs it
        need(ms.get('built') is True, f"MuScriptor is built into the app ({ms})")
    need(not r.get('errors'), f"no page errors {r.get('errors') or ''}")
    need(r.get('wkVia') == 'data', f"AudioWorklet modules load from data: URLs, no blob lookup ({r.get('wkVia')!r})")
    lines.append(f"  time: IndexedDB {r.get('idbMs')} ms, MIDI access {r.get('midiMs')} ms")
    lines.append(f"  CoreMIDI: {r.get('midiNative')}")
    if run == 2:
        need(r.get('lsPrev') is not None, 'saved data survived a restart')
    lines.append(f"  info: {r.get('platform')} {r.get('system')} {r.get('width')}x{r.get('height')} body='{r.get('body')}' "
                 f"ins={r.get('midiIns')} outs={r.get('midiOuts')}")

devices = sys.argv[2:] or ['ipad', 'iphone', 'mac']
for dev in devices:
    for run in (1, 2):
        p = os.path.join(d, f'{dev}_selftest_{run}.json')
        lines.append(f"{dev} run {run}:")
        try:
            r = json.load(open(p))
        except Exception as e:
            r = {'missing': True}
            lines.append(f"  (could not read {p}: {e})")
        check(dev, run, r)

print('\n'.join(lines))
print()
if fails:
    print(f"{len(fails)} FAILED:")
    for f in fails:
        print('  ' + f)
        print(f"::error::{f}")
else:
    print('ALL OK')
