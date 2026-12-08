# Move finished eye-level plates into the film's assets (run with python3 -I). usage: swap_eye.py <plates_eye> <film assets/plates> <id:frames>...
import os, sys, shutil, json, glob
SRC, DST = sys.argv[1], sys.argv[2]
man = json.load(open(f'{DST}/manifest.json'))
for spec in sys.argv[3:]:
    k, n = spec.split(':'); n = int(n)
    have = len(glob.glob(f'{SRC}/{k}/*.jpg'))
    if have != n: print('not ready', k, have, '/', n); continue
    if man.get(k, {}).get('eye'): continue
    shutil.rmtree(f'{DST}/{k}', ignore_errors=True); shutil.copytree(f'{SRC}/{k}', f'{DST}/{k}')
    man[k] = {'n': n, 'ext': 'jpg', 'eye': 1}; print('swapped', k, n)
json.dump(man, open(f'{DST}/manifest.json', 'w'), indent=1)
