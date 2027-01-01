'use strict'
// node tests/PrayerTest.js — prayer times against published tables, plus time zones, midnight and the far north. No network.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm')
const dir=path.join(__dirname,'../app/src/main/assets'),ctx=vm.createContext({})
for(const f of ['cities.js','prayer.js'])vm.runInContext(fs.readFileSync(path.join(dir,f),'utf8'),ctx,{filename:f})
const {prayerDay,nextPrayer,wall,PRAYERS,isRamadan,cityList}=vm.runInContext('({prayerDay,nextPrayer,wall,PRAYERS,isRamadan,cityList})',ctx)
const keys=PRAYERS.map(x=>x[0]),base={asr:1,high:7,adj:{}},plain=x=>JSON.parse(JSON.stringify(x))
const hhmm=(ms,tz)=>{const m=wall(ms,tz).min;return String(m/60|0).padStart(2,'0')+':'+String(m%60).padStart(2,'0')}
// 1. Published tables: within a minute. Aladhan works out Asr differently (2 minutes), so it is held more loosely there.
const ref=JSON.parse(fs.readFileSync(path.join(__dirname,'prayer-reference.json'),'utf8'))
for(const [name,r] of Object.entries(ref))if(r.days){
 let same=0,all=0,worst=0
 for(const [d,line] of Object.entries(r.days)){
  const x=prayerDay({...base,...r},d)
  line.split(' ').forEach((want,i)=>{
   const [h,m]=want.split(':'),off=wall(x.t[keys[i]],r.tz).min-(h*60+ +m);all++;same+=off===0;worst=Math.max(worst,Math.abs(off))
   assert.ok(Math.abs(off)<=((r.loose||[]).includes(keys[i])?2:1),`${name} ${d} ${keys[i]} off by ${off}`)
  })
 }
 assert.ok(all>=24);console.log(`${name}: ${all} times, ${same} identical, largest difference ${worst} min`)
}
// 2. The city's clock counts, not the phone's: same answer whatever TZ this runs in; summer time included.
const london={...base,lat:51.51,lon:-.13,tz:'Europe/London',method:'mwl'},damascus={...base,lat:33.51,lon:36.29,tz:'Asia/Damascus',method:'mwl'}
assert.equal(hhmm(prayerDay(london,'2027-03-27').t.dhuhr,'Europe/London').slice(0,2),'12');assert.equal(hhmm(prayerDay(london,'2027-03-28').t.dhuhr,'Europe/London').slice(0,2),'13')
for(const c of cityList())for(const d of ['2027-01-01','2027-06-21','2027-10-31']){
 const x=prayerDay({...base,...c,method:'mwl'},d),w=wall(x.t.dhuhr,c.tz)
 assert.equal(w.day,d,c.name);assert.ok(w.min>640&&w.min<960,c.name+' noon at '+w.min)
 const order=keys.map(k=>x.t[k]).filter(t=>t!==null);assert.equal(order.join(),[...order].sort((a,b)=>a-b).join(),c.name+' '+d)
}
for(const [lon,tz] of [[-157.4,'Pacific/Kiritimati'],[178.4,'Pacific/Fiji'],[-171.7,'Pacific/Apia']])assert.equal(wall(prayerDay({...base,lat:-10,lon,tz,method:'mwl'},'2027-05-05').t.dhuhr,tz).day,'2027-05-05',tz)
// 3. Next prayer: sunrise is skipped, and after nightfall comes tomorrow's dawn by tomorrow's date. Fake clock.
const D='2026-12-30',N='2026-12-31',t=prayerDay(damascus,D).t,next=(p,ms)=>{const n=nextPrayer(p,ms);return [n.k,n.day]}
assert.deepEqual(next(damascus,t.fajr-1),['fajr',D]);assert.deepEqual(next(damascus,t.fajr),['dhuhr',D]);assert.deepEqual(next(damascus,t.sunrise+1),['dhuhr',D])
assert.deepEqual(next(damascus,t.maghrib),['isha',D]);assert.deepEqual(next(damascus,t.isha),['fajr',N])
assert.equal(nextPrayer(damascus,t.isha).at,prayerDay(damascus,N).t.fajr)
const midnight=Date.parse('2026-12-31T00:00:00+03:00') // Damascus is UTC+3
assert.equal(wall(midnight-1,'Asia/Damascus').day,D);assert.equal(wall(midnight,'Asia/Damascus').day,N);assert.deepEqual(next(damascus,midnight),['fajr',N])
// A June night in London with the half-night rule: nightfall is after midnight and still belongs to the day before.
{const p={...london,high:2},x=prayerDay(p,'2027-06-21');assert.equal(wall(x.t.isha,p.tz).day,'2027-06-22');assert.deepEqual(next(p,Date.parse('2027-06-22T00:30:00+01:00')),['isha','2027-06-21'])}
// 4. The north: estimated times are marked and move smoothly from one day to the next.
const oslo={...base,lat:59.91,lon:10.75,tz:'Europe/Oslo',method:'mwl'}
for(const p of [london,oslo,{...london,method:'egypt'},{...oslo,high:2}]){
 let last=null,marked=0,step=0
 for(let i=0;i<366;i++){
  const d=new Date(Date.UTC(2027,0,1)+i*864e5).toISOString().slice(0,10),x=prayerDay(p,d)
  for(const k of ['fajr','isha']){assert.ok(x.t[k]!==null);if(last)step=Math.max(step,Math.abs(x.t[k]-last.t[k]-864e5)/6e4)}
  marked+=x.near.length>0;last=x
 }
 console.log(p.tz,p.method,'1/'+p.high,'estimated on',marked,'days, largest daily step',step,'min')
 // With the half-night rule twilight itself runs quickly to the middle of the night just before it stops ending; the rule meets it there.
 assert.ok(step<=(p.high===2?40:8));assert.ok(marked>60&&(marked<366||p.lat>55))
}
assert.deepEqual(plain(prayerDay(london,'2027-06-21').near),['fajr','isha']);assert.deepEqual(plain(prayerDay(london,'2027-12-21').near),[])
for(let i=0;i<366;i+=3)assert.equal(prayerDay({...base,lat:41.01,lon:28.95,tz:'Europe/Istanbul',method:'tr'},new Date(Date.UTC(2027,0,1)+i*864e5).toISOString().slice(0,10)).near.length,0,'never estimated in Istanbul')
{const x=prayerDay({...base,lat:69.65,lon:18.96,tz:'Europe/Oslo',method:'mwl'},'2027-06-21');assert.equal(x.t.sunrise,null);assert.equal(x.t.fajr,null);assert.ok(x.t.dhuhr)}
// 5. Options: Hanafi Asr is later, minutes are added, Umm al-Qura nightfall is 90 minutes and 120 in Ramadan.
assert.ok(prayerDay({...damascus,asr:2},D).t.asr-t.asr>25*6e4);assert.equal(prayerDay({...damascus,adj:{maghrib:3,fajr:-2}},D).t.maghrib-t.maghrib,18e4)
const makkah={...base,lat:21.43,lon:39.83,tz:'Asia/Riyadh',method:'uq'},gap=d=>{const x=prayerDay(makkah,d).t;return Math.round((x.isha-x.maghrib)/6e4)}
assert.equal(isRamadan('2027-02-08'),true);assert.equal(isRamadan('2027-02-07'),false);assert.equal(gap('2027-02-20'),120);assert.equal(gap('2027-04-20'),90)
console.log('PrayerTest: all passed')
