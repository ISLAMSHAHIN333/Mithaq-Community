'use strict'
// Offline check of the call button (no packages needed): node tests/DialTest.js
const fs=require('fs'),path=require('path'),vm=require('vm'),assert=require('assert')
const dir=path.join(__dirname,'..','app/src/main/assets')

const store={name:JSON.stringify('t')},sent=[],listeners={},winListeners={}
let now=0,calling=false,timers=[],shown=null
const el=()=>({innerHTML:'',textContent:'',style:{},classList:{add(){},remove(){},toggle(){}}})
const cache={}
const ctx={
 console,navigator:{userAgent:''},performance:{now:()=>now},scrollY:0,scrollTo(){},
 setTimeout:()=>0,clearTimeout(){},setInterval:f=>{timers.push(f);return timers.length},clearInterval:id=>{if(id)timers[id-1]=null},
 document:{hidden:false,documentElement:el(),body:el(),
  querySelector:q=>q==='#confirm'||q==='#dueText'?null:(cache[q]=cache[q]||el()),
  addEventListener:(t,f)=>(listeners[t]=listeners[t]||[]).push(f)},
}
ctx.window=ctx
ctx.addEventListener=(t,f)=>(winListeners[t]=winListeners[t]||[]).push(f)
ctx.Device={get:k=>store[k]||'',save:(k,v)=>{store[k]=v},act:(k)=>sent.push(k),inCall:()=>calling,
 state:()=>JSON.stringify({visible:true,enabled:true,due:'',blocked:false})}
for(const n of ['welcome','home','plansView','planEditor','bookView','indexView','downloads','listView','periodView','zEdit','detailView','beadView','statsView','settings','permissions','timing','about','prayersView','cityView','praySetView','prayTick','prayAction','saveReading','cmd_','bookTimer','audioView','fit','mediaStatus','planFields','dueText','enterBook','enterSession'])ctx[n]=()=>''
vm.createContext(ctx)
for(const f of ['azkar.js','base.js','app.js'])vm.runInContext(fs.readFileSync(path.join(dir,f),'utf8'),ctx,{filename:f})
const run=s=>vm.runInContext(s,ctx)
run("let screen_=0,manual=false,ongoing=null,period='',session=null,detail=null")

const lock=()=>{run("locked='am';screen='period';trial=false");sent.length=0}
const dials=()=>run('stat().dials||0')
const fire=(t,target,pointerId=1)=>(listeners[t]||[]).forEach(f=>f({target,pointerId,preventDefault(){}}))
const blur=()=>(winListeners.blur||[]).forEach(f=>f())
const click=()=>fire('click',{closest:()=>({dataset:{a:'dial'},disabled:false})})

// A rejected launch (e.g. late incoming call) must not spend a tap.
lock();click();assert(sent.includes('dial'));assert.strictEqual(dials(),0)
// Only an accepted dialer launch counts toward the first three taps.
for(let i=1;i<=3;i++){
 lock();assert(run('emergency()').includes('data-a="dial"'));click()
 assert(sent.includes('dial'));assert.strictEqual(dials(),i-1)
 ctx.nativeEvent('dialOpened');assert.strictEqual(dials(),i)
}
// fourth: tap no longer dials, the button needs a long press
lock();assert(run('emergency()').includes('id="dialHold"'));click();assert(!sent.includes('dial'))

const span={textContent:'label'},bar={style:{}}
const button={id:'dialHold',isConnected:true,querySelector:q=>q==='i'?bar:span,setPointerCapture(){}}
const press=()=>{shown=timers.length;fire('pointerdown',{closest:()=>button});return timers.length-1}
const tick=(i,ms)=>{now+=ms;if(timers[i])timers[i]()}

// released early: nothing happens
lock();let id=press();tick(id,3000);fire('pointerup',button);tick(id,3000);assert(!sent.includes('dial'));assert.strictEqual(span.textContent,'label')
// stray second finger lifting does not cancel the active hold
lock();id=press();tick(id,3000);fire('pointerup',button,2);tick(id,2100);assert(sent.includes('dial'))
// window losing focus cancels the hold immediately
lock();id=press();tick(id,3000);blur();tick(id,3000);assert(!sent.includes('dial'));assert.strictEqual(span.textContent,'label')
// incoming call already active at pointerdown: does not start hold or mutate label
lock();calling=true;let beforeTimers=timers.length;press();assert.strictEqual(timers.length,beforeTimers);assert.strictEqual(span.textContent,'label');calling=false
// task unlocked externally mid-hold: cancels without dialing
lock();id=press();tick(id,3000);run("locked=''");tick(id,3000);assert(!sent.includes('dial'));assert.strictEqual(span.textContent,'label')
// incoming call during the press: cancelled
lock();id=press();tick(id,3000);calling=true;tick(id,3000);assert(!sent.includes('dial'));assert.strictEqual(dials(),3);calling=false
// held for 5 seconds: dials
lock();id=press();tick(id,4900);assert(!sent.includes('dial'));tick(id,200);assert(sent.includes('dial'))
ctx.nativeEvent('dialOpened');assert.strictEqual(dials(),4)
assert(run('emergency()').includes('١٥'))
run("put('log:'+day(),{emergency:3,skips:2})")
assert.equal(run("delayMinutes()"),5)
run("bump('emergency')")
assert.equal(run("delayMinutes()"),1);assert.equal(run("stat().skips"),2)
console.log('DialTest: all passed')
