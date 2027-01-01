'use strict'
// node tests/CallResumeTest.js — real app scripts with a mock Android state and no network.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const assets = path.join(__dirname, '../app/src/main/assets')
const read = name => fs.readFileSync(path.join(assets, name), 'utf8')
const scripts = [...read('index.html').matchAll(/<script src="([^"]+)"/g)]
  .map(([, file]) => new vm.Script(read(file), {filename:file}))

function fixture(task) {
  const saved = {name:'"test"',layout:'"flow"'}
  const state = {visible:true,enabled:true,running:true,blocked:false,due:'',
    qMs:0,dMs:0,continuous:0,audio:{status:'idle'}}
  const sent = []
  let now = new Date(2026, 4, 4, task==='pm'?17:8).getTime()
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
        act:k=>sent.push(k),inCall:()=>state.blocked}
    })
    ctx.window=ctx
    for(const script of scripts)script.runInContext(ctx)
    return expr=>vm.runInContext(expr,ctx)
  }
  let run=load()
  return {
    run:expr=>run(expr),sent,
    refresh(due,blocked=false) {
      Object.assign(state,{due,blocked})
      run("nativeEvent('refresh')")
    },
    pass(ms){now+=ms},
    reload(){run=load()}
  }
}

for(const task of ['am','pm','q']) {
  for(const outgoing of [false,true]) {
    const f=fixture(task)
    const {run}=f
    if(task==='q')run('plans[0].cursor=42;savePlans();C.pages=2')
    else run("A['"+task+"'][0].n=3")
    f.refresh(task)
    assert.equal(run('locked'),task)
    const snapshot=task==='q'?'JSON.stringify(book)':'JSON.stringify([periodCurrent().id,session.counts,historyHits,total()])'
    if(task!=='q')run("nativeEvent('volume')")
    assert.equal(run(task==='q'?'book.page':'total()'),task==='q'?42:1)
    const before=run(snapshot)
    if(outgoing)run("startDial();nativeEvent('dialOpened')")
    f.refresh('',true)
    assert.equal(run('locked'),'')
    assert.equal(f.sent.filter(k=>k==='dial').length,Number(outgoing))
    f.pass(46000)
    f.refresh('',true)
    assert.equal(run('screen'),'home')
    if(outgoing)f.reload() // Activity recreated with only persistent storage.
    f.refresh(task)
    assert.equal(run('locked'),task)
    assert.equal(run(snapshot),before)
    assert.equal(run('stat().dials||0'),Number(outgoing))
    assert(!f.sent.includes('finish'))
    if(task!=='q'){
      run('undoPeriod()')
      assert.equal(run('total()'),0)
    }
  }
}
const f=fixture('am')
f.refresh('am')
f.run("tapPeriod();startDial();nativeEvent('dialOpened')")
f.refresh('',true)
f.pass(4*3600000)
f.refresh('')
assert.equal(f.run('locked'),'')
assert.equal(f.run("slot('am').done"),false)
assert.equal(f.run('total()'),1)
console.log('CallResumeTest: 6 call scenarios and morning window expiry passed')
