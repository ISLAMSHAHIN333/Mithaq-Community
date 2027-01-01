'use strict'
let book={},editP=null,layout=get('layout','print'),fontPx=get('font',27),zoom=1,reader=get('reader',0),speed=get('speed',1),repeatV=get('repeatV',1),loopPage=get('loop',false),bookOptions=false,highlighted='';
const verseId=n=>fn(VERSE[n][0])+fn(VERSE[n][1]),
readerChoices=()=>READERS.map((n,i)=>[i,n]),suraChoices=()=>SUR.slice(1).map(([name,p],i)=>[i+1,ar(i+1)+' · '+name+'  —  ص '+ar(p)]),
pageName=p=>SUR[VERSE[PAGES[p][0]][0]][0],
bookNote=p=>'سورة '+pageName(p)+'  •  الجزء '+ar(VERSE[PAGES[p][0]][3]),
audioIds=(a,b)=>Array.from({length:b-a+1},(_,i)=>verseId(i+a)),
inTask=()=>locked==='q'&&book.task,qTime=()=>Math.max(0,Math.ceil((book.until-Date.now())/1000))
function plansView(){
 let p=get('mark',1)
 return hdr('المصحف والختمات','حفص عن عاصم · مصحف المدينة',ico('plan:new','plus','خطة جديدة'),false)+wrap(
 card(line('<h2>المصحف المستقل</h2>',pill('دون إنترنت'))+`<p>${bookNote(p)}</p>`+row(btn('free','فتح ص '+ar(p),'','book'),btn('index','الفهرس','sub','list')))+
 section('خطط القراءة',link('plan:new','＋ خطة جديدة'))+
 plans.map(x=>card(line(`<h2>${esc(x.name)}</h2>`,ico('plan:'+x.id,'edit','تعديل الخطة'))+
 line(pill(traits[x.type]),`<small>${x.enabled?'ضمن التذكيرات':'يدوي فقط'}</small>`)+
 `<b>${x.type==='sura'?SUR[x.sura][0]:bookNote(x.cursor)}</b>`+progress(x.visited.length,x.to-x.from+1)+
 `<small>${ar(x.visited.length)} من ${ar(x.to-x.from+1)} صفحة · ${x.type==='full'?'الختمات':'الدورات'} ${ar(x.laps)} · إجمالي الصفحات ${ar(x.done)}</small>`+
 (x.type==='full'?`<small>لختمة في ${ar(C.goal)} يومًا، اقرأ نحو ${ar(Math.ceil(604/C.goal))} صفحة يوميًا.</small>`:'')+
 btn('read:'+x.id,'متابعة من الصفحة '+ar(x.cursor),'sub','book'))).join('')+
 '<p class="note">تتناوب الخطط المفعّلة في التذكيرات. التخطي يعيد الصفحة نفسها. لا تكتمل الختمة إلا بتأكيد الصفحات الـ٦٠٤ كلها.</p>'+
 tile('go:media','audio','التلاوة والتنزيل','استماع مباشر أو حفظ تلاوة قارئ على الجهاز'))+nav()
}
function planEditor(){
 let p=editP
 return hdr(plans.some(y=>y.id===p.id)?'تعديل الخطة':'خطة جديدة')+wrap(card(
 field('pt','اسم الخطة',p.name,'','','text')+select('pType','نمط القراءة',Object.entries(traits),p.type)+
 `<div id="range" class="row">${field('pf','من صفحة',p.from,1,604)}${field('pu','حتى صفحة',p.to,1,604)}</div><div id="pS">${select('sura','السورة',suraChoices(),p.sura||1)}</div><div id="startPage">${field('pc','صفحة البداية أو الاستئناف',p.cursor,1,604)}</div><div id="pR">${field('pr','عدد مرات تكرار الصفحة',p.repeat,1,1000)}</div>`+
 toggle('pe','ضمن التذكيرات',p.enabled,'عند إيقافه تبقى الخطة متاحة للقراءة اليدوية.')+
 `<small>تغيير النمط أو النطاق ينشئ دورة جديدة. يبقى سجل الإنجازات الماضية محفوظًا.</small>`+
 btn('savePlan','حفظ الخطة','','check')+
 (plans.length>1&&plans.some(y=>y.id===p.id)?btn('removePlan','حذف هذه الخطة','danger'):'')))
}
function planFields(){
 let t=val('pType');$('#range').hidden=!['range','repeat','random'].includes(t);$('#pS').hidden=t!=='sura';$('#pR').hidden=t!=='repeat';$('#startPage').hidden=t==='sura'
}
function savePlan(){
 let p=copy(editP),k=val('pType'),f=1,t=604,c=num('pc',1,604),su=+val('sura')
 if(!val('pt'))return notify('اكتب اسم الخطة')
 if(k==='fixed')f=t=c
 if(k==='sura'){f=SUR[su][1];t=VERSE[SUR[su][2]+SUR[su][3]-1][2];c=p.type===k&&p.sura===su?p.cursor:f}
 if(['repeat','range','random'].includes(k)){f=num('pf',1,604);t=num('pu',1,604);if(f>t)return notify('صفحة البداية أكبر من نهاية النطاق');c=clamp(c,f,t)}
 if(!checked('pe')&&!plans.some(x=>x.id!==p.id&&x.enabled))return notify('أبقِ خطة واحدة على الأقل للتذكير')
 if(k!==p.type||f!==p.from||t!==p.to||k==='sura'&&su!==p.sura){p.visited=[];p.step=0;p.laps=0;p.start=day()}
 if(c!==p.cursor)p.step=0
 Object.assign(p,{name:val('pt').slice(0,48),type:k,from:f,to:t,cursor:c,sura:su,repeat:num('pr',1,1000),enabled:checked('pe')})
 let i=plans.findIndex(q=>q.id===p.id);if(i<0)plans.push(p);else plans[i]=p
 savePlans();put('chosen',p.id);go('plans',false)
}
function advance(p,page){
 p.done++;
 if(p.type==='repeat'&&++p.step<p.repeat)return
 p.step=0;if(!p.visited.includes(page))p.visited.push(page)
 let candidates=[]
 for(let i=p.from;i<=p.to;i++)if(!p.visited.includes(i))candidates.push(i)
 if(!candidates.length){
  p.laps++;p.visited=[];p.start=day();p.cursor=p.from
  if(p.type==='full'){bump('laps');notify('أتممت ختمة كاملة، بارك الله لك. بدأت ختمة جديدة.')}
  else if(p.type!=='fixed'){bump('cycles');notify('اكتملت دورة الخطة')}
 }else if(p.type==='random')p.cursor=candidates[Math.floor(Math.random()*candidates.length)]
 else p.cursor=candidates.find(n=>n>page)||candidates[0]
}
const audioKey=()=>[book.page,book.task?'task':'free',book.pid].join(':')
function enterBook(id,page,task=false){
 const p=id?getPlan(id):null
 if(p)put('chosen',p.id)
 let again=false
 bookOptions=false;zoom=1;highlighted=''
 book={pid:id||'',page:page||(p?p.cursor:get('mark',1)),task,left:task?C.pages:1,until:task?Date.now()+C.seconds*1000:0}
 if(task){const cached=get('q',null);if(cached&&plans.some(y=>y.id===cached.pid&&y.enabled&&y.cursor===cached.page)){book=cached;again=true}put('q',book)}
 /* After a call the same reading opens again: its recitation, playing, loading or paused, is left exactly as it is. */
 const a=JSON.parse(N.state()).audio,on=a.status!=='idle',same=on&&a.tag===audioKey()
 go('read',!task,same)
 if(same)return
 if(on)cmd('stop')
 if(C.auto&&!(again&&a.ended===audioKey()))playPage()
}
function limits(){
 let [a,b]=PAGES[book.page],p=book.pid?getPlan(book.pid):null
 if(p&&p.type==='sura'){let s=SUR[p.sura];a=Math.max(a,s[2]);b=Math.min(b,s[2]+s[3]-1)}
 return [a,b]
}
function playPage(n){
 let [a,b]=limits();if(n&&(n<a||n>b))return
 cmd('play',{reader,ids:audioIds(a,b),index:n?n-a:0,speed,repeat:repeatV,loop:loopPage,tag:audioKey()})
}
function marker(n,body){return `<span data-a="verse:${n}" class="ayah" data-v="${verseId(n)}">${body}</span>`}
function sheet(){
 let p=book.page,[a,b]=limits(),text=''
 const title=s=>`<div class="qh">سورة ${SUR[s][0]}</div>`
 if(layout==='print'){
  let ss=$('#pageFont');if(!ss){ss=document.createElement('style');ss.id='pageFont';document.head.append(ss)}
  ss.textContent=`@font-face{font-family:M${p};src:url(qpc/p${fn(p)}.woff2) format("woff2")}`
  for(let l of PAGES[p][2]){
   if(typeof l==='number'){if(l===0){if(text.endsWith('</div>'))text+=`<div class="basm">${VERSE[1][4]}</div>`}
    else if(SUR[l][2]>=a&&SUR[l][2]<=b)text+=title(l);continue}
   let words=l.filter(x=>x[0]>=a&&x[0]<=b)
   if(!words.length)continue
   let seq=[]
   for(let [n,g] of words)if(seq.length&&seq[seq.length-1][0]===n)seq[seq.length-1][1]+=' '+g;else seq.push([n,g])
   text+=`<div class="ql" style="font-family:M${p}" aria-label="${esc(seq.map(x=>VERSE[x[0]][4]).join(' '))}"><span class="glyphs">${seq.map(([n,g])=>marker(n,esc(g))).join(' ')}</span></div>`
  }
  text=`<div id="lines" style="visibility:hidden">${text}</div>`
 }else{
  for(let n=a;n<=b;n++){
   let [s,v,,,txt]=VERSE[n]
   if(v===1)text+=title(s)
   if(v===1&&s!==1&&s!==9){
    let i=txt.split(' ').slice(0,4).join(' ').length
    if(i<txt.length){text+=`<div class="basm">${esc(txt.slice(0,i))}</div>`;txt=txt.slice(i+1)}
   }
   text+=marker(n,esc(txt)+' <i>﴿'+ar(v)+'﴾</i>')+' '
  }
  text=`<div class="flow" style="font-size:${fontPx}px">${text}</div>`
 }
 return `<div style="overflow:auto;padding:2px"><div class="sheet" style="width:${layout==='print'?zoom*100:100}%">${text}</div></div>`
}
async function fit(){
 const el=$('#lines');if(!el)return
 const page=book.page
 try{
  let f=await document.fonts.load('30px M'+page)
  if(!f.length)throw Error('font')
  if(!el.isConnected)return
  let width=el.clientWidth-4,ls=Array.from(el.querySelectorAll('.ql')),ctx=document.createElement('canvas').getContext('2d')
  ctx.font='100px M'+page;let mx=Math.max(...ls.map(x=>ctx.measureText(x.textContent).width)),base=Math.min(width/11,100*width/mx)
  ls.forEach(x=>{x.style.fontSize=base+'px';x.firstChild.style.transform='none'})
  let measured=ls.map(x=>x.firstChild.getBoundingClientRect().width)
  ls.forEach((x,i)=>{x.firstChild.style.transform='scaleX('+Math.min(1.09,width/Math.max(1,measured[i]))+')'})
  el.style.visibility='visible';audioView()
 }catch(e){if(el.isConnected){layout='flow';render();notify('تعذّر تحميل خط الصفحة، فُتح عرض النص')}}
}
function audioSettings(){
 return select('reader','القارئ',readerChoices(),reader)+row(select('speed','السرعة',[.5,.75,1,1.25,1.5,1.75,2].map(n=>[n,'× '+n]),speed),field('repeatV','تكرار الآية',repeatV,1,100))+toggle('loop','تكرار الصفحة صوتيًا',loopPage)+toggle('autoplay','تشغيل القارئ عند فتح الصفحة',C.auto,'يستخدم الإنترنت للتلاوة التي لم تُنزّل.')+btn('saveAudio','اعتماد الخيارات')
}
function bookView(){
 let p=book.page,t=inTask(),plan=book.pid?getPlan(book.pid):null
 const opts=bookOptions?card(audioSettings()+'<small>المقطع المحفوظ يُشغّل من جهازك. اضغط آية للبدء منها.</small>'):''
 return `<header class="mbar">${t?ico('play','audio','تشغيل التلاوة أو إيقافها مؤقتًا'):ico('back','back','عودة')}<div class="grow"><b>${pageName(p)} · ص ${ar(p)}</b><small>${plan?esc(plan.name):'مصحف المدينة'} · ج ${ar(VERSE[PAGES[p][0]][3])}</small></div>
 ${ico('format','list','بدّل بين عرض الصفحة والنص')}${ico('zoom',(layout==='print'?zoom>=1.8:fontPx>=44)?'minus':'plus','تغيير حجم الخط')}${ico('audioSettings','gear','خيارات التلاوة')}</header>`+
 `<div class="${t?'bookend':''}"><div class="mushaf stack">${opts}${sheet()}${card(
 line(`<small>${READERS[reader]}</small>`,pill(layout==='print'?'صفحة المصحف':'نص قابل للتكبير'))+
 `<div class="row">${ico('prevV','back','الآية السابقة')}<div id="play"></div>${ico('nextV','next','الآية التالية')}${ico('stop','stop','إيقاف')}</div><div id="seekBox" hidden><input type="range" dir="ltr" min="0" id="seek" aria-label="موضع الاستماع"></div><small id="audioState"></small>`,'player')}`+
 (t?`<div class="foot stack">${line(`<b class="ltr" id="timer" aria-label="مدة الانتظار"></b>`,`<small>المتبقي ${ar(book.left)} · تخطّياتك ${ar(3-(stat().skips||0))} من ٣</small>`)}<div id="decide"></div>${trial?btn('trialEnd','إنهاء الاختبار','sub minor wide'):emergency()}</div>`:
 row(btn('move:-1','السابقة','sub'),btn('index','الفهرس','sub'),btn('move:1','التالية','sub'))+
 (plan?`<small>المطلوب من الخطة ص ${ar(plan.cursor)}. التنقّل وحده لا يسجّل إنجازًا.</small>`:select('joinPlan','احتساب الصفحة ضمن',[[0,'القراءة الحرّة'],...plans.filter(x=>x.cursor===p).map(x=>[x.id,x.name])],0))+
 btn('finishPage','أتممت قراءة الصفحة','','check'))+'</div></div>'
}
/* The end of the page scrolls clear of the fixed bar, whatever its height is. */
function fitFoot(){let f=$('.foot'),b=$('.bookend');if(f&&b&&f.offsetHeight){let v=f.offsetHeight+16+'px';if(b.style.paddingBottom!==v)b.style.paddingBottom=v}}
function bookTimer(){
 if(!inTask()||!$('#timer'))return
 fitFoot()
 let left=qTime(),box=$('#decide');$('#timer').textContent=tm(left)
 if(left){box.innerHTML=progress(C.seconds-left,C.seconds);delete box.dataset.done;return}
 if(box.dataset.done)return
 box.dataset.done='1'
 box.innerHTML=row(btn('finishPage',book.left>1?'أتممت · التالية':'أتممت القراءة','','check'),(stat().skips||0)<3?btn('skip','تخطَّ هذه المرة','sub'):'')
}
function audioView(){
 if(!$('#play'))return
 let a=S.audio,on=a.status!=='idle',playing=a.status==='playing',loading=a.status==='loading'
 let id=playing?'إيقاف مؤقت':loading?'جارٍ الاتصال…':a.status==='paused'?'متابعة':'استماع'
 if($('#play').dataset.label!==id){$('#play').dataset.label=id;$('#play').innerHTML=btn('play',id,'wide minor',playing?'pause':'play')}
 $('#seekBox').hidden=!on||!a.len
 if(a.len&&document.activeElement!==$('#seek')){$('#seek').max=a.len;$('#seek').value=a.pos||0}
 let m=$('#audioState');m.hidden=!(a.error||on);m.textContent=a.error||(a.id?'الآية '+ar(+a.id.slice(-3))+'  ·  '+tm((a.pos||0)/1000)+' / '+tm((a.len||0)/1000):'')
 let idNow=on?a.id:''
 if(idNow!==highlighted){
  highlighted=idNow
  document.querySelectorAll('.ayah').forEach(x=>x.classList.toggle('reading',x.dataset.v===idNow))
  let v=$('.reading');if(v){let pos=v.getBoundingClientRect();if(pos.bottom>innerHeight-160||pos.top<56)v.scrollIntoView({block:'center',behavior:'smooth'})}
 }
}
function goPage(n){saveReading();cmd('stop');book.page=clamp(n,1,604);zoom=1;highlighted='';put('mark',book.page);render();scrollTo(0,0);if(C.auto)playPage()}
function finishPage(){
 if(inTask()&&qTime()||!book.page||screen!=='read')return
 let planId=book.pid||($('#joinPlan')&&val('joinPlan')!=='0'?val('joinPlan'):'')
 let p=planId?getPlan(planId):null
 if(p&&p.cursor!==book.page)return notify('صفحة الخطة المطلوبة '+ar(p.cursor))
 bump('pages');let log=stat();log.read=log.read||[];log.read.push([book.page,planId||'',minute()]);put('log:'+day(),log)
 if(p){advance(p,book.page);savePlans();put('chosen',p.id)}
 const next=p?p.cursor:book.page%604+1;put('mark',next)
 if(inTask()){
  if(book.left<=1){put('round',p.id);endTask('q');return}
  book.left--;book.page=next;book.until=Date.now()+C.seconds*1000;put('q',book)
 }
 goPage(next)
}
function saveReading(){
 if(readingSince){let n=Date.now()-readingSince;if(n>0&&n<65000)bump('readMs',n);readingSince=0}
}
function indexView(){
 return hdr('فهرس المصحف')+wrap(card(row(field('page','رقم الصفحة',book.page||get('mark',1),1,604),`<div style="padding-top:25px">${btn('jump','اذهب','wide')}</div>`)+
 select('juz','بداية الجزء',JUZ.slice(1).map((p,i)=>[p,'الجزء '+ar(i+1)+' · ص '+ar(p)]),0)+btn('jumpJuz','فتح الجزء','sub'))+
 `<input placeholder="ابحث باسم السورة" id="findSurah"><div id="surahs" class="stack">${SUR.slice(1).map(([name,p,_,n],i)=>`<button class="tile" data-name="${name}" data-a="jump:${p}"><span class="mark">${ar(i+1)}</span><b class="grow">${name}</b><small>${ar(n)} آية  ·  ص ${ar(p)}</small></button>`).join('')}</div>`)
}
function downloads(){
 return hdr('التلاوة والتنزيل','الصوت من EveryAyah')+wrap(card(audioSettings())+
 card(`<h2>الحفظ على الجهاز</h2><p>حدّد القارئ أعلاه ثم اختر السورة. للاستكمال أعد اختيار التنزيل نفسه، وسيتجاوز الملفات المكتملة.</p>`+select('part','ما تريد حفظه',[[0,'المصحف كاملًا'],...suraChoices()],1)+
 row(btn('download','تنزيل','','down'),btn('delete','حذف المحدد','danger'))+`<div id="transfer"></div>
 <small>التنزيل الكامل قد يحتاج أكثر من غيغابايت. استخدم شبكة مناسبة وأبقِ التطبيق مفتوحًا خلال التنزيل الكبير.</small>`)+
 card(`<h2>التسجيلات المحفوظة</h2><div id="inventory" class="stack"></div>`))
}
function mediaStatus(){
 if(!$('#transfer'))return
 let a=S.audio,s=a.sizes||{}
 $('#transfer').innerHTML=a.working?progress(a.done,a.total)+`<p>${ar(a.done)} من ${ar(a.total)}</p>`+btn('cancel','إيقاف','sub minor'):`<small>${esc(a.notice)} ${a.failed?'· تعذّر '+ar(a.failed):''}</small>`
 $('#inventory').innerHTML=Object.keys(s).map(k=>line(esc(READERS[k]),`<small>${ar(s[k][0])} آية · ${ar((s[k][1]/1048576).toFixed(1))} م.ب</small>`)).join('')||'<small>لا توجد تلاوات محفوظة بعد.</small>'
}
function bookAction(k,v){
 switch(k){
 case 'plan':editP=v==='new'?{...newPlan(),name:''}:copy(getPlan(v));go('plan');break
 case 'savePlan':savePlan();break
 case 'removePlan':if(!plans.some(x=>x.id!==editP.id&&x.enabled))return notify('فعّل خطة أخرى أولًا');dialog('حذف الخطة','سيبقى سجل قراءاتك محفوظًا.',()=>{plans=plans.filter(x=>x.id!==editP.id);savePlans();go('plans',false)});break
 case 'read':enterBook(v);break
 case 'free':enterBook('');break
 case 'index':go('index');break
 case 'jumpJuz':case 'jump':{
   let n=k==='jumpJuz'?+val('juz'):v?+v:num('page',1,604)
   if(historyStack[historyStack.length-1]==='read'){historyStack.pop();screen='read';if(book.pid&&getPlan(book.pid).type==='sura')book.pid='';goPage(n)}
   else{historyStack.pop();screen='plans';enterBook('',n)}break}
 case 'move':if(!locked){if(book.pid&&getPlan(book.pid).type==='sura')book.pid='';goPage(book.page+(+v))}break
 case 'format':layout=layout==='print'?'flow':'print';put('layout',layout);render();break
 case 'zoom':if(layout==='flow'){fontPx=fontPx>=44?22:fontPx+4;put('font',fontPx)}else zoom=zoom>=1.8?1:zoom+.25;render();break
 case 'audioSettings':bookOptions=!bookOptions;render();scrollTo(0,0);break
 case 'verse':playPage(+v);break
 case 'play':if(S.audio.status==='idle')playPage();else if(S.audio.status==='playing')cmd('pause');else if(S.audio.status==='paused')cmd('resume');break
 case 'stop':cmd('stop',{person:true});break
 case 'prevV':cmd('prev');break
 case 'nextV':cmd('next');break
 case 'saveAudio':
   reader=+val('reader');speed=+val('speed');repeatV=num('repeatV',1,100);loopPage=checked('loop');C.auto=checked('autoplay')
   saveQuick('auto');put('reader',reader);put('speed',speed);put('repeatV',repeatV);put('loop',loopPage)
   if(S.audio.status!=='idle'&&screen==='read')playPage()
   bookOptions=false;render();notify('تم اعتماد القارئ وخيارات التلاوة');break
 case 'download':case 'delete':{
   if(S.audio.working)return notify('يوجد طلب قيد التنفيذ')
   let s=+val('part'),r=+val('reader'),ids=s?audioIds(SUR[s][2],SUR[s][2]+SUR[s][3]-1):audioIds(1,6236)
   let run=()=>{reader=r;put('reader',reader);cmd(k,{reader:r,ids});notify('بدأ الطلب')}
   if(k==='delete'||!s)dialog((k==='delete'?'حذف تلاوة ':'تنزيل تلاوة ')+READERS[r],s?SUR[s][0]:'جميع السور • راجع مساحة التخزين واستهلاك البيانات.',run);else run();break}
 case 'cancel':cmd('cancel');break
 case 'finishPage':finishPage();break
 case 'skip':if(inTask()&&!qTime()&&(stat().skips||0)<3){bump('skips');put('retry',book.pid);endTask('q')}break
 }
}

