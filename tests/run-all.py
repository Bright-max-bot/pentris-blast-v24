#!/usr/bin/env python3
"""Runs every end-to-end test in tests/e2e against the test server (default http://localhost:8790) and prints a summary.
Start the server first:  cd tests/harness && node mock.js & node server.js &   (PB_INDEX picks which build is served)
Usage: python3 tests/run-all.py [out_dir] [name_filter]"""
import subprocess, sys, os, re, json, time
here = os.path.dirname(os.path.abspath(__file__)); out = sys.argv[1] if len(sys.argv) > 1 else os.path.join(here, 'results')
flt = sys.argv[2] if len(sys.argv) > 2 else ''
os.makedirs(out, exist_ok=True); rows = []
for f in sorted(os.listdir(os.path.join(here, 'e2e'))):
    if not (f.startswith('t_') and f.endswith('.py')) or flt not in f: continue
    t0 = time.time()
    try:
        r = subprocess.run([sys.executable, f], cwd=os.path.join(here, 'e2e'), capture_output=True, text=True, timeout=240); txt = r.stdout + r.stderr; code = r.returncode
    except subprocess.TimeoutExpired as e:
        txt = (e.stdout or b'').decode() if isinstance(e.stdout, bytes) else (e.stdout or ''); txt += '\nTIMEOUT'; code = -9
    open(os.path.join(out, f + '.log'), 'w').write(txt)
    fails = len(re.findall(r'^FAIL ', txt, re.M)); passes = len(re.findall(r'^PASS', txt, re.M)); tb = 'Traceback' in txt or 'TIMEOUT' in txt
    errs = re.findall(r'(?:errs|errors)\s*[:=]?\s*(\[.*?\])', txt)
    page_err = any(e not in ('[]',) for e in errs)
    status = 'ERROR' if tb else ('FAIL' if fails else ('PAGE-ERRORS' if page_err else 'ok'))
    rows.append((f, status, passes, fails, round(time.time() - t0)))
    print(f'{f:28} {status:12} pass={passes:3} fail={fails:2} {round(time.time()-t0):4}s', flush=True)
json.dump(rows, open(os.path.join(out, 'summary.json'), 'w'))
