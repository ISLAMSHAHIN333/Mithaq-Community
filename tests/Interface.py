from playwright.sync_api import sync_playwright
from pathlib import Path
from contextlib import contextmanager
import sys,os
a=Path(__file__).resolve().parents[1]/'app/src/main/assets'
@contextmanager
def browser(width=393,height=840):
 with sync_playwright() as pw:
  b=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM'),args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'])
  p=b.new_page(viewport={'width':width,'height':height},device_scale_factor=1,locale='ar',has_touch=True)
  errors=[]
  p.on('pageerror',lambda m:(print('error',str(m)[:300]),errors.append(str(m))))
  p.on('console',lambda m:print(m.type,m.text[:200]) if m.type=='error' else None)
  p.add_init_script('''window.db={};window.calls=[];window.mock={running:false,enabled:false,notify:true,screen:true,battery:true,overlay:true,alarm:true,api:35,maker:"Redmi",due:"",qMs:0,dMs:0,continuous:0,hold:0,visible:true,audio:{status:"idle",sizes:{},reader:0,id:""}};window.Device={inCall:()=>!!mock.calling,act(k,v){calls.push([k,v]);if(k==='finish')mock.due='';if(k==='start')mock.enabled=mock.running=true;if(k==='snooze')mock.due='';if(k==='dial'&&!mock.calling){mock.due='';window.nativeEvent('dialOpened')}},state(){return JSON.stringify(mock)},get(k){return db[k]||""},save(k,v){db[k]=v},all(){return JSON.stringify(db)}}''')
  p.goto((a/'index.html').as_uri())
  p.set_default_timeout(8000)
  p.wait_for_timeout(250)
  yield p
  b.close()
  assert not errors,errors

def click(p,a):p.locator('[data-a="'+a+'"]').first.click()
def shot(p,name):
 if 'SHOTS' in os.environ:p.screenshot(path=os.environ['SHOTS']+'/'+name+'.png')
if __name__=='__main__':
 with browser(386,860) as p:
  js=p.evaluate
  def hit(a):click(p,a)
  shot(p,'first')
  hit('welcome');hit('enableService');js('cycle(true)');shot(p,'home')
  assert js('screen')=='home'
  js('C.pages=2;mock.due="q";cycle()')
  assert js("inTask()&&!$('#decide button')&&book.page===1&&qTime()<=90")
  js('nativeEvent("back")');assert js("inTask()")
  def timeup():js('book.until=Date.now()-5;bookTimer()')
  timeup();hit('finishPage');assert js('inTask()&&book.page===2&&qTime()>0&&stat().pages===1')
  for i in range(3):
   timeup();hit('skip');assert js('stat().skips')==i+1
   js('ignoreUntil=0;mock.due="q";cycle()');assert js('book.page')==2
  timeup();assert not p.locator('[data-a="skip"]').count()
  hit('finishPage');assert js('book.page')==3 and js('qTime()')>0
  p.wait_for_timeout(500);shot(p,'reader');timeup();hit('finishPage')
  assert js('!locked&&screen==="home"&&stat().pages===3')
  print('90-second gate, multi-page, retry and 3 daily skips passed')
  hit('go:plans');hit('plan:new');p.fill('#pt','التكرار');p.select_option('#pType','repeat');p.fill('#pc','8');p.fill('#pr','2');hit('savePlan')
  assert js('plans.length===2&&plans[1].cursor===8')
  assert js('()=>{let x=copy(plans[1]);advance(x,8);if(x.cursor!==8)return false;advance(x,8);return x.cursor===9}')
  assert js('()=>{let x=newPlan();x.cursor=500;for(let i=0;i<603;i++)advance(x,x.cursor);if(x.laps!==0)return false;advance(x,x.cursor);return x.laps===1&&x.cursor===1}')
  print('Parallel plans, repeats and 604 distinct page rule passed')
  hit('go:list');hit('group:own');hit('add');p.fill('#zt','ذكر تجريبي');p.fill('#zx','الحمد لله');p.fill('#zn','3');hit('saveZ')
  assert js('A.own.length===1&&A.own[0].grade==="شخصي"')
  hit('group:am');hit('enable:0');assert js('A.am[0].on&&!pendingDay().az.am[0].on')
  hit('go:settings');hit('go:timing');p.fill('#seconds','45');hit('saveTiming')
  assert js('C.seconds===90&&pendingDay().cfg.seconds===45')
  print('Custom entry and delayed reductions passed')
  js("C.amB=0;C.amE=1440;mock.due='am';ignored='';cycle()")
  shot(p,'am');hit('tick');assert js("periodCurrent().id==='am1'&&total()===1")
  hit('undo');assert js("periodCurrent().id==='am0'&&total()===0")
  js("previous=0;tapPeriod();tapPeriod()");assert js("total()===1")
  js("locked='';startTask('am')");assert js("periodCurrent().id==='am1'")
  js("C.amE=0;mock.due='';cycle()")
  assert js("!locked&&screen==='home'&&!slot('am').done")
  print('Saved morning position, debounce, undo and expiry passed')
  hit('beads');p.fill('#custom','لا حول ولا قوة إلا بالله');p.fill('#goal','33');hit('startBeads')
  js('for(let i=0;i<5;i++){previous=0;beadHit(1)}');shot(p,'beads');hit('unhit');hit('saveBeads');hit('resumeBeads')
  assert js('ongoing.count===4&&total()===5')
  hit('finishBeads');assert js('total()===5&&!get("tas")')
  hit('back');hit('go:stats');shot(p,'stats');hit('csv')
  assert js('calls.some(x=>x[0]==="csv"&&x[1].includes(day()))')
  print('Bead balance, session resume and CSV passed')
  js('C.emergency=1;mock.due="q";ignored="";cycle()')
  pre=js('book.page');u=p.locator('#urgent');u.scroll_into_view_if_needed();u.hover()
  p.mouse.down();p.wait_for_timeout(1320);p.mouse.up()
  assert js('!locked&&stat().emergency===1&&stat().skips===3&&get("q").page')==pre
  print('Emergency hold keeps current page, no skip credit consumed')
  js('enterBook("",604)');p.wait_for_timeout(350);shot(p,'end');hit('format')
  assert js('document.querySelectorAll(".flow .ayah").length===15')
  hit('play');assert js('JSON.parse(calls.filter(x=>x[0]==="audio").pop()[1]).ids.pop()==="114006"')
  js("go('media')");p.select_option('#part','0');hit('download');hit('yes')
  assert js('JSON.parse(calls.filter(x=>x[0]==="audio").pop()[1]).ids.length===6236')
  print('Last page, streaming request and complete offline download request passed')
