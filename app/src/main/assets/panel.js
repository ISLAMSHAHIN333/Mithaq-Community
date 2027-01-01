'use strict'
function welcome(){
 return `<div class="intro center"><img src="mark.png" alt=""><h1>ميثاق</h1><p>وِردُ القرآن وأذكارُ اليوم</p><div class="stack"><label class="field" style="text-align:right">بأيّ اسم نناديك؟<input maxlength="36" id="name" placeholder="اسمك أو لقبك" autocomplete="off"></label>
 ${btn('welcome','البدء على هذا الجهاز','goldbg','next')}<p class="note">يمكنك المتابعة باسم ضيف. يبقى تقدّمك على جهازك دون حساب، ولا يحتاج المصحف إلى إنترنت.</p></div></div>`
}
function dueText(){
 if(!S.enabled)return 'التذكيرات متوقفة · القراءة اليدوية متاحة'
 if(!S.running)return 'جارٍ تهيئة خدمة التذكير'
 if(S.blocked)return S.hold>Date.now()?'تأجيل مؤقّت · '+dur(S.hold-Date.now()):'مؤجّل أثناء الاتصال أو القيادة'
 let parts=[]
 if(C.qOn){let n=Math.max(0,C.qMin*60000-S.qMs);parts.push('القرآن بعد '+(n?dur(n):dur(C.grace*60000-S.continuous)))}
 if(C.dOn)parts.push('الذكر بعد '+dur(Math.max(0,C.dMin*60000-S.dMs)))
 return parts.join('  ·  ')||'أوقات الأذكار حسب إعداداتك'
}
function home(){
 let p=currentPlan(),q=stat(),t=total(),drive=N.get('drive')==='1',date=new Date().toLocaleDateString('ar-SY',{weekday:'long',day:'numeric',month:'long'})
 let hero=`<header class="hero"><div class="wrap">${line('<span class="brand"><img src="mark.png" alt="">ميثاق</span>',row(ico('theme',C.night?'sun':'moon','المظهر'),ico('go:permissions','bell','التذكيرات')))}
 <div><small>${esc(date)}</small><h2>${user==='ضيف'?'السلام عليكم':'أهلًا، '+esc(user)}</h2><small id="dueText">${dueText()}</small></div></div></header>`
 let main=card(line(`<h2>${esc(p.name)}</h2>`,pill('ص '+ar(p.cursor)))+
 `<p>${bookNote(p.cursor)}</p>`+progress(p.visited.length,p.to-p.from+1)+
 line(`<small>${ar(p.visited.length)} من ${ar(p.to-p.from+1)} صفحة</small>`,link('go:plans','خطط القراءة'))+
 btn('read:'+p.id,'متابعة القراءة','','book'))
 let periods=['am','pm'].map(k=>{
  let x=countInfo(k),current=inWindow(k),text=x.empty||!C[k+'On']?'معطّل':x.done?'اكتمل':current?'حان الوقت':minute()>=C[k+'E']?'فات الوقت':hm(C[k+'B'])
  return card(line(ic(k==='am'?'sun':'moon'),`<small>${text}</small>`)+`<b>${labels[k]}</b>`+
  progress(x.now,x.goal)+`<small>${ar(x.now)} من ${ar(x.goal)} عدّة</small>`+btn('session:'+k,x.done?'قراءة حرّة':x.started?'متابعة':'فتح الورد','sub'))
 }).join('')
 return hero+wrap((typeof bubbleCard==='function'?bubbleCard():'')+main+(drive?btn('drive','إنهاء وضع القيادة','sub'):!S.enabled?tile('go:permissions','bell','تفعيل التذكيرات','راجع الصلاحيات قبل التشغيل'):!S.overlay||!S.notify?tile('go:permissions','shield','مراجعة الصلاحيات','بعض التذكيرات قد لا تظهر تلقائيًا'):'')+prayTile()+tile('salToday','list','سجلّ الصلاة','الفرائض والرواتب والضحى')+
 section('أوراد اليوم',link('go:list','إدارة الأذكار'))+`<div class="grid">${periods}</div>`+
 tile('beads','beads','السبحة الإلكترونية',get('tas')?'لديك جلسة محفوظة':'ابدأ جلسة جديدة أو عدًّا مفتوحًا')+section('حصيلة اليوم',link('go:stats','السجل الكامل'))+
 card(`<div class="metrics"><div><b>${ar(q.pages||0)}</b><small>صفحات</small></div><div><b>${ar(t)}</b><small>رصيد الأذكار</small></div><div><b>${ar(Math.max(0,3-(q.skips||0)))}</b><small>تخطّيات متبقية</small></div></div>`+progress(t,C.dGoal)+`<small>هدف الذكر اليومي ${ar(C.dGoal)}</small>`)+
 '<small class="center">﴿ أَلَا بِذِكْرِ اللَّهِ تَطْمَئِنُّ الْقُلُوبُ ﴾</small>')+nav()
}
function permissions(){
 const items=[['notify','الإشعارات','لإظهار الذكر وحالة الخدمة والتنبيه عند استحقاق الورد.'],['overlay','الظهور فوق التطبيقات','لنافذة الذكر وسط الشاشة وفتح الورد عند السماح. لا يقرأ محتوى شاشتك.'],['alarm','المنبّهات الدقيقة','لجدولة موعد الصباح والمساء أثناء سكون الجهاز.'],['screen','تنبيهات ملء الشاشة','لطلب إضاءة الشاشة عند حلول وقت أذكار الصباح أو المساء.'],['battery','العمل في الخلفية','اختر ميثاق من قائمة التطبيقات واجعل استخدام البطارية غير مقيّد لاستمرار التذكير.']]
 if(S.api>=31)items.splice(1,0,['phone','أولوية المكالمات · إذن اختياري','لإخفاء الورد وإيقاف التلاوة عند الرنين حتى في الوضع الصامت. يستعلم ميثاق عن حالة الاتصال فقط، ولا يقرأ أرقامًا أو سجلّ المكالمات. قد لا يظهر الرنين الصامت للتطبيق دون هذا الإذن.'])
 return hdr('الصلاحيات والتشغيل','تُمنح كل صلاحية من إعدادات أندرويد')+wrap(
 card(`<h2>اختر ما تسمح به لميثاق</h2><p>التذكير ملزم داخل التطبيق حتى إنجاز المهمة أو استخدام خيار الطوارئ. إذا خرجت أثناء الورد يعيدك ميثاق إليه عند السماح بالظهور فوق التطبيقات، وللمكالمات زر اتصال. السماح بالعرض لا يضمن الفتح التلقائي على كل الأجهزة.</p>`+
 (S.enabled?'':btn('preset','ضبط الأوقات واختيار الأذكار أولًا','sub','gear'))+btn(S.enabled?'go:home':'enableService',S.enabled?'متابعة إلى اليوم':'تفعيل التذكيرات الآن','','bell')+
 (!S.enabled?btn('go:home','القراءة يدويًا الآن','sub'):'') )+
 items.filter(([k])=>!(k==='alarm'&&S.api<31||k==='screen'&&S.api<34)).map(([k,t,d])=>card(line(`<h2>${t}</h2>`,pill(S[k]?'ممنوح':'غير ممنوح',S[k]?'':'bad'))+`<p>${d}</p>${btn('perm:'+k,'فتح الإعدادات','wide '+(S[k]?'sub':''),'shield')}`)).join('')+
 (/xiaomi|redmi|poco/i.test(S.maker)?card(`<h2>إعدادات شاومي وريدمي</h2><p>فعّل التشغيل التلقائي، واسمح بفتح النوافذ في الخلفية وعلى شاشة القفل إن ظهرت هذه الخيارات. تختلف أسماؤها باختلاف إصدار النظام.</p>`+btn('perm:auto','التشغيل التلقائي','sub')):'')+
 card(`<h2>اختبار التنبيهات</h2><p>تجربة ذكر لعشر ثوانٍ أو تجربة صفحة القرآن، دون إضافة إنجازات إلى رصيدك.</p>`+btn('demo','اختبار الذكر الآن','sub','bell')+btn('trial','تجربة شاشة القرآن','sub','book'))+
 (S.enabled?'':btn('enableService','تفعيل التذكيرات الآن','','bell')))
}
function settings(){
 return hdr('الإعدادات','ميثاق · ١٫٧','',false)+wrap(
 card(line(`<strong>${esc(user)}</strong>`,pill('ملف محلي'))+
 field('rename','الاسم',user,'','','text')+btn('name','حفظ الاسم','sub minor'))+
 tile('go:permissions','shield','الصلاحيات والتنبيهات',S.enabled?'مفعّلة · راجع حالة الصلاحيات':'متوقفة · اضغط للتفعيل')+
 tile('go:bubbleSettings','beads','الذّكر المستمر','حجم الفقاعة ووضوحها والاهتزاز وأزرار الصوت')+
 tile('go:timing','clock','المواعيد والإلزام','فترات التذكير، المؤقّت، المهلة والطوارئ')+
 tile('go:prayers','clock','أوقات الصلاة','المدينة وطريقة الحساب')+salLinks()+
 tile('go:media','audio','التلاوة والقرّاء','الصوت والبث والتنزيل')+
 tile('go:list','beads','تعديل الأذكار والأعداد','الصباح والمساء والدورية والشخصية')+
 (pendingDay()?card('<p>توجد تعديلات تسري بعد منتصف الليل.</p>'+btn('revoke','إلغاء تعديلات الغد','sub')):'')+
 card(`<h2>التحكم السريع</h2>`+btn('theme',C.night?'المظهر النهاري':'المظهر الليلي','sub',C.night?'sun':'moon')+
 btn('drive',N.get('drive')==='1'?'إيقاف وضع القيادة':'تفعيل وضع القيادة','sub')+
 `<small>تتأجل المهام أثناء المكالمات وعند إعلان أندرويد وضع السيارة. استخدم الزر للقيادة في الحالات الأخرى.</small>`+
 btn('service',S.enabled?'إيقاف التذكيرات غدًا':'تفعيل التذكيرات',S.enabled?'danger':''))+
 card(`<h2>بياناتي</h2><p>النسخة ملف نصي يحوي تقدمك وإعداداتك وأذكارك دون التسجيلات الصوتية. احتفظ به في مكان خاص.</p>`+
 btn('backup','حفظ نسخة احتياطية','sub','down')+btn('restore','استعادة نسخة','sub')+btn('csv','تصدير الإحصائيات إلى CSV','sub'))+
 tile('go:about','book','المصادر والخصوصية','النص والصفحات والأحاديث والتلاوة'))+nav()
}
function timing(){
 let f=pendingDay(),o=f&&f.cfg||C
 return hdr('المواعيد والإلزام','تُحسب المواعيد حسب ساعة الجهاز')+wrap(
 (f&&f.cfg?'<div class="hint">تعرض هذه الصفحة إعدادات الغد المحفوظة.</div>':'')+
 card(toggle('qOn','تذكير القرآن',o.qOn)+field('qMin','بين التذكيرين بالدقائق · ١٠ إلى ١٢٠',o.qMin,10,120)+
 select('mode','طريقة احتساب الوقت',[['sum','مجموع استخدام الشاشة المفتوحة'],['session','جلسة استخدام متواصلة'],['wall','الوقت المنقضي بما فيه إطفاء الشاشة']],o.mode)+
 field('grace','استخدام متواصل قبل العرض بالدقائق · ٠ إلى ٦٠',o.grace,0,60)+
 field('seconds','الحد الأدنى لكل صفحة بالثواني · ١ إلى ١٨٠٠',o.seconds,1,1800)+field('pages','صفحات في كل تذكير · ١ إلى ٦٠٤',o.pages,1,604)+
 `<small>يستمر مؤقّت الصفحة المفتوحة عند إطفاء الشاشة. يتاح التخطي ثلاث مرات في اليوم بعد انتهاء المؤقت. يبدأ رصيد جديد عند منتصف الليل.</small>`)+
 card(toggle('dOn','الذكر الدوري',o.dOn)+field('dMin','الفاصل بالدقائق · ٣ إلى ٦٠',o.dMin,3,60)+toggle('popup','نافذة وسط الشاشة',o.popup,'عند إيقافها يظهر إشعار عادي مع زر للإنجاز.')+
 `<small>لا يشترط للذكر مرور خمس دقائق. لمسة عادية تعرض التفاصيل، وضغطة مطوّلة على النافذة تؤكد الإنجاز.</small>`)+
 ['am','pm'].map(k=>card(toggle(k+'On',labels[k],o[k+'On'])+row(field(k+'B','تبدأ',clock(o[k+'B']),'','','time'),field(k+'E','تنتهي',clock(o[k+'E']),'','','time')))).join('')+
 card(field('ring','إعادة التنبيه حتى أول عدّة بالثواني · ١٠ إلى ٦٠٠',o.ring,10,600)+
 toggle('volKeys','العدّ بزرّي الصوت لكل الأذكار',o.volKeys)+
 field('gap','الفاصل بين الضغطات بالملّي ثانية · ١٠٠ إلى ٣٠٠٠',o.gap,100,3000)+
 toggle('sound','تنبيه صوتي قصير',o.sound)+toggle('vib','الاهتزاز',o.vib)+
 field('emergency','مدة الضغط للطوارئ بالثواني · ١ إلى ٦٠',o.emergency,1,60)+field('rest','مدة التأجيل الطارئ بالدقائق · ١ إلى ١٢٠',o.rest,1,120)+'<small>بعد ثلاثة تأجيلات طارئة في اليوم تصبح مدة كل تأجيل إضافي دقيقة واحدة. مهلة فتح الهاتف ٤٥ ثانية لأول ثلاث مرات ثم ١٥ ثانية. يستمر التوقف أثناء المكالمة عند اكتشافها. لا تُحتسب هذه الحالات ضمن التخطي أو الإنجاز.</small>')+
 card(`<h2>الأهداف</h2>`+field('goal','مدة الختمة بالأيام',o.goal,1,3650)+field('dGoal','الهدف اليومي للأذكار',o.dGoal,1,1000000))+
 `<p>مع تشغيل التذكيرات، التغييرات التي تخفف الإلزام تسري غدًا. لا تُحتسب قراءة الأذكار قبل موعدها لإتمام الورد الإلزامي.</p>`+btn('saveTiming','حفظ الإعدادات','','check'))
}
function saveTiming(){
 let c={...C}
 document.querySelectorAll('input[type=number]').forEach(x=>c[x.id]=num(x.id,+x.min,+x.max))
 document.querySelectorAll('.switch').forEach(x=>c[x.id]=checked(x.id));c.mode=val('mode')
 for(let x of document.querySelectorAll('input[type=time]')){
   if(!x.value)return notify('اختر وقتًا صالحًا')
   let t=x.value.split(':');c[x.id]=Number(t[0])*60+Number(t[1])
 }
 if(c.amB>=c.amE||c.pmB>=c.pmE||c.amE>c.pmB)return notify('اختر فترتين مستقلتين في اليوم، الصباح ثم المساء')
 let weaken=S.enabled&&(c.qMin>C.qMin||c.grace>C.grace||c.dMin>C.dMin||c.pages<C.pages||c.seconds<C.seconds||c.gap<C.gap||c.emergency<C.emergency||c.rest>C.rest||
 ['qOn','amOn','pmOn','dOn'].some(k=>C[k]&&!c[k])||['amB','amE','pmB','pmE'].some(k=>C[k]!==c[k])||C.mode!==c.mode)
 if(weaken){
  for(let k of ['sound','vib','goal','dGoal','popup','ring'])C[k]=c[k]
  put('cfg',C);delayed('cfg',c)
 }else{
  C=c;put('cfg',c)
  let f=pendingDay();if(f&&f.cfg){delete f.cfg;if(f.az||f.disable)put('future',f);else raw('future','')}
  notify('حُفظت المواعيد')
 }
 act('update');back()
}
function about(){
 return hdr('المصادر والخصوصية','ميثاق ١٫٧')+wrap(
 card(`<h2>نص القرآن</h2><p>الرسم العثماني، مشروع تنزيل، الإصدار ١٫١. تُعرض الآيات دون تعديل، وتُفصل البسملة في أول السور. تخطيط صفحات مصحف المدينة بنسخة QPC1 عبر مشروع mushaf-layout. فهرس الصفحات والأجزاء من AlQuran Cloud. التسجيلات من EveryAyah.</p>${link('source:tanzil','Tanzil Project · tanzil.net')}`)+
 card(`<h2>الأذكار</h2><p>استُعين بقوائم إسلام بوك وبيانات azkar-db في ترتيب الأذكار، مع إرجاع نص الآيات إلى المصحف وإضافة مراجع للأحاديث. بعض الأعداد أو الأوقات اختيارات للورد، وقد اختلف العلماء في درجة بعض الروايات. راجع تفاصيل كل ذكر ومصدره. الإلزام خيار شخصي في التطبيق.</p>${link('source:islam','أذكار إسلام بوك')}${link('source:hadith','الموسوعة الحديثية · الدرر السنية')}`)+
 card(`<h2>أوقات الصلاة</h2><p>تُحسب على جهازك من موضع الشمس. أسماء المدن من إعداد ميثاق، وإحداثياتها ومناطقها الزمنية من GeoNames برخصة CC BY 4.0. الموقع اختياري وتقريبي، يُقرأ مرة عند ضغطك ولا يرسله ميثاق.</p>`)+
 card(`<h2>الخصوصية</h2><p>التخزين على الجهاز. لا تسجيل دخول أو إعلانات أو تحليلات مدمجة. يتصل المشغّل بمضيف everyayah.com للتلاوة أو التنزيل عند طلبك. تظهر للمضيف بيانات الاتصال المعتادة ومنها عنوان الشبكة وملف الآية المطلوبة. تفتح روابط المصادر خارج ميثاق.</p>
 <p>يتابع التطبيق وقت الشاشة عند تفعيل الخدمة. تعني علامة الإنجاز تأكيدك الشخصي. لا يتحقق التطبيق من التلفظ أو النظر إلى الشاشة، ولا يمنع إيقافه من النظام.</p>`))
}
function report(){
 const all=JSON.parse(N.all()),keys=new Set([today]),obj=k=>{try{return JSON.parse(all[k]||'{}')}catch(e){return {}}}
 Object.keys(all).filter(k=>/^(native|log|am|pm|salat):\d{4}-\d\d-\d\d$/.test(k)).forEach(k=>keys.add(k.split(':')[1]))
 let byDay={},started=get('startDay',today),first=new Date(started+'T12:00:00')
 for(let j=0;j<3700&&day(first)<=today;j++){keys.add(day(first));first.setDate(first.getDate()+1)}
 let allDays=Array.from(keys).sort().reverse()
 for(let d of allDays){
   let l=obj('log:'+d),n=obj('native:'+d),am=obj('am:'+d),pm=obj('pm:'+d),list=Object.assign(Object.create(null),l.by||{}),audio={}
   for(let src of [n.receipts,n.continuous])for(let [name,v] of Object.entries(src||{}))list[name]=(list[name]||0)+v
   for(let [k,v] of Object.entries(n))if(k.startsWith('hear'))audio[k.slice(4)]=v
   const result=(x,k)=>x.done&&!x.empty?'تم':x.empty?'معطّل':x.started?'جزئي':d===today&&!C[k+'On']?'معطّل':d===today&&minute()<C[k+'E']?'بانتظار الورد':(n[k+'Due']||x.counts?'لم يُقرأ':'دون سجل')
   byDay[d]={date:d,list,audio,balance:sum(list),amText:result(am,'am'),pmText:result(pm,'pm'),ms:n.ms||0,shown:n.shown||0,ack:sum(n.receipts),heard:sum(audio),
    pages:l.pages||0,read:l.read||[],readMs:l.readMs||0,laps:l.laps||0,skips:l.skips||0,emergency:l.emergency||0,dials:l.dials||0,
    am:l.am||0,pm:l.pm||0,tas:l.tas||0,free:l.free||0,sessions:(l.sessions||0)+(n.bubbleSessions||0),continuous:sum(n.continuous)}
 }
 return {byDay,allDays}
}
const statBox=(t,n)=>`<div class="card stat"><b>${typeof n==='number'?ar(n):n}</b><small>${t}</small></div>`
const statsLine=(t,n)=>line(`<p>${esc(t)}</p>`,`<b>${ar(n)}</b>`)
function statsView(){
 let {byDay,allDays}=report(),anchor=viewDay,d=byDay[anchor]
 let days=allDays.filter(v=>dateFilter==='all'||v<=anchor&&(dateFilter==='day'?v===anchor:dateFilter==='week'?v>=atDay(-6,anchor):dateFilter==='month'?v.slice(0,7)===anchor.slice(0,7):v.slice(0,4)===anchor.slice(0,4))).map(v=>byDay[v])
 let az=Object.create(null),med={},count=k=>days.reduce((s,x)=>s+x[k],0)
 for(let x of days)for(let [f,y] of [[x.list,az],[x.audio,med]])for(let [k,v] of Object.entries(f))y[k]=(Number(y[k])||0)+v
 const ranked=o=>Object.keys(o).filter(k=>o[k]>0).sort((a,b)=>o[b]-o[a])
 let series=Array.from({length:7},(_,i)=>byDay[atDay(i-6,anchor)]||{date:atDay(i-6,anchor),balance:0}),max=Math.max(1,...series.map(x=>x.balance))
 let streak=0,active=0,best=0
 for(let i=0;i<allDays.length;i++){let x=byDay[allDays[i]];active=x.pages||x.balance?active+1:0;if(active===i+1)streak=active;best=Math.max(best,active)}
 return hdr('سجل الإنجاز','الأيام حسب توقيت هاتفك',ico('csv','down','تصدير الإحصائيات'),false)+wrap(tile('salToday','list','سجلّ الصلاة','الفرائض والسنن والضحى والفوائت')+
 tabs('filter',[['day','يوم'],['week','أسبوع'],['month','شهر'],['year','سنة'],['all','الكل']],dateFilter)+
 (dateFilter==='all'?'':row(`<input aria-label="التاريخ" type="date" max="${today}" id="dt" value="${anchor}">`,btn('chooseDate','عرض','sub')))+
 (dateFilter==='day'&&d?card(statsLine('أذكار الصباح',d.amText)+statsLine('أذكار المساء',d.pmText)):'')+
 `<div class="grid">${statBox('رصيد الأذكار',count('balance'))}${statBox('صفحات مؤكدة',count('pages'))}${statBox('وقت القراءة',dur(count('readMs')))}${statBox('وقت الاستماع',dur(count('heard')))}${statBox('ختمات مكتملة',count('laps'))}${statBox('وقت الشاشة',dur(count('ms')))}</div>`+
 section('رصيد آخر سبعة أيام')+
 card(`<div class="timeline">${series.map(x=>`<button data-a="showDate:${x.date}"><b>${ar(x.balance)}</b><i style="height:${Math.max(3,78*x.balance/max)}px"></i>${ar(x.date.slice(-2))}</button>`).join('')}</div>`+
 statsLine('أيام متتالية حتى اليوم',streak)+statsLine('أطول سلسلة',best))+
 card(`<h3>تفاصيل الإنجاز</h3>`+[['الصباح','am'],['المساء','pm'],['أذكار اختيارية','free'],['السبحة','tas'],['عدّات الفقاعة','continuous'],['جلسات منتهية','sessions'],['تنبيهات دورية','shown'],['تنبيهات مؤكدة','ack'],['التخطيات','skips'],['تأجيلات طارئة','emergency'],['فتح شاشة الاتصال','dials']].map(([t,k])=>statsLine(t,count(k))).join('')+
 (ranked(med).length?'<h3>القرّاء</h3>'+ranked(med).map(i=>statsLine(READERS[+i],dur(med[i]))).join(''):''))+
 (ranked(az).length?card('<h3>الرصيد بحسب الذكر</h3>'+ranked(az).map(k=>statsLine(k,az[k])).join('')):'')+
 (dateFilter==='day'&&d&&d.read.length?card('<h3>الصفحات المؤكدة</h3>'+d.read.map(([p,id,m])=>statsLine('ص '+ar(p)+' · '+(id?(plans.find(x=>x.id===id)||{name:'خطة سابقة'}).name:'قراءة حرة'),hm(m))).join('')):'')+
 (dateFilter!=='day'?card('<h3>سجل الأيام</h3>'+days.map(x=>line(link('showDate:'+x.date,ar(x.date)),`<small>${ar(x.pages)} ص · ${ar(x.balance)} ذكرًا · ${x.amText} / ${x.pmText}</small>`)).join('')):'')+
 '<small>وقت القراءة يقيس ظهور صفحة المصحف. يُحسب استخدام الشاشة عند تفعيل الخدمة. تُحتسب السلسلة من أي صفحة مؤكدة أو عدّة. يُسجّل اليوم دون سجل إذا لم يرصد التطبيق الورد.</small>')+nav()
}
function exportCsv(){
 const {byDay,allDays}=report()
 let rows=[['التاريخ','ورد الصباح','ورد المساء','رصيد الأذكار','تكرارات الصباح','تكرارات المساء','السبحة','اختياري','جلسات','الصفحات','الختمات','تخطيات','طوارئ','وقت الشاشة بالثواني','القراءة بالثواني','الاستماع بالثواني','التنبيهات','المؤكد منها','فتح شاشة الاتصال',...SAL_KEYS.map(k=>SAL_NAMES[k]),...SAL_PARTS.map(p=>p[1]),'الرواتب','حاضر','فائتة','قضاء','عدّات الفقاعة']]
 for(let k of allDays){let d=byDay[k],r=salRead(k),t=salTotals(r);rows.push([k,d.amText,d.pmText,d.balance,d.am,d.pm,d.tas,d.free,d.sessions,d.pages,d.laps,d.skips,d.emergency,...[d.ms,d.readMs,d.heard].map(v=>Math.round(v/1000)),d.shown,d.ack,d.dials,...SAL_KEYS.map(n=>salName(n,r[n])),...SAL_PARTS.map(([n])=>n in r?r[n]:''),t.sun,t.done,t.miss,t.paid,d.continuous])}
 act('csv',rows.map(x=>x.join(',')).join('\r\n'))
}

