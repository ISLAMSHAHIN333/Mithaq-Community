'use strict'
let editZ=null,period='',session=null,ongoing=null,detail=null,previous=0,pickText='',manual=false,historyHits=[],sessionDay=''
function ztext(z){
 if(!z.text.startsWith('@')||z.personal)return z.text
 if(z.text==='@2:255')return VERSE[SUR[2][2]+254][4]
 if(z.text==='@2:285-286')return [284,285].map(n=>VERSE[SUR[2][2]+n][4]+' ﴿'+ar(n+1)+'﴾').join(' ')
 let s=SUR[+z.text.slice(1)];return s?VERSE.slice(s[2],s[2]+s[3]).map(v=>v[4]+' ﴿'+ar(v[1])+'﴾').join(' '):z.text
}
function grade(z){return pill(esc(z.grade),z.grade.includes('ضعيف')?'bad':z.grade.match(/مختلف|تخصيص|شخصي|عام|توقيت|تفصيل|موقوف/)?'tag':'')}
function gradeDetail(z){return `<div class="stack">${line(grade(z),`<small>العدد المختار ${ar(z.n)}</small>`)}<p>${esc(z.ref)}</p>${z.original?`<small>عدد القائمة الأصلية ${ar(z.original)} · تعديل شخصي</small>`:''}</div>`}
function bubbleCard(){
 let s=get('continuous'),last=get('lastDhikr')
 if(!s)return last&&last.receipt===N.get('acked')?card(line('<b>آخر ذكر قرأته</b>',link('go:bubbleSettings','إعدادات الفقاعة'))+
  '<p>'+esc(last.title)+'</p>'+btn('bubbleLast','متابعة الذكر بالفقاعة','sub','beads')):''
 return card(line('<b>الذّكر المستمر</b>',link('go:bubbleSettings','إعدادات الفقاعة'))+
  line('<p>'+esc(s.title)+'</p>',pill(ar(s.count)+' عدّة'))+
  row(S.bubbleActive?btn('bubblePause','حفظ وإخفاء','sub'):btn('bubbleResume','استئناف الفقاعة'),btn('bubbleEnd','إنهاء الجلسة','sub')))
}
function bubbleSettings(){
 let o={size:30,opacity:96,vib:true,keys:true,...get('bubbleOptions',{})}
 return hdr('الذّكر المستمر','فقاعة العدّ')+wrap(
 card('<h3>كيف أبدأ؟</h3><p>اختر «قرأتُ وأتابع» عند التذكير ليبدأ العدّ من ١. أو افتح أي ذكر في المكتبة وابدأ من صفر. اضغط على الفقاعة لعرض النص والعدّ باللمس، واسحبها إلى × للإنهاء.</p>'+
 (!S.overlay?btn('perm:overlay','السماح بالظهور فوق التطبيقات'):'')+btn('go:list','فتح مكتبة الأذكار','sub','beads'))+
 card(line('<b>حجم الفقاعة ووضوحها</b>',`<b id="bubblePreview" style="border:1px solid #dfbf82;background:#003831;color:white;border-radius:50%;display:grid;place-items:center;width:${o.size}px;height:${o.size}px;opacity:${o.opacity/100};font-size:15px">٣٧</b>`)+
 field('bubbleSize','القطر بين ٢٦ و٤٢',o.size,26,42)+field('bubbleOpacity','الوضوح من ٤٠ إلى ١٠٠٪',o.opacity,40,100)+
 toggle('bubbleVib','اهتزاز خفيف عند العدّ',o.vib)+
 toggle('bubbleUseKeys','العدّ بزرّي الصوت',o.keys,'ضغطة قصيرة لأيّ منهما تضيف عدّة، والمطوّلة تغيّر صوت الوسائط.')+
 btn('bubbleSave','حفظ إعدادات الفقاعة'))+
 card('<h3>العدّ فوق التطبيقات الأخرى</h3><p>يعمل اللمس دون خدمة إمكانية الوصول. تفعيل خدمة «ميثاق · أزرار الذكر» اختياري لاستخدام زرّي الصوت خارج التطبيق.</p>'+
 btn('bubblePermission',S.bubbleKeys?'إدارة خدمة الأزرار المفعّلة':'إعداد أزرار الصوت','sub')))
}
document.addEventListener('input',e=>{
 if(!['bubbleSize','bubbleOpacity'].includes(e.target.id))return
 let p=$('#bubblePreview');if(!p)return
 p.style.width=p.style.height=num('bubbleSize',26,42)+'px';p.style.opacity=num('bubbleOpacity',40,100)/100
})
function startBubble(item){
 if(!S.overlay)return dialog('الظهور فوق التطبيقات','تحتاج الفقاعة إلى هذا الإذن. بعد تفعيله ارجع واضغط مجددًا لبدء العدّ.',()=>act('perm','overlay'))
 if(item&&get('continuous'))return notify('استأنف الجلسة السابقة أو أنهِها أولًا')
 if(item&&item.demo)return
 if(item&&item.receipt&&N.get('acked')===item.receipt&&!get('lastDhikr'))return notify('سُجّلت هذه القراءة. ابدأ من المكتبة.')
 act('bubbleStart',JSON.stringify(item?{title:item.title,text:ztext(item),receipt:item.receipt||''}:{}))
 if(screen==='detail')go('list',false)
 if(!S.bubbleKeys&&get('bubbleOptions',{}).keys!==false)notify('للعدّ خارج ميثاق بزرّي الصوت، فعّل الخدمة من إعدادات الفقاعة.')
}
function listView(){
 let f=pendingDay(),az=(f&&f.az)||A,arr=az[activeTab],enabled=arr.filter(x=>x.on)
 return hdr('الأذكار','المكتبة والعدّاد',ico('add','plus','إضافة ذكر'),false)+wrap(
 bubbleCard()+tile('go:bubbleSettings','gear','الذّكر المستمر','إعدادات الفقاعة وأزرار الصوت')+
 tile('beads','beads','السبحة الإلكترونية','رصيدك اليوم '+ar(total())+' ذكرًا · العدّ المفتوح والأهداف')+
 tabs('group',[['am','الصباح'],['pm','المساء'],['d','الدورية'],['own','الشخصية']],activeTab)+
 (f&&f.az?'<div class="hint">تعرض القائمة تعديلات الغد. ورد اليوم محفوظ حتى منتصف الليل.</div>':'')+
 line(`<h2>${labels[activeTab]} (${ar(enabled.length)})</h2>`,link('add','＋ إضافة'))+
 (['am','pm'].includes(activeTab)?row(btn('session:'+activeTab,'فتح العدّاد','','beads'),btn('preview:'+activeTab,'قراءة اختيارية','sub')):'')+
 `<small>الأحمر للرواية الضعيفة أو للتخصيص الضعيف، والذهبي لما فيه تفصيل. الأعداد أهدافك الشخصية. اضغط على الذكر لعرض مصدره.</small>`+
 arr.map((z,i)=>card(line(`<b>${esc(z.title)}</b>`,grade(z))+
 `<button data-a="show:${i}" style="text-align:right;display:block;font-weight:400">${esc(ztext(z).slice(0,94))}${ztext(z).length>94?'…':''}</button>`+
 line(pill(ar(z.n)+' مرّة'),row(link('edit:'+i,'تعديل'),btn('enable:'+i,z.on?'مفعّل':'معطّل','minor '+(z.on?'sub':'danger')))))).join('')+
 (activeTab!=='own'?btn('defaults','استعادة القائمة الأصلية','sub'):'<p>أضف نصوصك الخاصة من زر الإضافة، ثم اخترها في السبحة.</p>'))+nav()
}
function zEdit(){
 let z=editZ
 return hdr(z.id?'تعديل الذكر':'إضافة ذكر',labels[activeTab])+wrap(card(field('zt','اسم الذكر',z.title,'','','text')+
 `<label class="field">النص<textarea id="zx" maxlength="4000">${esc(ztext(z))}</textarea></label>`+
 field('zn','عدد التكرارات',z.n,1,1000000)+toggle('zon','مفعّل في القائمة',z.on)+gradeDetail(z)+
 `<p>تعديل النص يحوّله إلى صيغة شخصية. يبقى النص الأصلي متاحًا للاستعادة.</p>`+
 btn('saveZ','حفظ','','check')+
 (DEFAULT_AZ[activeTab].some(o=>o.id===z.id)?btn('resetZ','استعادة الأصل','sub'):z.id?btn('delZ','حذف الذكر','danger'):'')))
}
function draftAz(){const f=pendingDay();return copy((f&&f.az)||A)}
function changeAz(az,k,weakens){
 const f=pendingDay()
 if((k==='am'||k==='pm')&&((weakens||slot(k).started)&&S.enabled||f&&f.az)){delayed('az',az)}
 else{
  A[k]=az[k];put('az',A);raw('deck','')
  if(f&&f.az){f.az[k]=az[k];put('future',f)}
  notify('حُفظت القائمة')
 }
 if((k==='am'||k==='pm')&&!az[k].some(x=>x.on))notify('كل أذكار هذه القائمة معطّلة')
}
function detailView(){
 let z=detail
 return hdr(esc(z.title),'نص الذكر ومصدره')+wrap(card(`<div class="dhikr">${esc(ztext(z))}</div>${gradeDetail(z)}`+
 (z.receipt&&!z.demo?btn('ack','أتممت الذكر','','check'):'')+
 (!z.demo&&!get('continuous')?btn('bubbleStart',z.receipt?'قرأتُ وأتابع':'بدء الذكر المستمر','sub','beads'):'')+
 btn('useBeads','عدّ هذا الذكر','sub','beads')))
}
function enterSession(k,practice=false){
 period=k;manual=practice||!inWindow(k)
 let data=manual?{counts:{},done:false,started:false}:slot(k)
 if(!manual&&data.done){manual=true;data={counts:{},done:false,started:false}}
 sessionDay=today;session=data;session.items=session.items||copy(A[k].filter(x=>x.on))
 if(!session.items.length){
  if(!manual){session.done=true;session.empty=true;put(k+':'+today,session);endTask(k)}
  return notify('اختر أذكارًا لهذه الفترة من المكتبة')
 }
 if(!manual)put(period+':'+today,session)
 previous=0;historyHits=session.history||[];go('period',!locked)
}
function periodCurrent(){return session.items.find(z=>(session.counts[z.id]||0)<z.n)}
function periodView(){
 let z=periodCurrent()
 if(!z)return hdr(labels[period])+wrap(card('<h2>اكتمل الورد</h2>'+btn('go:home','اليوم')))
 let count=session.counts[z.id]||0,idx=session.items.indexOf(z),rem=z.n-count
 return hdr(labels[period],manual?'عدّ اختياري خارج الورد الملزم':hm(C[period+'B'])+' – '+hm(C[period+'E']),pill(ar(idx+1)+' من '+ar(session.items.length)),!locked)+
 `<div class="wrap" style="padding-bottom:25px">${progress(sum(session.counts),session.items.reduce((s,z)=>s+z.n,0))}${line(`<b>${esc(z.title)}</b>`,grade(z))}
 <button data-a="tick" class="countarea"><span class="dhikr">${esc(ztext(z))}</span><span class="big" id="remaining">${ar(rem)}</span><small>المتبقي من ${ar(z.n)} · المس البطاقة مع كل تكرار</small></button>
 <div class="line"><small class="grow">${esc(z.ref)}</small>${btn('undo','تراجع','sub minor')}</div>
 ${manual?'<div class="hint">تُضاف الضغطات لرصيد اليوم دون إسقاط ورد الفترة.</div>':''}${locked?emergency():''}</div>`
}
function accepted(){
 if(Date.now()-previous<C.gap)return false
 previous=Date.now();if(C.vib)act('buzz',22);return true
}
/* The clock may pass midnight before the next cycle() notices. */
function staleSession(){if(session&&sessionDay===day())return false;cycle();return true}
function tapPeriod(){
 if(staleSession())return
 if(!manual&&!inWindow(period)){endTask(period);return}
 let z=periodCurrent();if(!z||!accepted())return
 session.started=true;session.counts[z.id]=(session.counts[z.id]||0)+1;credit(z.title,1,manual?'free':period)
 historyHits.push(z.id);session.history=historyHits=historyHits.slice(-40)
 let full=session.counts[z.id]===z.n;session.done=!periodCurrent()
 if(!manual)put(period+':'+today,session)
 if(session.done){
   if(!manual)bump(period+'Done')
   if(C.vib)act('buzz',110);endTask(period);notify('اكتمل الورد وحُفظت جميع العدّات')
 }else{if(full)previous=Date.now()+700;let y=scrollY;render();scrollTo(0,full?0:y)}
}
function undoPeriod(){
 if(staleSession())return
 let id=historyHits.pop();if(!id)return notify('لا توجد عدّة للتراجع عنها')
 let z=session.items.find(x=>x.id===id)
 if(!z||!session.counts[z.id])return
 session.counts[z.id]--;credit(z.title,-1,manual?'free':period)
 session.started=sum(session.counts)>0;session.history=historyHits
 if(!manual)put(period+':'+today,session);render();scrollTo(0,0)
}
function beadChoices(){return ['own','d','am','pm'].reduce((a,k)=>a.concat(A[k].filter(z=>z.on).map(z=>({...z,section:k}))),[])}
function beadView(){
 if(ongoing){
  let x=ongoing
  return hdr('السبحة الإلكترونية','الحفظ تلقائي')+wrap(card(`<div class="dhikr">${esc(x.text)}</div>
  <button class="counter" data-a="hit"><b id="beadNumber">${ar(x.count)}</b><small>${x.goal?'من '+ar(x.goal):'عدّ مفتوح'}</small>اضغط هنا</button>`+
  (x.goal?progress(x.count,x.goal):'')+row(btn('unhit','تراجع','sub'),btn('saveBeads','حفظ لوقت لاحق','sub'))+
  btn('finishBeads','إنهاء الجلسة','','check')+`<small id="creditTotal">رصيد اليوم ${ar(total())}</small>`))
 }
 let old=get('tas'),available=beadChoices(),picked=available.find(z=>z.id===pickText)
 return hdr('السبحة الإلكترونية','كل عدّة تُضاف إلى رصيد اليوم')+wrap(
 bubbleCard()+(old?card(`<b>${esc(old.title)}</b><small>جلسة محفوظة · ${ar(old.count)} عدّة</small>`+row(btn('resumeBeads','متابعة'),btn('closeOld','إنهاء الجلسة','sub'))):'')+
 card(select('choose','اختر الذكر',[['','كتابة ذكر جديد'],...available.map(z=>[z.id,z.title+' · '+labels[z.section]])],pickText)+
 `<div id="customBox" ${picked?'hidden':''}><label class="field">الذكر<textarea id="custom" placeholder="اكتب الذكر قبل البدء" maxlength="1000"></textarea></label></div>`+
 field('goal','الهدف · اكتب ٠ للعدّ المفتوح',picked?picked.n:0,0,1000000)+
 btn('startBeads','بدء العدّ','','beads')+`<small>يُحفظ الذكر الجديد في أذكاري الشخصية. عند بلوغ الهدف تنتهي الجلسة تلقائيًا.</small>`))
}
function beadHit(n){
 if(!ongoing)return
 let x=ongoing
 if(n===1&&!accepted())return
 let d=day()
 if(n<0){if(!x.count||x.lastDay!==d||x.currentDay<=0)return notify('لا توجد عدّة للتراجع عنها اليوم')}
 if(x.lastDay!==d){x.lastDay=d;x.currentDay=0}
 x.count+=n;x.currentDay+=n;credit(x.title,n,'tas');put('tas',x)
 if(x.goal&&x.count>=x.goal){if(C.vib)act('buzz',120);finishBeads();return}
 render()
}
function finishBeads(){
 if(!ongoing)return
 let x=ongoing;if(x.count)bump('sessions')
 ongoing=null;put('tas',null);pickText='';render();scrollTo(0,0);notify('انتهت الجلسة · '+ar(x.count)+' عدّة')
}
function countAction(k,v){
 let g=activeTab
 switch(k){
 case 'bubbleStart':startBubble(detail);break
 case 'bubbleLast':{let z=get('lastDhikr');if(z&&z.receipt===N.get('acked'))startBubble(z);break}
 case 'bubbleResume':startBubble(null);break
 case 'bubblePause':act('bubblePause');break
 case 'bubbleEnd':dialog('إنهاء الجلسة','تبقى العدّات في رصيدك، وتبدأ الجلسة التالية من جديد.',()=>act('bubbleEnd'));break
 case 'bubbleSave':put('bubbleOptions',{size:num('bubbleSize',26,42),opacity:num('bubbleOpacity',40,100),keys:checked('bubbleUseKeys'),vib:checked('bubbleVib')});act('bubbleUpdate');render();notify('حُفظت إعدادات الفقاعة');break
 case 'bubblePermission':dialog('أزرار الذكر · إذن اختياري','يسمح أندرويد للخدمة باستقبال أحداث المفاتيح أثناء ظهور الفقاعة. يعالج ميثاق زرّي الصوت فقط، ولا يقرأ محتوى الشاشة ولا يحفظ المفاتيح أو يرسلها. يمكنك تعطيل الخدمة في أي وقت. للمتابعة افتح «ميثاق · أزرار الذكر» في إعدادات إمكانية الوصول.',()=>act('perm','bubbleKeys'));break
 case 'group':activeTab=v;render();break
 case 'session':case 'preview':enterSession(v,k==='preview');break
 case 'tick':tapPeriod();break
 case 'undo':undoPeriod();break
 case 'edit':case 'add':editZ=k==='add'?{id:'',title:'',text:'',on:true,n:1,personal:true,grade:'شخصي',ref:'أضفته بنفسك'}:draftAz()[g][+v];go('edit');break
 case 'saveZ':case 'resetZ':case 'delZ':{
  let az=draftAz(),z=copy(editZ),i=az[g].findIndex(x=>x.id===z.id),weak=false
  if(k==='delZ'){az[g].splice(i,1);weak=true}
  else{
   if(k==='resetZ'){z=copy(DEFAULT_AZ[g].find(x=>x.id===z.id));weak=z.n<editZ.n}
   else{
    if(!val('zt')||!val('zx'))return notify('اكتب الاسم ونص الذكر')
    if(!z.id)z.id=uid()
    if(val('zx')!==ztext(z)){
     z.text=val('zx');z.ref='صياغة شخصية غير منسوبة إلى الحديث';z.grade='شخصي';z.personal=true;weak=true
    }
    z.title=val('zt').slice(0,80);z.n=num('zn',1,1000000);z.on=checked('zon')
    if(z.n!==editZ.n&&editZ.id)z.original=z.original||editZ.n
    weak=i>=0&&(weak||z.n<editZ.n||!z.on)
   }
   if(i<0)az[g].push(z);else az[g][i]=z
  }
  changeAz(az,g,weak);back();break}
 case 'enable':{let az=draftAz(),z=az[g][+v];z.on=!z.on;changeAz(az,g,!z.on);let py=scrollY;render();scrollTo(0,py);break}
 case 'defaults':dialog('استعادة '+labels[g],'سيُستبدل محتوى هذا القسم بالقائمة الأصلية.',()=>{let az=draftAz();az[g]=copy(DEFAULT_AZ[g]);changeAz(az,g,true);render()});break
 case 'show':detail=draftAz()[g][+v];go('detail');break
 case 'ack':if(detail.receipt!==N.get('acked'))act('ack',JSON.stringify(detail));back();notify('سُجّل الذكر مرة واحدة');break
 case 'useBeads':pickText=detail.id;ongoing=null;go('beads');if(!val('choose')){$('#customBox').hidden=false;$('#custom').value=ztext(detail)}break
 case 'beads':pickText='';ongoing=null;go('beads');break
 case 'resumeBeads':ongoing=get('tas');previous=0;render();scrollTo(0,0);break
 case 'closeOld':ongoing=get('tas');finishBeads();break
 case 'startBeads':{
  let z=beadChoices().find(x=>x.id===val('choose')),goal=num('goal',0,1000000)
  if(get('tas'))return notify('تابع الجلسة المحفوظة أو أنهها أولًا')
  if(!z){
    if(!val('custom'))return notify('اختر ذكرًا أو اكتب النص')
    z={id:uid(),title:val('custom').slice(0,55),text:val('custom'),grade:'شخصي',ref:'أضفته بنفسك',n:goal||1,on:true,personal:true}
    let az=draftAz();az.own.push(z);changeAz(az,'own',false)
  }
  ongoing={title:z.title,text:ztext(z),count:0,goal,currentDay:0,lastDay:day()};previous=0;put('tas',ongoing);render();scrollTo(0,0);break}
 case 'hit':beadHit(1);break
 case 'unhit':beadHit(-1);break
 case 'saveBeads':ongoing=null;render();notify('حُفظ موضع العدّ');break
 case 'finishBeads':finishBeads();break
 default:bookAction(k,v)
 }
}

