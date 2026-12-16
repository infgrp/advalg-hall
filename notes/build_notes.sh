#!/bin/bash
# 강의노트 PDF 만들기: bash notes/build_notes.sh [r01 r02 ...]  →  public/notes/rNN.pdf
cd "$(dirname "$0")"; mkdir -p ../public/notes _build
list="$*"; [ -z "$list" ] && list=$(ls r[0-9][0-9].tex | sed 's/\.tex//')
for r in $list; do
  latexmk -xelatex -interaction=nonstopmode -halt-on-error -outdir=_build "$r.tex" >_build/$r.console.txt 2>&1 \
    && cp _build/$r.pdf ../public/notes/$r.pdf && echo "ok $r" || { echo "FAIL $r"; grep -m5 -A3 '^!' _build/$r.log; }
done
