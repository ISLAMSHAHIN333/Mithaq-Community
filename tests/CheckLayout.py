"""Check that the browser loads every QPC font and fits all printed lines."""
from Interface import browser
import sys
width=int(sys.argv[1]) if len(sys.argv)>1 else 360
with browser(width=width,height=800) as p:
 p.set_default_timeout(15000)
 p.evaluate("()=>{book={page:3,task:false};screen='read';render()}")
 count=0
 for i in range(1,605,30):
  bad,n=p.evaluate("""async n=>{let bad=[], count=0;for(let i=n;i<Math.min(n+30,605);i++){book.page=i;document.querySelector('.mushaf').innerHTML=sheet();await fit();let lines=document.querySelectorAll('.ql'),l=document.querySelector('#lines');if(!l||l.style.visibility==='hidden')bad.push([i,'font']);for(let x of lines){let r=document.createRange();r.selectNodeContents(x);let b=r.getBoundingClientRect(),s=x.parentElement.getBoundingClientRect();count++;if(b.right>s.right+2||b.left<s.left-2)bad.push([i,Math.round(s.left-b.left),Math.round(b.right-s.right)])}}return [bad, count]}""",i)
  assert not bad,bad[:10]
  count+=n
 assert count==8820,count
 print(width,'CSS px, 604 pages,',count,'lines without overflow')
