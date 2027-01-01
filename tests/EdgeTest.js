'use strict'
// node tests/EdgeTest.js — Interface.py + CheckLayout.py on the installed Edge/Chrome. No downloads (Node 22+).
// Set CHROMIUM for another browser, SHOTS for a screenshot directory.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os')
const {spawn}=require('node:child_process'),{pathToFileURL}=require('node:url')
const page=pathToFileURL(path.join(__dirname,'../app/src/main/assets/index.html')).href
const exe=process.env.CHROMIUM||'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'
const sleep=ms=>new Promise(r=>setTimeout(r,ms))
function mockDevice(){
 window.db={};window.calls=[]
 window.mock={running:false,enabled:false,notify:true,screen:true,battery:true,overlay:true,alarm:true,api:35,maker:'Redmi',due:'',qMs:0,dMs:0,continuous:0,hold:0,visible:true,audio:{status:'idle',sizes:{},reader:0,id:''}}
 window.Device={inCall:()=>!!mock.calling,act(k,v){calls.push([k,v]);if(k==='finish'||k==='snooze')mock.due='';if(k==='start')mock.enabled=mock.running=true
  if(k==='dial'&&!mock.calling){mock.due='';window.nativeEvent('dialOpened')}},
  state:()=>JSON.stringify(mock),get:k=>db[k]||'',save(k,v){db[k]=v},all:()=>JSON.stringify(db)}
}
async function main(){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'mithaq-ui-'))
 const proc=spawn(exe,['--headless=new','--remote-debugging-port=0','--user-data-dir='+dir,'--no-first-run','--disable-gpu','--disable-background-networking','--disable-component-update','--disable-sync','about:blank'],{stdio:'ignore'})
 try{
  const portFile=path.join(dir,'DevToolsActivePort')
  for(let i=0;i<100&&!fs.existsSync(portFile);i++)await sleep(150)
  await sleep(200)
  const port=fs.readFileSync(portFile,'utf8').split('\n')[0]
  const tab=(await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(x=>x.type==='page')
  const ws=new WebSocket(tab.webSocketDebuggerUrl);await new Promise((r,j)=>{ws.onopen=r;ws.onerror=j})
  let id=0;const wait=new Map(),errors=[]
  ws.onmessage=m=>{const d=JSON.parse(m.data);if(d.id){wait.get(d.id)(d);wait.delete(d.id)}
   else if(d.method==='Runtime.exceptionThrown')errors.push(d.params.exceptionDetails.exception?.description||d.params.exceptionDetails.text)}
  const send=(method,params={})=>new Promise((r,j)=>{wait.set(++id,d=>d.error?j(Error(method+': '+d.error.message)):r(d.result));ws.send(JSON.stringify({id,method,params}))})
  const js=async x=>{const r=await send('Runtime.evaluate',{expression:x,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(x+' -> '+(r.exceptionDetails.exception?.description||r.exceptionDetails.text));return r.result.value}
  const ok=async x=>assert.ok(await js(x),x)
  const size=(width,height)=>send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:true})
  const hit=async a=>{await js(`(()=>{let b=document.querySelector('[data-a="${a}"]');if(!b)throw Error('missing ${a}');b.click()})()`)}
  const fill=(q,v)=>js(`(()=>{let e=document.querySelector('${q}');if(!e)throw Error('missing ${q}');e.value=${JSON.stringify(v)};e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}))})()`)
  const shot=async n=>{if(process.env.SHOTS)fs.writeFileSync(path.join(process.env.SHOTS,n+'.png'),Buffer.from((await send('Page.captureScreenshot')).data,'base64'))}
  const touch=async q=>{const p=await js(`(()=>{let e=document.querySelector('${q}');e.scrollIntoView({block:'center'});let r=e.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()`);await send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[p]})}
  const lift=()=>send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
  await send('Runtime.enable');await send('Page.enable');await size(386,860)
  await send('Emulation.setTouchEmulationEnabled',{enabled:true})
  await send('Page.addScriptToEvaluateOnNewDocument',{source:'('+mockDevice+')()'})
  const open=async()=>{await send('Page.navigate',{url:page});await sleep(1200)}
  await open()
  await hit('welcome');await hit('enableService');await js('cycle(true)');await shot('home');await ok("screen==='home'")
  // Quran gate, pages and skips
  await js('C.pages=2;mock.due="q";cycle()')
  await ok("inTask()&&!$('#decide button')&&book.page===1&&qTime()<=90")
  await js('nativeEvent("back")');await ok('inTask()')
  const timeup=()=>js('book.until=Date.now()-5;bookTimer()')
  await timeup();await hit('finishPage');await ok('inTask()&&book.page===2&&qTime()>0&&stat().pages===1')
  for(let i=1;i<4;i++){await timeup();await hit('skip');await ok('stat().skips==='+i);await js('ignoreUntil=0;mock.due="q";cycle()');await ok('book.page===2')}
  await timeup();await ok(`!document.querySelector('[data-a="skip"]')`)
  await hit('finishPage');await ok('book.page===3&&qTime()>0');await timeup();await hit('finishPage')
  await ok('!locked&&screen==="home"&&stat().pages===3');console.log('Quran gate, pages and skips passed')
  // Plans, entries, timing
  await hit('go:plans');await hit('plan:new');await fill('#pt','التكرار');await fill('#pType','repeat');await fill('#pc','8');await fill('#pr','2');await hit('savePlan')
  await ok('plans.length===2&&plans[1].cursor===8')
  await ok('(()=>{let x=copy(plans[1]);advance(x,8);if(x.cursor!==8)return false;advance(x,8);return x.cursor===9})()')
  await hit('go:list');await hit('group:own');await hit('add');await fill('#zt','ذكر تجريبي');await fill('#zx','الحمد لله');await fill('#zn','3');await hit('saveZ')
  await ok('A.own.length===1&&A.own[0].grade==="شخصي"')
  await hit('go:settings');await hit('go:timing');await fill('#seconds','45');await hit('saveTiming')
  await ok('C.seconds===90&&pendingDay().cfg.seconds===45');console.log('Plans, custom entry and delayed settings passed')
  // Morning count
  await js("C.amB=0;C.amE=1440;mock.due='am';ignored='';cycle()");await hit('tick');await ok("periodCurrent().id==='am1'&&total()===1")
  await hit('undo');await ok("periodCurrent().id==='am0'&&total()===0")
  await js('previous=0;tapPeriod();tapPeriod()');await ok('total()===1')
  // Dial button: three taps, then a real five second touch
  const again=()=>js("ignoreUntil=0;mock.calling=false;mock.due='am';cycle()")
  const before=await js('JSON.stringify([periodCurrent().id,total()])')
  for(let i=1;i<4;i++){await hit('dial');await ok(`!locked&&stat().dials===${i}`);await again();assert.equal(await js('JSON.stringify([periodCurrent().id,total()])'),before)}
  await ok(`!document.querySelector('[data-a="dial"]')&&!!$('#dialHold')`);await shot('dial-hold')
  await touch('#dialHold');await sleep(3000);await ok("holding>0");await shot('dial-holding');await lift();await sleep(200);await ok("locked==='am'&&stat().dials===3&&!holding")
  await touch('#dialHold');await sleep(2000);await js('mock.calling=true');await sleep(300);await ok("locked==='am'&&!holding&&stat().dials===3");await lift();await js('mock.calling=false')
  await touch('#dialHold');await sleep(5400);await ok("!locked&&stat().dials===4&&calls.filter(x=>x[0]==='dial').length===4");await lift()
  await again();assert.equal(await js('JSON.stringify([periodCurrent().id,total()])'),before);console.log('Dial: 3 taps, early release, incoming call and 5 s hold passed')
  await js("C.amE=0;mock.due='';cycle()");await ok("!locked&&screen==='home'&&!slot('am').done")
  // Emergency
  await js('C.emergency=1;mock.due="q";ignored="";cycle()');const at=await js('book.page')
  await touch('#urgent');await sleep(1400);await lift();await ok(`!locked&&stat().emergency===1&&stat().skips===3&&get("q").page===${at}`);console.log('Emergency hold passed')
  // Narrow layout for the new button and all Quran lines
  await size(320,640);await js("C.amE=1440;ignoreUntil=0;mock.due='am';cycle()")
  await ok("locked==='am'&&document.documentElement.scrollWidth<=innerWidth&&$('#dialHold').scrollWidth<=$('#dialHold').clientWidth");await shot('narrow')
  await js("C.amE=0;mock.due='';cycle()")
  // Quran task on a small phone: the fixed bar stays short and the end of the page scrolls clear of it.
  await size(320,568)
  for(const dials of [0,3]){
   await js(`put('log:'+day(),{...stat(),dials:${dials},skips:0});put('q',null);ignoreUntil=0;mock.due='q';cycle();scrollTo(0,0)`);await sleep(500);await shot('narrow-quran-'+dials)
   for(const over of [false,true]){
    if(over)await js('book.until=Date.now()-5;bookTimer();bookTimer()')
    const g=await js(`(()=>{let f=$('.foot');scrollTo(0,1e6);let l=$('.player').getBoundingClientRect(),r=f.getBoundingClientRect(),u=[...f.querySelectorAll('button')].map(b=>{let q=b.getBoundingClientRect(),s=b.querySelector('span').getBoundingClientRect();return q.height>=39&&s.left>=q.left-1&&s.right<=q.right+1&&s.top>=q.top-1&&s.bottom<=q.bottom+1});return {h:r.height,free:r.top-l.bottom,u,wide:document.documentElement.scrollWidth}})()`)
    console.log('320 px bar:',JSON.stringify(g));assert.ok(g.h<=(over?145:115)&&g.free>=0&&g.u.every(Boolean)&&g.wide<=320,'320 px bar')
    if(over)await ok("[...document.querySelectorAll('#decide .btn span')].every(e=>e.getBoundingClientRect().height<30)")
    await shot('narrow-quran-'+dials+(over?'-end':'-wait'))
   }
   await js("mock.due='';locked='';go('home',false)")
  }
  // Prayer times: choosing a city, a refused and a granted location, options, and the narrow layout.
  await js("screen='home';render()");await ok("$('#prayLine').textContent==='اختر مدينتك لعرض الأوقات'")
  const fits=async n=>{await js('scrollTo(0,0)');await shot('pray-'+n);await ok("document.documentElement.scrollWidth<=320&&[...document.querySelectorAll('.wrap *')].every(e=>e.getBoundingClientRect().right<=321&&e.getBoundingClientRect().left>=-1)")}
  await hit('go:prayers');await fits('empty')
  await hit('locate');await ok("calls.some(x=>x[0]==='locate')&&!!locating");await js(`db.located='{"error":"denied"}';nativeEvent('located')`);await ok("!locating&&!get('pray')&&$('#snack').textContent.includes('اختر مدينتك')")
  await fill('#findCity','اسطنبول');await ok("document.querySelectorAll('#cities button').length===1");await js("$('#cities button').click()")
  await ok("screen==='prayers'&&get('pray').method==='tr'&&get('pray').tz==='Europe/Istanbul'&&document.querySelectorAll('.pray').length===6&&document.querySelectorAll('.pray.now').length<=1");await fits('day')
  await ok("prayTick()===undefined&&$('#prayLine').textContent.includes('بعد')")
  await hit('go:praySet');await fits('options');await fill('#pMethod','mwl');await fill('#pAsr','2');await fill('#adj_fajr','-3');await hit('savePray')
  await ok("screen==='prayers'&&get('pray').method==='mwl'&&get('pray').asr===2&&get('pray').adj.fajr===-3")
  await hit('go:prayCity');await hit('locate');await js(`db.located='{"lat":21.4,"lon":39.8}';nativeEvent('located')`)
  await ok("get('pray').name==='موقعي قرب مكة المكرمة'&&get('pray').method==='mwl'&&get('pray').adj.fajr===-3&&!db.located")
  await hit('go:prayCity');await fill('#cLat','٥٩٫٩١');await fill('#cLon','10.75');await fill('#cZone','Europe/Oslo');await fill('#cName','<b>أوسلو');await hit('saveCoord')
  await ok("get('pray').lat===59.91&&get('pray').tz==='Europe/Oslo'&&!$('.barTop b')")
  await hit('go:prayCity');await fill('#cLat','95');await hit('saveCoord');await ok("screen==='prayCity'&&get('pray').lat===59.91")
  await js("(()=>{let real=Date.now;Date.now=()=>Date.parse('2027-06-21T12:00:00Z');go('prayers',false);Date.now=real})()");await ok("document.querySelectorAll('.pray .tag').length===2");await fits('north')
  // Another city day while the page is open: the page follows by itself.
  await js("(()=>{window.realNow=Date.now;let at=prayerDay(prayPlace(),wall(realNow(),'Europe/Oslo').day).t.isha+1000;Date.now=()=>at;cycle()})()");await ok("nextPrayer(prayPlace()).k==='fajr'&&prayShown.endsWith('fajr')&&!$('.pray.now')")
  await js("(()=>{let d=shiftDay(wall(Date.now(),'Europe/Oslo').day,1),at=prayerDay(prayPlace(),d).t.fajr-60000;window.nextDay=d;Date.now=()=>at;cycle()})()");await ok("prayShown.startsWith(nextDay)&&document.querySelectorAll('.pray.now').length===1&&$('#prayLine').textContent.includes('بعد ١ د')")
  await js("Date.now=realNow;go('home',false)");console.log('Prayer city, location, options, far north and day change passed')
  await size(360,800)
  await js("(()=>{book={page:3,task:false};screen='read';render()})()")
  let lines=0
  for(let n=1;n<605;n+=30){
   const [bad,c]=await js(`(async n=>{let bad=[],count=0;for(let i=n;i<Math.min(n+30,605);i++){book.page=i;document.querySelector('.mushaf').innerHTML=sheet();await fit();let l=document.querySelector('#lines');if(!l||l.style.visibility==='hidden')bad.push([i,'font']);for(let x of document.querySelectorAll('.ql')){let r=document.createRange();r.selectNodeContents(x);let b=r.getBoundingClientRect(),s=x.parentElement.getBoundingClientRect();count++;if(b.right>s.right+2||b.left<s.left-2)bad.push([i,Math.round(s.left-b.left),Math.round(b.right-s.right)])}}return [bad,count]})(${n})`)
   assert.deepEqual(bad.slice(0,10),[]);lines+=c}
  assert.equal(lines,8820);console.log('604 pages,',lines,'lines without overflow')
  assert.deepEqual(errors,[]);console.log('EdgeTest: all passed');ws.close()
 }finally{
  proc.kill();await sleep(800);try{fs.rmSync(dir,{recursive:true,force:true,maxRetries:5,retryDelay:300})}catch{}
 }
}
main().then(()=>process.exit(0),e=>{console.error(e);process.exit(1)})
