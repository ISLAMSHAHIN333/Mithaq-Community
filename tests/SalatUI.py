from Interface import browser,click,shot
for width in [360,320]:
 with browser(width,790) as p:
  js=p.evaluate
  def hit(a):click(p,a)
  hit('welcome');hit('enableService')
  js("""cycle(true);put('pray',{name:'دمشق',lat:33.51,lon:36.29,tz:'Asia/Damascus',asr:1,high:7,method:'mwl',adj:{}});go('prayers')""")
  hit('go:salSettings')
  p.locator("#sa_lead").fill("37")
  js('cycle()')
  shot(p,'cfg')
  hit('saSaveCfg')
  assert js('salCfg().lead')==37
  hit('salToday');hit('saPrev')
  for n,parts in [('fajr',[2]),('dhuhr',[4,2]),('asr',[]),('maghrib',[2]),('isha',[2]),('duha',[])]:
   hit('saEdit:'+n);hit('saPresent')
   for k in parts:hit('saPart:'+str(k))
  assert js("salTotals(salRead(salDay))")==dict(done=5,paid=0,miss=0,sun=12)
  js('scrollTo(0,0)');shot(p,'salat'+str(width))
  assert js('document.documentElement.scrollWidth')<=width
  hit('saEdit:dhuhr');hit('saMiss')
  assert js('salDebts().length')==1 and js('salTotals(salRead(salDay)).sun')==6
  hit('go:salDebts');hit('saDebt:'+js('salDay')+'_dhuhr');hit('saPaid')
  assert js('salDebts().length')==0
  js("""go('home');Date.now=()=>1798805940000-37*60000;mock.salatPending='2027-01-01_dhuhr';mock.salatCard='2027-01-01_asr_0';salWait=0;cycle()""")
  assert 'الظهر' in p.locator('#saTitle').inner_text()
  assert '٣٧' in p.locator('#saRemainder').inner_text()
  shot(p,'ask');hit('saLater')
  assert js("salRead('2027-01-01').dhuhrLater-Date.now()")==300000
  js("mock.salatPending='';mock.salatCard='2027-01-01_asr_1';mock.playingAdhan=true;Date.now=()=>1798805940000;salWait=0;cycle()")
  hit('saMute')
  assert js("calls.some(c=>c[0]==='muteAdhan')&&salEdit.k==='asr'")
  hit('saPresent')
  assert js("salRead('2027-01-01').asr")==1
  js("salWait=0;mock.playingAdhan=false;mock.salatCard='2027-01-01_dhuhr_1';Date.now=()=>1798796280000;cycle()")
  assert js("salEdit.kind==='at'")
  js("mock.salatPending='2027-01-01_dhuhr';Date.now=()=>1798796580000;cycle()")
  assert js("salEdit.kind==='ask'")
  hit('saPresent');hit('saPart:2');hit('saPart:0')
  assert js("salRead('2027-01-01').dhuhrPre===2&&salRead('2027-01-01').dhuhrPost===0")
  js("mock.salatPending='';mock.salatCard='';mock.openSalat='';salDay='2027-01-01';go('salLedger');exportCsv()")
  assert js("calls.some(c=>c[0]==='csv'&&c[1].includes('قبل الظهر'))")
  print('Salat UI passed',width)
