#!/usr/bin/env python3
"""Bump the ?v=N cache-buster on every file reference (run before each push, or phones keep old files)."""
import re, pathlib
root = pathlib.Path(__file__).resolve().parent.parent
files = [root / 'index.html', *sorted((root / 'js').glob('*.js'))]
cur = max(int(m) for f in files for m in re.findall(r'\?v=(\d+)', f.read_text()))
for f in files:
    f.write_text(re.sub(r'\?v=\d+', f'?v={cur + 1}', f.read_text()))
print(f'v{cur} → v{cur + 1}')
