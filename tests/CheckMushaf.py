"""Offline page, verse and glyph coverage. Needs fonttools, brotli."""
import json
from pathlib import Path
from fontTools.ttLib import TTFont
assets=Path(__file__).resolve().parents[1]/'app/src/main/assets'
txt=(assets/'quran.js').read_text()
def read(a,b):
 return json.loads(txt.split(a+'=',1)[1].split(','+b+'=',1)[0])
chap=read('SUR','VERSE')
verses=read('VERSE','PAGES')
pages=read('PAGES','JUZ')
assert len(verses)==6237 and len(pages)==605 and len(chap)==115
n=0;bad=[];chars=0
for s,c in enumerate(chap[1:],1):
 for v in range(1,c[3]+1):
  n+=1
  assert verses[n][0:2]==[s,v] and len(verses[n][4])
seen=[]
for p, (start,end,lines) in enumerate(pages[1:],1):
 cmap=TTFont(assets/'qpc'/('p%03d.woff2'%p)).getBestCmap()
 actual=[]
 for row in lines:
  if not isinstance(row,list):continue
  for i,words in row:
   assert verses[i][2]==p
   if not actual or actual[-1]!=i:actual.append(i)
   for ch in words:
    if ch.isspace():continue
    chars+=1
    if ord(ch) not in cmap:bad.append([p,i,ord(ch)])
 assert actual==list(range(start,end+1))
 seen+=actual
assert seen==list(range(1,6237))
print('114 chapters, 604 pages, 6236 verses;',chars,'non-space print glyphs checked;',len(bad),'missing.',bad[:10])
assert not bad
