'use strict'
/* Prayer times are worked out on the device from the sun's position; nothing is asked of any server. */
const PRAYERS=[['fajr','الفجر'],['sunrise','الشروق'],['dhuhr','الظهر'],['asr','العصر'],['maghrib','المغرب'],['isha','العشاء']],
METHODS={
 mwl:{name:'رابطة العالم الإسلامي',fajr:18,isha:17},
 uq:{name:'أم القرى',fajr:18.5,after:90,ramadan:120},
 egypt:{name:'الهيئة المصرية للمساحة',fajr:19.5,isha:17.5},
 tr:{name:'ديانت التركية',fajr:18,isha:17,daily:true,add:{sunrise:-7,dhuhr:5,asr:4,maghrib:7}} /* the safety margin Diyanet prints; its calendar takes one sun position per day */
},
METHOD_OF={TR:'tr',SA:'uq',EG:'egypt'},
PRAY_BASE={asr:1,high:7,adj:{}}
/* Declination in radians and equation of time in minutes (NOAA / Meeus) at a moment in ms. */
function sun(ms){
 const r=Math.PI/180,T=(ms/864e5+2440587.5-2451545)/36525,L=(280.46646+T*(36000.76983+T*.0003032))%360*r,m=(357.52911+T*(35999.05029-T*.0001537))*r,
 e=.016708634-T*(.000042037+T*.0000001267),o=(125.04-1934.136*T)*r,
 c=(Math.sin(m)*(1.914602-T*(.004817+T*.000014))+Math.sin(2*m)*(.019993-T*.000101)+Math.sin(3*m)*.000289)*r,
 l=L+c-(.00569+.00478*Math.sin(o))*r,x=(23.4392911-T*.0130042+.00256*Math.cos(o))*r,y=Math.tan(x/2)**2
 return {dec:Math.asin(Math.sin(x)*Math.sin(l)),eot:4/r*(y*Math.sin(2*L)-2*e*Math.sin(m)+4*e*y*Math.sin(m)*Math.cos(2*L)-.5*y*y*Math.sin(4*L)-1.25*e*e*Math.sin(2*m))}
}
/* The moment (ms) near noon of the UTC day `base` when the sun stands at altitude alt(dec), before (-1) or after (1) noon. */
function sunAt(base,lat,lon,side,alt,daily=false){
 const f=lat*Math.PI/180;let t=base+(720-4*lon)*6e4
 for(let i=0;i<6;i++){
  const s=sun(daily?base:t);let h=0
  if(side){
   const c=(Math.sin(alt(s.dec))-Math.sin(f)*Math.sin(s.dec))/(Math.cos(f)*Math.cos(s.dec))
   if(!(Math.abs(c)<=1))return null
   h=Math.acos(c)*180/Math.PI
  }
  t=base+(720-4*lon-s.eot+side*4*h)*6e4
 }
 return t
}
const zones={}
/* Clock of a time zone at a moment: its date and minute of the day. */
function wall(ms,tz){
 let f=zones[tz]
 if(!f){
  const o={year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false,numberingSystem:'latn'}
  try{f=new Intl.DateTimeFormat('en-US',{...o,timeZone:tz})}catch(e){f=new Intl.DateTimeFormat('en-US',o)}
  zones[tz]=f
 }
 const p={};for(let x of f.formatToParts(new Date(ms)))p[x.type]=x.value
 return {day:p.year+'-'+p.month+'-'+p.day,min:p.hour%24*60+ +p.minute}
}
const deviceZone=()=>{try{return Intl.DateTimeFormat().resolvedOptions().timeZone||'UTC'}catch(e){return 'UTC'}}
const utcDay=d=>Date.parse(d+'T00:00:00Z'),shiftDay=(d,n)=>new Date(utcDay(d)+n*864e5).toISOString().slice(0,10)
let hijri=null
function isRamadan(d){
 try{hijri=hijri||new Intl.DateTimeFormat('en-u-ca-islamic-umalqura',{month:'numeric',timeZone:'UTC'});return parseInt(hijri.formatToParts(new Date(utcDay(d)+432e5)).find(x=>x.type==='month').value)===9}catch(e){return false}
}
/* Above 48 degrees, or wherever this angle is not reached all year, dawn and nightfall may not take more than a part of the night. */
const highLat=(p,angle)=>Math.abs(p.lat)>48||Math.abs(p.lat)+angle+23.44>=90
/* Times (ms, whole minutes) of the city's calendar day d. A missing time is null; `near` names the estimated ones. */
function prayerDay(p,d){
 const m=METHODS[p.method]||METHODS.mwl,r=Math.PI/180,low=a=>()=>-a*r,rise=low(.833)
 let base=utcDay(d);const noon0=sunAt(base,p.lat,p.lon,0),off=wall(noon0,p.tz).day
 if(off!==d)base+=off<d?864e5:-864e5 /* zones far from their longitude, such as Kiribati */
 const at=(side,alt,n=0)=>sunAt(base+n*864e5,p.lat,p.lon,side,alt,m.daily),f=p.lat*r
 const t={fajr:null,sunrise:at(-1,rise),dhuhr:at(0),asr:at(1,x=>Math.atan(1/((p.asr===2?2:1)+Math.tan(Math.abs(f-x))))),maghrib:at(1,rise),isha:null},near=[]
 if(t.sunrise!==null&&t.maghrib!==null){
  const dusk=at(1,rise,-1),dawn=at(-1,rise,1),part=p.high===2?2:7
  t.fajr=at(-1,low(m.fajr))
  if(t.fajr===null||highLat(p,m.fajr)){
   const limit=t.sunrise-(t.sunrise-(dusk===null?t.maghrib-864e5:dusk))/part
   if(t.fajr===null||t.fajr<limit){t.fajr=limit;near.push('fajr')}
  }
  if(m.after)t.isha=t.maghrib+(isRamadan(d)?m.ramadan:m.after)*6e4
  else{
   t.isha=at(1,low(m.isha))
   if(t.isha===null||highLat(p,m.isha)){
    const limit=t.maghrib+((dawn===null?t.sunrise+864e5:dawn)-t.maghrib)/part
    if(t.isha===null||t.isha>limit){t.isha=limit;near.push('isha')}
   }
  }
 }
 for(let [k] of PRAYERS)if(t[k]!==null)t[k]=Math.round(t[k]/6e4+((m.add||{})[k]||0)+((p.adj||{})[k]||0))*6e4
 return {day:d,t,near}
}
let prayMemo={}
function prayerCached(p,d){
 const key=JSON.stringify(p);if(prayMemo.key!==key)prayMemo={key,days:{}}
 if(Object.keys(prayMemo.days).length>8)prayMemo.days={}
 return prayMemo.days[d]=prayMemo.days[d]||prayerDay(p,d)
}
/* Sunrise ends the dawn prayer's time but is never "next". After nightfall comes tomorrow's dawn, by tomorrow's date;
   nightfall itself may come after midnight in the north, so yesterday is looked at too. */
function nextPrayer(p,now=Date.now()){
 const d=wall(now,p.tz).day;let best=null
 for(let n=-1;n<3;n++){
  const x=prayerCached(p,shiftDay(d,n))
  for(let [k,name] of PRAYERS)if(k!=='sunrise'&&x.t[k]!==null&&x.t[k]>now&&(!best||x.t[k]<best.at))best={k,name,at:x.t[k],day:x.day}
 }
 return best
}

/* ---- screens ---- */
let locating=0
const prayPlace=()=>get('pray',null),
prayClock=(ms,tz)=>hm(wall(ms,tz).min),
prayLeft=ms=>{let n=Math.max(0,Math.ceil(ms/6e4));return ar(n>=60?Math.floor(n/60)+' س '+n%60+' د':n+' د')},
zoneOk=tz=>{try{new Intl.DateTimeFormat('en-US',{timeZone:tz});return true}catch(e){return false}},
cityList=()=>COUNTRIES.reduce((a,[cc,country,list])=>a.concat(list.map(([name,lat,lon,z])=>({cc,country,name,lat,lon,tz:ZONES[z]}))),[])
function prayLine(){
 let p=prayPlace(),n=p&&nextPrayer(p)
 return !p?'اختر مدينتك لعرض الأوقات':n?`${n.name} ${prayClock(n.at,p.tz)} · بعد ${prayLeft(n.at-Date.now())}`:'لا تُحسب الأوقات في هذا الموقع اليوم'
}
const prayTile=()=>tile('go:prayers','clock',prayPlace()?'الصلاة القادمة':'أوقات الصلاة',`<span id="prayLine">${prayLine()}</span>`)
let prayShown=''
const prayKey=()=>{let p=prayPlace(),n=p&&nextPrayer(p);return p?wall(Date.now(),p.tz).day+(n?n.day+n.k:''):''}
function prayTick(){
 if(locating&&Date.now()-locating>40000){locating=0;if(screen==='prayCity')render()}
 if($('#prayLine')){let t=prayLine();if($('#prayLine').textContent!==t)$('#prayLine').textContent=t}
 if(screen==='prayers'&&!ask&&prayShown!==prayKey()){let y=scrollY;render();scrollTo(0,y)}
}
function prayersView(){
 let p=prayPlace();prayShown=prayKey()
 if(!p)return hdr('أوقات الصلاة','تُحسب على جهازك دون إنترنت')+wrap(cityPicker())
 let d=wall(Date.now(),p.tz).day,x=prayerCached(p,d),n=nextPrayer(p),none=x.t.sunrise===null
 let date=new Date(d+'T12:00:00').toLocaleDateString('ar-SY',{weekday:'long',day:'numeric',month:'long'})
 return hdr('أوقات الصلاة',esc(p.name),ico('go:prayCity','edit','تغيير المدينة'))+wrap(
 card(`<small>${n&&n.day!==d&&n.k==='fajr'?'الصلاة القادمة · غدًا':'الصلاة القادمة'}</small><h2><span id="prayLine">${prayLine()}</span></h2><small>${esc(date)} · بتوقيت المدينة</small>`)+
 (none?'<div class="hint">الشمس لا تشرق أو لا تغرب في هذه المدينة اليوم، فلا تُحسب أوقات الفجر والمغرب والعشاء. اتبع ما يعتمده مسجد مدينتك.</div>':'')+
 salLinks()+card(PRAYERS.map(([k,name])=>`<div class="line pray${n&&n.day===d&&n.k===k?' now':''}"><b>${name}</b><span>${x.near.includes(k)?pill('تقديري','tag')+' ':''}<b>${x.t[k]===null?'—':prayClock(x.t[k],p.tz)}</b></span></div>`).join(''))+
 (x.near.length?`<div class="hint">في هذه العروض الشمالية يطول الشفق أو لا يغيب، فقُدّر الوقت ${p.high===2?'بنصف الليل':'بسُبع الليل'}. يمكنك تغيير القاعدة من طريقة الحساب.</div>`:'')+
 tile('go:praySet','gear','طريقة الحساب والتعديل',METHODS[p.method].name+' · العصر '+(p.asr===2?'حنفي':'شافعي'))+
 '<p class="note">الشروق نهاية وقت الفجر وليس صلاة. الأوقات محسوبة فلكيًا وقد تختلف دقائق عن تقويم مسجدك؛ عدّلها بالدقائق عند الحاجة، واعتمد المؤذن في الصيام.</p>')
}
function cityPicker(){
 let p=prayPlace()||{lat:'',lon:'',tz:deviceZone()},zs=Array.from(new Set([p.tz,deviceZone(),...ZONES])).sort()
 return card(`<h2>موقعي الحالي</h2><p>قراءة واحدة تقريبية عند الضغط، تُحفظ على جهازك فقط ولا تُرسل من ميثاق. يمكنك رفض الإذن واختيار المدينة يدويًا.</p>`+btn('locate',locating?'جارٍ تحديد الموقع…':'تحديد موقعي مرة واحدة','sub','shield'))+
 `<input placeholder="ابحث باسم المدينة أو الدولة" id="findCity" aria-label="ابحث باسم المدينة أو الدولة"><div id="cities" class="stack">${cityTiles('')}</div>`+
 card(`<h2>مدينتي غير موجودة</h2>`+field('cName','الاسم','','','','text')+row(coord('cLat','خط العرض',p.lat),coord('cLon','خط الطول',p.lon))+
 select('cZone','المنطقة الزمنية',zs.map(z=>[z,z]),p.tz)+'<small>الشمال والشرق موجب، والجنوب والغرب سالب. مثال دمشق: ٣٣٫٥١ و ٣٦٫٢٩.</small>'+btn('saveCoord','حفظ الإحداثيات','sub','check'))
}
const coord=(id,t,v)=>`<label class="field">${t}<input id="${id}" type="text" dir="ltr" maxlength="12" value="${esc(v)}"></label>`,
plain=s=>s.replace(/[\u064B-\u0652\u0640]/g,'').replace(/[إأآ]/g,'ا').replace(/ة/g,'ه').replace(/ى/g,'ي').replace(/[\s()]/g,'')
/* Without a search the first countries of the list are enough; hundreds of buttons only slow the page. */
function cityTiles(q){
 let k=plain(q),all=cityList().map((c,i)=>({...c,i})),hit=k?all.filter(c=>plain(c.name).includes(k)||plain(c.country).includes(k)):all
 return hit.slice(0,k?60:12).map(c=>`<button class="tile" data-a="city:${c.i}"><b class="grow">${c.name}</b><small>${c.country}</small></button>`).join('')+
 (!hit.length?'<small>لا توجد مدينة بهذا الاسم. جرّب أقرب مدينة كبيرة أو أدخل الإحداثيات.</small>':hit.length>(k?60:12)?`<small>${ar(hit.length)} مدينة. اكتب الاسم لتضييق القائمة.</small>`:'')
}
const cityView=()=>hdr('اختيار المدينة')+wrap(cityPicker())
function praySetView(){
 let p=prayPlace();if(!p)return cityView()
 return hdr('طريقة الحساب والتعديل',esc(p.name))+wrap(
 card(select('pMethod','طريقة الحساب',Object.entries(METHODS).map(([k,m])=>[k,m.name]),p.method)+
 select('pAsr','وقت العصر',[[1,'الجمهور (شافعي ومالكي وحنبلي)'],[2,'حنفي']],p.asr)+
 select('pHigh','تقدير الفجر والعشاء في المدن الشمالية',[[7,'سُبع الليل'],[2,'نصف الليل']],p.high)+
 '<small>يُستخدم التقدير فوق خط ٤٨ أو حيث لا يغيب الشفق في الصيف، وتظهر كلمة «تقديري» عند تطبيقه.</small>')+
 card('<h2>تعديل بالدقائق</h2><p>قارن بتقويم مسجدك وعدّل الفرق إن وُجد.</p>'+[0,2,4].map(i=>row(...PRAYERS.slice(i,i+2).map(([k,name])=>select('adj_'+k,name,Array.from({length:61},(_,n)=>30-n).map(n=>[n,n?ar(Math.abs(n))+(n>0?' بعد':' قبل'):'دون تعديل']),(p.adj||{})[k]||0)))).join(''))+
 btn('savePray','حفظ','','check'))
}
/* The method follows the country until the person picks one. */
function setPlace(c,name){
 if(!zoneOk(c.tz))return notify('المنطقة الزمنية غير معروفة على هذا الجهاز. حدّث Android System WebView.')
 let old=prayPlace()||PRAY_BASE,method=old.chosen?old.method:METHOD_OF[c.cc]||'mwl'
 put('pray',{...PRAY_BASE,...old,name:name.slice(0,60),lat:c.lat,lon:c.lon,tz:c.tz,method});act('salatReset');locating=0
 historyStack=historyStack.filter(s=>!['prayers','prayCity'].includes(s));let h=historyStack.length?historyStack:['home']
 go('prayers',false);historyStack=h;notify('حُفظ الموقع · '+METHODS[method].name)
}
function located(){
 let r=get('located',null);raw('located','');if(!r||!locating)return
 locating=0
 if(r.error){if(['prayers','prayCity'].includes(screen))render();return notify({denied:'لم يُمنح إذن الموقع. اختر مدينتك من القائمة.',off:'خدمة الموقع مطفأة على الهاتف. شغّلها أو اختر مدينتك من القائمة.'}[r.error]||'تعذّر تحديد الموقع. اختر مدينتك من القائمة.')}
 if(!['prayers','prayCity'].includes(screen))return
 let far=c=>Math.hypot(c.lat-r.lat,(c.lon-r.lon)*Math.cos(r.lat*Math.PI/180))*111,near=cityList().sort((a,b)=>far(a)-far(b))[0],km=far(near)
 setPlace({lat:r.lat,lon:r.lon,tz:deviceZone(),cc:km<150?near.cc:''},km<60?'موقعي قرب '+near.name:'موقعي')
}
function prayAction(k,v){
 switch(k){
 case 'city':{let c=cityList()[+v];setPlace(c,c.name);return true}
 case 'locate':if(!locating){locating=Date.now();act('locate');render()}return true
 case 'saveCoord':{
  let read=id=>{let t=val(id).replace(/[٠-٩]/g,x=>'٠١٢٣٤٥٦٧٨٩'.indexOf(x)).replace(/[٫,،]/g,'.').replace('−','-');return /^[+-]?\d{1,3}(\.\d+)?$/.test(t)?+t:NaN},lat=read('cLat'),lon=read('cLon')
  if(!(Math.abs(lat)<=90&&Math.abs(lon)<=180))notify('اكتب إحداثيات صحيحة: العرض حتى ٩٠ والطول حتى ١٨٠')
  else setPlace({lat,lon,tz:val('cZone'),cc:''},val('cName')||'موقع مخصّص')
  return true}
 case 'savePray':{
  let p=prayPlace(),adj={};for(let [x] of PRAYERS)adj[x]=+val('adj_'+x)
  put('pray',{...p,chosen:p.chosen||val('pMethod')!==p.method,method:val('pMethod'),asr:+val('pAsr'),high:+val('pHigh'),adj});act('salatReset');back();notify('حُفظت طريقة الحساب');return true}
 }
 return false
}
