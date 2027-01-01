// Emit a year of UI timestamps. SalatParity.java compares them to the native alarm calculator.
'use strict'
const vm=require('node:vm'),fs=require('node:fs'),ctx=vm.createContext({})
vm.runInContext(fs.readFileSync(__dirname+'/../app/src/main/assets/prayer.js','utf8'),ctx)
for(const [lat,lon,tz,method,asr,high] of [
 [33.51,36.29,'Asia/Damascus','mwl',1,7],[41.0138,28.9497,'Europe/Istanbul','tr',1,7],
 [59.91,10.75,'Europe/Oslo','mwl',2,7],[51.5,-.13,'Europe/London','egypt',1,2],
 [21.42,39.83,'Asia/Riyadh','uq',1,7],[1.87,-157.4,'Pacific/Kiritimati','mwl',1,7]]){
 const p={lat,lon,tz,method,asr,high,adj:{fajr:1,dhuhr:-2,asr:3,isha:1}}
 for(let n=0;n<365;n++){
  const d=new Date(Date.UTC(2027,0,1+n)).toISOString().slice(0,10)
  console.log(JSON.stringify({p,d,r:ctx.isRamadan(d),t:Object.values(ctx.prayerDay(p,d).t)}))
 }
}
