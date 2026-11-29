#!/bin/sh
# Dump visible UI nodes: text | content-desc | bounds
export MSYS_NO_PATHCONV=1 PYTHONIOENCODING=utf-8
S="$(cygpath -w "${TMPDIR:-/tmp}")"
adb shell uiautomator dump /sdcard/u.xml >/dev/null && adb pull /sdcard/u.xml "$S/u.xml" >/dev/null
python -c "
import re,sys;x=open(sys.argv[1],encoding='utf-8').read()
for t,d,b in re.findall(r'text=\"([^\"]*)\"[^>]*content-desc=\"([^\"]*)\"[^>]*bounds=\"([^\"]*)\"',x):
  if t or d: print(t,'|',d,'|',b)" "$S/u.xml" | head -n "${1:-40}"
