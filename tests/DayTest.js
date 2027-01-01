'use strict'
// node tests/DayTest.js — midnight and disabled-plan cases on the real app scripts, no network.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const assets = path.join(__dirname, '../app/src/main/assets')
const read = name => fs.readFileSync(path.join(assets, name), 'utf8')
const scripts = [...read('index.html').matchAll(/<script src="([^"]+)"/g)]
  .map(([, file]) => new vm.Script(read(file), {filename:file}))

// What Recital.java does with the commands, as far as the screen can see it.
function player(a,c) {
  if(c.cmd==='play')Object.assign(a,{status:'playing',tag:c.tag,ended:'',pos:0,yielded:false})
  if(c.cmd==='pause')Object.assign(a,{status:'paused',yielded:false})
  if(c.cmd==='stop')Object.assign(a,{ended:c.person?a.tag:a.ended,status:'idle',tag:'',pos:0,yielded:false})
}
function fixture(task) {
  const saved = {name:'"test"',layout:'"flow"'}
  const state = {visible:true,enabled:true,running:true,blocked:false,due:'',
    qMs:0,dMs:0,continuous:0,audio:{status:'idle'}}
  const sent = [], audio = []
  let device, now = new Date(2026, 4, 4, task==='pm'?17:8).getTime()
  class LocalDate extends Date {
    constructor(...args) {super(...(args.length?args:[now]))}
    static now() {return now}
  }
  function load() {
    const element = () => ({dataset:{},style:{},classList:{add(){},remove(){},toggle(){}}})
    const root = element(), snack = element()
    const ctx = vm.createContext({
      Date:LocalDate,navigator:{userAgent:''},scrollY:0,scrollTo(){},addEventListener(){},
      setInterval(){},clearInterval(){},setTimeout(){},clearTimeout(){},
      document:{body:element(),documentElement:element(),hidden:false,addEventListener(){},
        querySelector:q=>q==='#root'?root:q==='#snack'?snack:null},
      Device:{get:k=>saved[k]||'',save:(k,v)=>{saved[k]=v},state:()=>JSON.stringify(state),
        act:(k,v)=>{sent.push(k);if(k==='audio'){const c=JSON.parse(v);audio.push(c.cmd);if(state.live)player(state.audio,c)}},inCall:()=>state.call??state.blocked}
    })
    ctx.window=ctx;device=ctx.Device
    for(const script of scripts)script.runInContext(ctx)
    return expr=>vm.runInContext(expr,ctx)
  }
  let run=load()
  return {
    saved,state,audio,get device(){return device},run:expr=>run(expr),sent,
    refresh(due,blocked=false) {
      Object.assign(state,{due,blocked})
      run("nativeEvent('refresh')")
    },
    pass(ms){now+=ms},
    reload(){run=load()}
  }
}

// A counter left open over midnight must not touch the new day, whether opened by choice or forced.
for(const open of ["enterSession('am',true)","C.amB=0;C.amE=1440;enterSession('am')"]) {
  for(const press of ['undoPeriod()','tapPeriod()']) {
    for(const noticed of [false,true]) {
      const f=fixture('am'),{run}=f
      run(open);run("session.items[0].n=3;tapPeriod()")
      assert.equal(run('total()'),1)
      const old=run('day()')
      f.pass(24*3600000)
      if(noticed)run('cycle()')
      run('if(session)'+press+';else '+press)
      assert.equal(run('total()'),0,open+' '+press)
      assert.equal(run("total('"+old+"')"),1)
      assert.equal(run('screen'),'home')
      run('previous=0;'+open+";tapPeriod()")
      assert.equal(run('total()'),1,'a fresh counter works on the new day')
    }
  }
}
// A postponed page resumes only while its plan is still enabled.
for(const enabled of [true,false]) {
  const f=fixture('pm'),{run}=f
  run("C.pmOn=false;plans.push({...newPlan(),id:'second',cursor:77});plans[0].cursor=42;put('round','second');savePlans()")
  f.refresh('q');assert.equal(run('book.page'),42)
  run("endTask('q',true);plans[0].enabled="+enabled+";savePlans();ignoreUntil=0")
  f.refresh('');f.refresh('q')
  assert.equal(run('locked'),'q');assert.equal(run('book.page'),enabled?42:77)
}
// Postponed settings survive midnight whether the screen or the service notices the new day first.
for(const screenFirst of [true,false]) {
  const f=fixture('am'),{run,saved}=f
  run("C.qMin=90;put('cfg',C);delayed('cfg',{...C,qMin:45})")
  f.pass(24*3600000)
  const service=()=>{saved.cfg=JSON.stringify(JSON.parse(saved.future).cfg);delete saved.future;run("nativeEvent('day')")}
  if(screenFirst){run('cycle()');service()}else{service();run('cycle()')}
  assert.equal(run('C.qMin'),45)
  run("C.night=!C.night;saveQuick('night')")
  assert.equal(JSON.parse(saved.cfg).qMin,45,'a later quick change keeps the postponed value')
}
// A quick change in the moment between the service applying the settings and its 'day' message.
{
  const f=fixture('am'),{run,saved}=f
  run("C.qMin=90;put('cfg',C);delayed('cfg',{...C,qMin:45})")
  f.pass(24*3600000);run('cycle()')
  saved.cfg=JSON.stringify(JSON.parse(saved.future).cfg);delete saved.future
  run("C.night=!C.night;saveQuick('night')")
  assert.equal(JSON.parse(saved.cfg).qMin,45);assert.equal(JSON.parse(saved.cfg).night,true);assert.equal(run('C.qMin'),45)
}
// Reminders off: midnight passes while state() runs, so only a second state() applies the settings.
{
  const f=fixture('am'),{run,saved}=f
  run("C.qMin=90;put('cfg',C);delayed('cfg',{...C,qMin:45})")
  const first=run('day()');let calls=0
  f.device.state=()=>{
    if(run('day()')!==first&&saved.future){saved.cfg=JSON.stringify(JSON.parse(saved.future).cfg);delete saved.future}
    if(!calls++)f.pass(24*3600000)
    return JSON.stringify(f.state)
  }
  run('cycle()')
  assert.equal(calls,2);assert.equal(run('C.qMin'),45)
}
// A call during the Quran task leaves the recitation paused; an emergency hold still stops it.
for(const call of [true,false]) {
  const f=fixture('pm'),{run}=f
  run('C.pmOn=false');f.refresh('q');assert.equal(run('screen'),'read')
  f.state.call=call;f.audio.length=0
  f.refresh('',true)
  assert.equal(run('screen'),'home');assert.equal(f.audio.includes('stop'),!call)
}
// Autoplay on: after an incoming call or the call button the same reading goes on from its place.
for(const outgoing of [false,true])for(const was of ['playing','loading','paused','stopped']) {
  const f=fixture('pm'),{run,state}=f,a=state.audio;state.live=true
  run('C.pmOn=false;C.auto=true;savePlans()');f.refresh('q')
  assert.equal(a.status,'playing');Object.assign(a,{pos:9000,id:'002005'})
  if(was==='paused')run("cmd('pause')")
  if(was==='stopped')run("bookAction('stop')")
  if(was==='loading')a.status='loading'
  f.audio.length=0
  if(outgoing)run("startDial();nativeEvent('dialOpened')")
  if(was==='playing')Object.assign(a,{status:'paused',yielded:true})
  if(was==='loading')a.yielded=true
  state.call=!outgoing;f.refresh('',true)
  state.call=false;f.refresh('',true) // the call is over, the service has not noticed yet
  if(a.yielded)Object.assign(a,{status:'playing',yielded:false})
  f.pass(3000);f.refresh('q')
  assert.equal(run('screen'),'read')
  assert.deepEqual(f.audio.filter(c=>c==='play'),[],was)
  if(was!=='stopped'){assert.equal(a.pos,9000);assert.deepEqual(f.audio,[]);assert.equal(a.status,was==='paused'?'paused':'playing')}
  else assert.equal(a.status,'idle')
}
// Another page, plan or kind of reading never inherits the old recitation.
for(const next of ["enterBook('',1)","enterBook('second',1)","put('q',null);enterBook(plans[0].id,2,true)","enterBook(plans[0].id,1)"])for(const auto of [true,false]) {
  const f=fixture('pm'),{run,state}=f;state.live=true
  run("C.pmOn=false;C.auto="+auto+";plans.push({...newPlan(),id:'second'});put('round','second');savePlans()")
  f.refresh('q');if(!auto)run('playPage()')
  const tag=state.audio.tag;state.call=true;f.refresh('',true);state.call=false
  run(next)
  assert.equal(state.audio.status,auto?'playing':'idle',next);assert.notEqual(state.audio.tag,tag,next)
}
// A new task on the same page starts its recitation even if the last one was stopped by hand.
{
  const f=fixture('pm'),{run,state}=f;state.live=true
  run("C.pmOn=false;C.auto=true;savePlans()");f.refresh('q');run("bookAction('stop')")
  run("book.until=0;put('retry',book.pid);endTask('q')");f.pass(3000);f.refresh('');f.refresh('q')
  assert.equal(state.audio.status,'playing')
}
console.log('DayTest: recitation kept over calls, midnight settings, call during recitation, midnight counters and disabled plan passed')
