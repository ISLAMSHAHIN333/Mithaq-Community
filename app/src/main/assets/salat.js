'use strict'
const SAL_NAMES={fajr:'الفجر',dhuhr:'الظهر',asr:'العصر',maghrib:'المغرب',isha:'العشاء',duha:'الضحى'},
 SAL_KEYS=Object.keys(SAL_NAMES),FARD=SAL_KEYS.slice(0,5),
 SAL_SUN={fajr:[['fajrPre','قبل الفجر',2]],dhuhr:[['dhuhrPre','قبل الظهر',4],['dhuhrPost','بعد الظهر',2]],asr:[],maghrib:[['maghribPost','بعد المغرب',2]],isha:[['ishaPost','بعد العشاء',2]],duha:[]},
 SAL_PARTS=[].concat(...Object.values(SAL_SUN)),
 SAL_DEFAULT={on:true,at:true,pre:true,lead:15,duhaMin:30,after:15,mode:'ask',askAt:'end',adhan:true,level:85,sound:true,vibrate:true,panel:true,quiet:true,fajr:true,dhuhr:true,asr:true,maghrib:true,isha:true,duha:true},
 salCfg=()=>({...SAL_DEFAULT,...get('salatCfg',{})}),
 salToday=()=>{let p=prayPlace();return p?wall(Date.now(),p.tz).day:day()},
 salRead=d=>get('salat:'+d,{}),
 salTotals=r=>({done:FARD.filter(k=>r[k]===1).length,paid:FARD.filter(k=>r[k]===2).length,miss:FARD.filter(k=>r[k]===0).length,sun:SAL_PARTS.reduce((a,[k])=>a+(r[k]||0),0)}),
 salName=(k,v)=>v===undefined?'غير مسجّلة':k==='duha'?v?'صلّيت':'لم أصلِّ':['فائتة','حاضر','قضاء'][v],
 salDate=d=>new Date(d+'T12:00:00').toLocaleDateString('ar-SY',{weekday:'long',day:'numeric',month:'long',year:'numeric'})
let salDay='',salEdit=null,salWait=0,salRenderedDay='',salSnapshot='',salMinute=-1
function salTimes(d){
 const p=prayPlace();if(!p)return {}
 const t=prayerCached(p,d).t,tom=prayerCached(p,shiftDay(d,1)).t,c=salCfg()
 const normal=prayerCached({...p,adj:{}},d).t
 const start=t.sunrise&&Math.max(t.sunrise+c.duhaMin*60000,normal.sunrise+(p.method==='tr'?27:20)*60000)
 const end=Math.min(t.dhuhr,normal.dhuhr-(p.method==='tr'?300000:0))-1200000
 return {fajr:[t.fajr,t.sunrise],dhuhr:[t.dhuhr,t.asr],asr:[t.asr,t.maghrib],maghrib:[t.maghrib,t.isha],isha:[t.isha,tom.fajr],duha:[start&&start<end?start:null,end]}
}
function salDebts(){
 const all=JSON.parse(N.all()),list=[]
 for(const key of Object.keys(all).filter(k=>/^salat:\d{4}-\d\d-\d\d$/.test(k)).sort()){
  const d=key.slice(6);let r
  try{r=JSON.parse(all[key])}catch(e){continue}
  for(const k of FARD)if(r&&r[k]===0)list.push({d,k,auto:!!r[k+'Auto']})
 }
 return list
}
function salLinks(){
 const t=salTotals(salRead(salToday())),c=salCfg()
 return tile('salToday','list','سجلّ الصلاة',ar(t.done)+' من ٥ حاضر · '+ar(t.sun)+' من ١٢ راتبة'+(t.miss?' · '+ar(t.miss)+' فائتة':''))+
 tile('go:salSettings','bell','تنبيهات الصلاة والضحى',!c.on?'متوقفة':!prayPlace()?'اختر المدينة لتشغيل التنبيهات':c.pre?'قبل الأذان بـ '+ar(c.lead)+' د · ضبط الصوت والمواعيد':'ضبط الصوت والمواعيد')
}
function salSettings(){
 const p=prayPlace(),c=salCfg()
 return hdr('تنبيهات الصلاة',p?esc(p.name):'اختر مدينتك أولًا')+wrap(
 (!p?tile('go:prayers','clock','اختيار المدينة','يُحسب الأذان حسب المدينة المختارة'):'')+
 (!S.enabled||!S.notify||!S.alarm||!S.overlay?tile('go:permissions','shield','مراجعة التفعيل والصلاحيات','فعّل التذكيرات والإشعارات والمنبّهات الدقيقة والظهور فوق التطبيقات'):'')+
 card(toggle('sa_on','تنبيهات الصلاة والسجلّ التلقائي',c.on,'إيقافها يحفظ السجلّ السابق')+
 toggle('sa_pre','تنبيه قبل الأذان',c.pre)+field('sa_lead','قبل الأذان بكم دقيقة؟ · ١ إلى ٩٠',c.lead,1,90)+
 '<small id="saExample"></small>'+toggle('sa_at','تنبيه عند دخول الوقت',c.at)+
 toggle('sa_panel','شاشة عند اقتراب الأذان ودخول الوقت',c.panel,'يصل التنبيه حتى لو كانت الشاشة مطفأة')+
 toggle('sa_duha','تذكير الضحى',c.duha,'مستقلّ عن السنن الرواتب ولا يُحسب من الفوائت')+field('sa_duhaMin','بعد الشروق بالدقائق · ٢٠ إلى ٢٤٠',c.duhaMin,20,240))+
 card('<h2>تسجيل الصلاة</h2>'+select('sa_askAt','متى أسألك «هل صلّيت؟»', [['end','قبل نهاية الوقت بمهلة التنبيه'],['start','بعد دخول الوقت'],['both','بعد دخول الوقت وقبل نهايته']],c.askAt)+
 field('sa_after','مهلة السؤال بعد دخول الوقت · ٠ إلى ١٢٠ دقيقة',c.after,0,120)+
 select('sa_mode','نوع التذكير بالتسجيل',[['ask','شاشة للإجابة أو التأجيل'],['note','إشعار فقط'],['off','تسجيل يدوي دون سؤال']],c.mode)+
 '<small>عند اقتراب العصر يسألك ميثاق عن الظهر. «لاحقًا» تعيد السؤال بعد ٥ دقائق حتى انتهاء الوقت. تُسجّل الفريضة التي لم تؤكّدها فائتةً تلقائيًا ويمكنك تصحيحها.</small>')+
 card('<h2>الصوت</h2>'+toggle('sa_adhan','صوت الأذان الكامل',c.adhan,'داخل ميثاق، اضغط خفض الصوت لكتم الأذان الجاري. من شاشة القفل استخدم إشعار الكتم.')+
 field('sa_level','مستوى الأذان من صوت المنبّه · ١ إلى ١٠٠٪',c.level,1,100)+
 toggle('sa_quiet','احترام الصامت والاهتزاز',c.quiet,'عند إيقافه يُستخدم صوت المنبّه. تبقى قيود النظام سارية.')+
 toggle('sa_sound','نغمة لباقي التنبيهات',c.sound)+toggle('sa_vibrate','اهتزاز',c.vibrate)+
 ['main','fajr'].map((k,i)=>'<div class="saFile"><b>'+(i?'أذان الفجر':'الأذان الأساسي')+'</b><small id="saFile'+i+'">'+salFileText(i)+'</small>'+
 row(btn('saSound:'+k,'استماع','sub','play'),btn('saPick:'+k,'اختيار ملف','sub'))+link('saReset:'+k,'استعادة الافتراضي')+'</div>').join('')+
 '<small>ملفك الشخصي يبقى على الهاتف ولا يدخل في النسخة الاحتياطية. المعاينة تستخدم صوت الوسائط.</small>')+
 card('<h2>الصلوات المنبّه إليها</h2>'+FARD.map(k=>toggle('sa_'+k,SAL_NAMES[k],c[k])).join('')+'<small>يبقى سجل الفرائض الخمس متاحًا حتى إذا كتمت التنبيهات لصلاة بعينها.</small>')+
 '<div class="saSave">'+btn('saSaveCfg','حفظ التنبيهات','','check')+'</div>'+
 '<small>الأذان الأساسي · Beautiful adhan، تسجيل Adam-synagda، CC0. الفجر · Islamic Center Malmö، بصوت Besim Azemi، ٢٠١٢، CC BY 3.0. استُخرج الصوت وقُصّت المقدمة والخاتمة وعُدّل مستواه. المصدر ويكيميديا كومنز.</small>')
}
function salFileText(i){return (i?S.customFajr:S.customAdhan)?'ملفك الشخصي':i?'مدمج مع «الصلاة خير من النوم»':'أذان مدمج دون إنترنت'}
function salSaveSettings(){
 const c=salCfg()
 for(const k of Object.keys(SAL_DEFAULT))if($('#sa_'+k)&&typeof SAL_DEFAULT[k]==='boolean')c[k]=checked('sa_'+k)
 for(const [k,min,max] of [['lead',1,90],['duhaMin',20,240],['after',0,120],['level',1,100]]){
  let x=val('sa_'+k).replace(/[٠-٩]/g,a=>'٠١٢٣٤٥٦٧٨٩'.indexOf(a))
  if(!/^\d+$/.test(x)||+x<min||+x>max){$('#sa_'+k).focus();return notify('اختر عددًا بين '+ar(min)+' و'+ar(max))}
  c[k]=+x
 }
 c.askAt=val('sa_askAt');c.mode=val('sa_mode')
 put('salatCfg',c);act('muteAdhan');act('salat');back();notify('حُفظت تنبيهات الصلاة')
}
function salLedger(){
 const d=salDay||salToday(),t=salToday(),p=prayPlace(),times=salTimes(d),r=salRead(d),v=salTotals(r),debts=salDebts()
 salDay=d;salRenderedDay=t;salMinute=Math.floor(Date.now()/60000);salSnapshot=N.get('salat:'+d)
 let rows=SAL_KEYS.map(k=>{
   const time=times[k]&&times[k][0],future=time&&time>Date.now(),id=r[k],
   parts=SAL_SUN[k].map(([n,l,count])=>'<small>'+l+' · '+(n in r?ar(r[n])+' / '+ar(count):'—')+'</small>').join('')
   return '<tr><th scope="row">'+SAL_NAMES[k]+'<small>'+(time&&p?prayClock(time,p.tz):'')+'</small></th><td><button class="saState st'+id+'" data-a="saEdit:'+k+'" '+(future?'disabled':'')+'>'+(future?'لم يحن':salName(k,id))+'</button>'+(id===0&&r[k+'Auto']?'<small>تلقائيًا</small>':'')+'</td><td>'+(parts||'<small>'+(k==='duha'?'مستقلّة':'—')+'</small>')+'</td></tr>'
 }).join('')
 return hdr('سجلّ الصلاة',p?esc(p.name):'تسجيل يدوي',ico('go:salSettings','gear','ضبط التنبيهات'))+wrap(
   card(row(ico('saPrev','next','اليوم السابق'),'<b>'+esc(salDate(d))+'</b>',d<t?ico('saNext','back','اليوم التالي'):ic('clock'))+
   row('<input type="date" id="saDate" value="'+d+'" max="'+t+'" aria-label="تاريخ السجلّ">',btn('saToday','اليوم','minor sub')))+
   '<div class="saTotals"><div><small>حاضر</small><b>'+ar(v.done)+' / ٥</b></div><div><small>الرواتب</small><b>'+ar(v.sun)+' / ١٢</b></div><div><small>قضاء منجز</small><b>'+ar(v.paid)+'</b></div></div>'+
   card('<table class="saTable"><thead><tr><th>الصلاة</th><th>التسجيل</th><th>الرواتب</th></tr></thead><tbody>'+rows+'</tbody></table><small>اضغط حالة الصلاة لتسجيلها أو تصحيحها. «تلقائيًا» تعني أن الوقت مضى دون تسجيل منك.</small>')+
   tile('go:salDebts','clock','الصلوات الفائتة',debts.length?'بقي للقضاء '+ar(debts.length)+' · عرض التواريخ والتصحيح':'لا توجد فوائت مسجّلة')+
   section('آخر ٧ أيام',link('csv','تصدير CSV'))+card('<table class="saTable mini"><thead><tr><th>اليوم</th><th>حاضر</th><th>فائتة</th><th>الرواتب</th><th>الضحى</th></tr></thead><tbody>'+
    Array.from({length:7},(_,i)=>{const a=shiftDay(d,-i),s=salRead(a),m=salTotals(s);return '<tr><td>'+link('saDate:'+a,ar(a.slice(5)))+'</td><td>'+ar(m.done)+'</td><td>'+ar(m.miss)+'</td><td>'+ar(m.sun)+'</td><td>'+(['لا','نعم'][s.duha]||'—')+'</td></tr>'}).join('')+'</tbody></table>')+
    '<small>مجموع السنن الرواتب حسب حديث أم حبيبة، جامع الترمذي ٤١٥. الضحى مستقلّة. نهاية الوقت في السجلّ للفجر عند الشروق، وللعشاء عند فجر الغد، ولسائر الفرائض عند الصلاة التالية.</small>')
}
function salDebtView(){
 const entries=salDebts()
 return hdr('الصلوات الفائتة','اختر صلاةً لتسجيل قضائها أو تصحيحها')+wrap(
 card('<h2>بقي للقضاء · '+ar(entries.length)+'</h2>'+FARD.map(k=>line('<span>'+SAL_NAMES[k]+'</span>',pill(ar(entries.filter(x=>x.k===k).length)))).join(''))+
 (entries.length?entries.map(x=>tile('saDebt:'+x.d+'_'+x.k,'clock',SAL_NAMES[x.k],esc(salDate(x.d))+(x.auto?' · فائتة تلقائيًا':''))).join(''):'<p class="hint">لا توجد صلاة مسجّلة فائتة.</p>'))
}
function salValid(token){
 const [d,k]=String(token).split('_')
 return /^\d{4}-\d\d-\d\d$/.test(d)&&SAL_KEYS.includes(k)&&Number.isFinite(utcDay(d))&&shiftDay(d,0)===d
}
function salShow(d,k,kind='manual',cardId=''){
 if(!salValid(d+'_'+k))return
 const t=salTimes(d)[k]||[null,null],r=salRead(d)
 if(kind==='manual'&&t[0]&&Date.now()<t[0])return notify('لم يدخل وقت الصلاة بعد')
 salEdit={d,k,kind,cardId,t,step:r[k]===1&&kind==='ask'?SAL_SUN[k].findIndex(([n])=>!(n in r)):-1}
 salDraw()
}
function salDraw(){
 const e=salEdit;if(!e)return
 const {d,k,kind,cardId,t,step}=e,r=salRead(d),name=SAL_NAMES[k],before=kind==='pre',askNow=kind==='ask',manual=kind==='manual',f=k!=='duha'
 const debts=salDebts(),old=debts.filter(x=>x.d<d&&x.k===k),todayMissed=debts.filter(x=>x.d===d)
 let title=before?'اقترب أذان '+name:askNow?'هل صلّيت '+name+'؟':manual?'صلاة '+name:k==='duha'?'صلاة الضحى':'حان وقت '+name
 let title2=esc(salDate(d)),choices='',body='',deadline=before?t[0]:askNow?t[1]:0
 const later=btn('saLater','ذكّرني بعد ٥ دقائق','sub','clock')
 if(step>=0){
  let [n,l,total]=SAL_SUN[k][step]
  title='هل صلّيت سنة '+name+'؟'
  title2=l+' · '+(total===2?'ركعتان':'أربع ركعات')
  body='<p>عدد الركعات التي صلّيتها</p>'
  choices=btn('saPart:'+total,total===2?'نعم، ركعتين':'نعم، أربع ركعات','','check')+
   (total===4?btn('saPart:2','ركعتين فقط','sub'):'')+btn('saPart:0','لا','sub')+
   (manual?link('saClose','إغلاق'):later)
 }else if(before){
  choices=btn('saClose','حسنًا','','check')
 }else{
  if(manual&&r[k]!==undefined)body+='<p>المسجّل حاليًا · '+salName(k,r[k])+(r[k+'Auto']?' تلقائيًا':'')+'</p>'
  let future=t[0]&&Date.now()<t[0]
  if(!future)choices=btn('saPresent',manual&&f?'صلّيت حاضرًا':'صلّيت','','check')
  if(!manual){
   choices+=later
   if(!askNow&&f)choices+=link('saClose','سأصلّي الآن')
   if(!f)choices+=link('saMiss','لم أصلِّ')
  }else{
   if(f&&(r[k]===0||r[k]===2||(t[1]?Date.now()>=t[1]:d<salToday())))choices+=btn('saPaid','صلّيت قضاءً','sub','check')
   choices+=btn('saMiss',f?'تسجيل فائتة':'لم أصلِّ','sub')+link('saClose','إلغاء')
  }
 }
 if(!manual&&step<0){
  if(askNow&&f){
   const next={fajr:'الشروق',dhuhr:'أذان العصر',asr:'أذان المغرب',maghrib:'أذان العشاء',isha:'أذان الفجر'}
   title2='حتّى '+next[k]
  }
  if(todayMissed.length||old.length)body+='<div class="saOutstanding">'+(todayMissed.length?'فوائت اليوم · '+todayMissed.map(x=>SAL_NAMES[x.k]).join('، '):'')+
     (old.length?'<div>عليك قضاء '+name+' من أيام سابقة · '+ar(old.length)+'</div>':'')+'</div>'
 }
 let shell=$('#salatSheet')
 if(!shell){document.body.insertAdjacentHTML('beforeend','<div id="salatSheet" role="dialog" aria-modal="true" aria-labelledby="saTitle"></div>');shell=$('#salatSheet')}
 root.setAttribute('inert','')
 shell.innerHTML='<div class="saDialog stack"><div class="saOrb">'+ic(before?'clock':k==='duha'?'sun':k==='isha'?'moon':'bell')+
 '</div><div><h1 id="saTitle">'+title+'</h1><p>'+title2+'</p></div>'+
 (deadline&&step<0?'<b id="saRemainder"></b>':'')+body+'<div class="stack">'+choices+'</div><div id="saMute"></div></div>'
 e.deadline=deadline
 salUpdate()
}
function salUpdate(){
 if(!salEdit)return
 const left=$('#saRemainder'),mute=$('#saMute')
 if(left){let txt='باقي '+ar(Math.max(0,Math.ceil((salEdit.deadline-Date.now())/60000)))+' دقيقة';if(left.textContent!==txt)left.textContent=txt}
 if(mute&&!!mute.firstChild!==!!S.playingAdhan)mute.innerHTML=S.playingAdhan?btn('saMute','كتم الأذان · خفض الصوت','sub'):''
}
function salHide(){
 salEdit=null
 const s=$('#salatSheet')
 if(s){s.remove();root.removeAttribute('inert')}
}
function salClose(){
 const e=salEdit;if(!e)return
 salWait=Date.now()+1100
 salHide()
 act('salat',e.cardId);if(e.kind!=='manual'&&S.playingAdhan)act('muteAdhan')
 if(['salLedger','salDebts','home','prayers','stats'].includes(screen)){let y=scrollY;render();scrollTo(0,y)}
}
function salAnswer(value){
 const e=salEdit;if(!e)return
 const {k,d,t}=e,r=salRead(d)
 if(value===1&&t[0]&&Date.now()<t[0])return
 if(value===2&&(k==='duha'||r[k]!==0&&r[k]!==2&&(t[1]?Date.now()<t[1]:d>=salToday())))return
 if(value!==1)for(const [n] of SAL_SUN[k])delete r[n]
 r[k]=value;r[k+'At']=Date.now();delete r[k+'Auto'];delete r[k+'Later']
 put('salat:'+d,r)
 if(value===1&&SAL_SUN[k].length){e.step=0;salDraw()}else salClose()
}
function salAction(k,v){
 switch(k){
 case 'salToday':salDay=salToday();go('salLedger');return true
 case 'saToday':salDay=salToday();render();return true
 case 'saPrev':case 'saNext':case 'saDate':{
  const d=k==='saDate'?v:shiftDay(salDay,k==='saNext'?1:-1)
  if(salValid(d+'_fajr')&&d<=salToday()){salDay=d;render();scrollTo(0,0)}return true}
 case 'saEdit':salShow(salDay,v);return true
 case 'saDebt':if(salValid(v))salShow(...v.split('_'));return true
 case 'saSaveCfg':salSaveSettings();return true
 case 'saSound':act(S.playingAdhan?'muteAdhan':'playAdhan',v);return true
 case 'saMute':act('muteAdhan');return true
 case 'saPick':act('pickAdhan',v);return true
 case 'saReset':act('resetAdhan',v);return true
 case 'saPresent':salAnswer(1);return true
 case 'saPaid':salAnswer(2);return true
 case 'saMiss':salAnswer(0);return true
 case 'saPart':{
  const e=salEdit;if(!e||!SAL_SUN[e.k][e.step])return true
  const [n,l,max]=SAL_SUN[e.k][e.step],r=salRead(e.d)
  if(![0,2,4].includes(+v)||+v>max)return true
  r[n]=+v;delete r[e.k+'Later'];put('salat:'+e.d,r)
  if(++e.step<SAL_SUN[e.k].length)salDraw();else salClose()
  return true}
 case 'saLater':{
  const e=salEdit;if(e){let r=salRead(e.d);r[e.k+'Later']=Date.now()+300000;put('salat:'+e.d,r);salClose()}return true}
 case 'saClose':salClose();return true
 }
 return false
}
function salCycle(){
 if(screen==='salSettings'){
  for(let i=0;i<2;i++){
   let f=$('#saFile'+i),l=salFileText(i)
   if(f&&f.textContent!==l)f.textContent=l
  }
  document.querySelectorAll('[data-a^="saSound:"] span').forEach(el=>{let s=S.playingAdhan?'كتم':'استماع';if(el.textContent!==s)el.textContent=s})
  const ex=$('#saExample')
  if(ex){let v=num('sa_lead',1,90),t='مثال · إذا كان الأذان الساعة ٤ مساءً يصلك التنبيه '+hm(960-v);if(t!==ex.textContent)ex.textContent=t}
 }
 if(salEdit){
  let e=salEdit
  if(S.blocked&&e.kind!=='manual'){salHide();return}
  if(e.kind==='manual'||e.step>=0&&(!e.t[1]||e.t[1]>Date.now())){salUpdate();return}
  if(S.openSalat&&(S.openSalat===e.d+'_'+e.k||e.kind==='pre'&&S.openSalat==='times'))raw('openSalat','')
  if(e.kind==='ask'?S.salatPending!==e.d+'_'+e.k:S.salatPending||e.cardId&&S.salatCard!==e.cardId)salHide()
  else{salUpdate();return}
 }
 if(screen==='salLedger'&&(salMinute!==Math.floor(Date.now()/60000)||salRenderedDay!==salToday()||salSnapshot!==N.get('salat:'+salDay))){if(salRenderedDay===salDay)salDay=salToday();render()}
 if(S.blocked||Date.now()<salWait||(!S.openSalat&&!S.salatPending&&!S.salatCard))return
 const id=S.salatCard||'',target=S.salatPending,explicit=S.openSalat
 if(explicit)raw('openSalat','')
 if(target&&salValid(target)){let [d,k]=target.split('_');salShow(d,k,'ask',id);return}
 if(id&&salValid(id)){let [d,k,type]=id.split('_');salShow(d,k,type==='0'?'pre':'at',id);return}
 if(explicit&&!locked){
  if(explicit==='times')go('prayers')
  else if(salValid(explicit)){salDay=explicit.split('_')[0];go('salLedger');salShow(...explicit.split('_'))}
 }
}
