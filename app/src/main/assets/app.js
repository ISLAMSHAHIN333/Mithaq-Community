'use strict'
let ignored='',ignoreUntil=0,trial=false,holding=0,holder=null,holdId=null,holdText='',holdPointer=null
function emergency(){
 let used=stat().dials||0,label='اتصال هاتفي · '+(used<3?'٤٥':'١٥')+' ثانية · '+(used<3?'متبقٍ '+ar(3-used)+' بكبسة':'اضغط باستمرار ٥ ثوانٍ')
 return `<div class="urgents"><button class="urgent" id="urgent"><i></i><span>طوارئ · اضغط باستمرار ${ar(C.emergency)} ثانية للتأجيل</span></button>${used<3?btn('dial',label,'sub minor wide'):`<button class="urgent" id="dialHold"><i></i><span>${label}</span></button>`}</div>`
}
function startDial(){
 if(!locked||trial||N.inCall())return
 cancelHold();ignored=locked;ignoreUntil=Date.now()+1600;locked='';session=null;act('dial');act('wake','0');go('home',false,true)
}
function render(){
 setup()
 act('volume',C.volKeys&&(screen==='period'||screen==='beads'&&ongoing||screen==='detail'&&detail&&detail.receipt&&!detail.demo)?'1':'0')
 const views={welcome,home,bubbleSettings:()=>bubbleSettings(),plans:plansView,plan:planEditor,read:bookView,index:indexView,media:downloads,list:listView,period:periodView,edit:zEdit,detail:detailView,beads:beadView,stats:statsView,settings,permissions,timing,about,prayers:prayersView,prayCity:cityView,praySet:praySetView,salLedger:()=>salLedger(),salSettings:()=>salSettings(),salDebts:()=>salDebtView()}
 if(screen==='read')saveReading()
 root.innerHTML=(views[screen]||home)()
 if(screen==='read'){highlighted='';fit();bookTimer();audioView();readingSince=document.hidden||trial?0:Date.now()}
 if(screen==='media')mediaStatus()
 if(screen==='plan')planFields()
}
function go(s,push=true,keepAudio=false){
 if(screen==='read'){saveReading();if(!keepAudio)cmd('stop')}
 if(s==='read'||s==='period')$('#snack').classList.remove('on')
 if(push&&screen!==s)historyStack.push(screen)
 else if(!push)historyStack=[]
 screen=s;render();window.scrollTo(0,0)
}
function back(){
 if(typeof salEdit!=='undefined'&&salEdit){
  if(salEdit.kind==='manual'||salEdit.kind==='pre'||salEdit.kind==='at')salClose()
  return
 }
 if(screen==='salSettings'&&S.playingAdhan)act('muteAdhan')
 if($('#confirm')){$('#confirm').remove();ask=null;return}
 if(locked){if(trial)return stopTrial();if(bookOptions&&screen==='read'){bookOptions=false;render();return}return notify('أكمل الورد أو استخدم إجراء الطوارئ عند الضرورة')}
 if(screen==='beads'&&ongoing){ongoing=null;render();return}
 if(screen==='welcome'||screen==='home')return act('exit')
 if(screen==='read'&&bookOptions){bookOptions=false;render();return}
 let target=historyStack.pop()||'home';let old=historyStack.slice();go(target,false);historyStack=old
}
function endTask(k,hold=false){
 cancelHold()
 if(trial){stopTrial();return}
 if(locked==='q'&&!hold)put('q',null)
 if(locked){
   ignored=k;ignoreUntil=Date.now()+1600
   if(hold)act('snooze',delayMinutes())
   else act('finish',k)
 }else if(!manual&&k!=='q')act('finish',k)
 locked='';session=null;act('wake','0');go('home',false)
}
function stopTrial(){cmd('stop');trial=false;locked='';book={};go('permissions',false)}
function startTask(k){
 if(!user||locked===k)return
 ask=null;historyStack=[];locked=k;ongoing=null;cancelHold()
 if(k==='q'){
  act('wake','0');const retry=get('retry','');let p=plans.find(x=>x.id===retry&&x.enabled)||duePlan()
  put('retry','');enterBook(p.id,p.cursor,true)
 }else{cmd('stop');act('wake','1');enterSession(k)}
}
function loadDay(){C={...DEFAULT_CFG,...get('cfg',{})};A=get('az',A)}
function cycle(force=false){
 const old=S;S=JSON.parse(N.state())
 if(!user||S.visible===false)return
 if(!ask&&!locked){
  let key=N.get('continuous'),changed=window.lastCounter!==key;window.lastCounter=key
  if((['home','list','stats','beads'].includes(screen)&&!(screen==='beads'&&ongoing)&&(changed||old.bubbleActive!==S.bubbleActive||force&&screen==='list'))||
     (screen==='bubbleSettings'&&(old.bubbleKeys!==S.bubbleKeys||old.overlay!==S.overlay))){
   let y=scrollY;render();scrollTo(0,y)
  }
 }
 if(today!==day()){
  S=JSON.parse(N.state()) /* midnight may have passed during the first call */
  today=day();viewDay=today;loadDay()
  /* Yesterday's counter, forced or optional, must not add to or undo from today. */
  if(locked&&locked!=='q'||screen==='period'){locked='';session=null;act('wake','0');go('home',false)}
  else if(['home','stats','list','read','settings'].includes(screen))render()
 }
 /* A call only pauses the recitation; it goes on when the call ends. */
 if(!trial&&locked&&(S.blocked||!S.enabled)){locked='';act('wake','0');go('home',false,S.enabled&&(N.inCall()||!!(S.audio&&S.audio.yielded)))}
 if(!trial&&screen==='period'&&!manual&&period&&!inWindow(period)){notify('انتهت الفترة وحُفظ المنجز');endTask(period)}
 if(!trial&&S.enabled&&!S.blocked&&S.due&&(S.due!==ignored||Date.now()>ignoreUntil)&&S.due!==locked){
  if(S.due==='q'||inWindow(S.due))startTask(S.due)
 }
 if(typeof salCycle==='function')salCycle()
 if(S.detail&&!locked){detail=get('openDetail',null);raw('openDetail','');if(detail)go('detail')}
 if(screen==='read'){
  if(!document.hidden&&!trial){if(!readingSince)readingSince=Date.now();if(Date.now()-readingSince>=10000){saveReading();readingSince=Date.now()}}
  bookTimer();audioView()
 }
 if(screen==='media')mediaStatus()
 if(['home','prayers','prayCity'].includes(screen))prayTick()
 if(screen==='home'&&$('#dueText')){let el=$('#dueText'),txt=dueText();if(el.textContent!==txt)el.textContent=txt}
 if(!$('#confirm')&&((force&&['permissions','home','stats'].includes(screen))||(screen==='permissions'&&['notify','overlay','screen','battery','alarm','phone'].some(k=>old[k]!==S[k])))){
  let y=scrollY;render();scrollTo(0,y)
 }
}
function delayMinutes(){return (stat().emergency||0)>3?1:C.rest}
function emergencyDone(){
 if(!locked||trial)return
 bump('emergency');endTask(locked,true)
 notify((delayMinutes()===1?'تأجيل دقيقة واحدة':'تأجيل '+ar(delayMinutes())+' دقائق')+'. لم يُسجَّل إنجاز أو تخطٍّ.')
}
function cancelHold(e){
 if(e&&e.pointerId!=null&&holdPointer!=null&&e.pointerId!==holdPointer)return
 clearInterval(holdId);holding=0;holdPointer=null
 if(holder){holder.querySelector('i').style.transform='scaleX(0)';holder.querySelector('span').textContent=holdText;holder=null}
}
document.addEventListener('pointerdown',e=>{
 let u=e.target&&e.target.closest?e.target.closest('#urgent,#dialHold'):null
 if(!u||!locked||trial||holding||e.button>0)return
 let call=u.id==='dialHold',need=call?5:C.emergency
 if(call&&N.inCall())return
 holder=u;holdPointer=e.pointerId==null?null:e.pointerId;holdText=u.querySelector('span').textContent;holding=performance.now();try{u.setPointerCapture(e.pointerId)}catch(e){}
 holdId=setInterval(()=>{
  if(!holder||!holder.isConnected||!locked||trial||document.hidden||call&&N.inCall()){cancelHold();return}
  let passed=performance.now()-holding
  if(passed>=need*1000){cancelHold();call?startDial():emergencyDone();return}
  // The progress fill and countdown share a single paint each second.
  const whole=Math.floor(passed/1000),label='استمر بالضغط · '+ar(need-whole)+' ث'
  const span=holder.querySelector('span')
  if(span.textContent!==label){
   holder.querySelector('i').style.transform='scaleX('+clamp(whole/need,0,1)+')'
   span.textContent=label
  }
 },160)
})
for(let t of ['pointerup','pointercancel','lostpointercapture'])document.addEventListener(t,cancelHold)
document.addEventListener('contextmenu',e=>{if(e.target.closest('button'))e.preventDefault()})
document.addEventListener('visibilitychange',()=>{if(document.hidden){saveReading();cancelHold()}else cycle(true)})
document.addEventListener('change',ev=>{
 let el=ev.target
 if(el.id==='saDate'&&el.value)salAction('saDate',el.value)
 if(el.id==='pType')planFields()
 if(el.id==='seek')cmd('seek',{pos:+el.value})
 if(el.id==='choose'){let x=beadChoices().find(x=>x.id===el.value);$('#customBox').hidden=!!x;$('#goal').value=x?x.n:0}
})
document.addEventListener('input',ev=>{
 if(ev.target.id==='findCity')$('#cities').innerHTML=cityTiles(ev.target.value)
 if(ev.target.id==='findSurah'){
  let norm=s=>s.replace(/[إأآ]/g,'ا').replace(/\s/g,'')
  document.querySelectorAll('#surahs button').forEach(x=>x.hidden=!norm(x.dataset.name).includes(norm(ev.target.value)))
 }
})
document.addEventListener('click',ev=>{
 let b=ev.target.closest('button[data-a],.ayah[data-a]');if(!b||b.disabled)return
 let [k,v]=b.dataset.a.split(':')
 if(typeof salAction==='function'&&k.startsWith('sa')&&salAction(k,v))return
 if(trial&&['finishPage','skip'].includes(k))return stopTrial()
 switch(k){
 case 'go':go(v,!['home','plans','list','stats','settings'].includes(v));break
 case 'back':back();break
 case 'dial':if((stat().dials||0)<3)startDial();break
 case 'no':case 'yes':{let fn=ask;ask=null;$('#confirm').remove();if(k==='yes'&&fn)fn();break}
 case 'toggle':b.setAttribute('aria-checked',b.getAttribute('aria-checked')==='true'?'false':'true');break
 case 'welcome':user=val('name').slice(0,36)||'ضيف';saveBase();put('startDay',day());go('permissions',false);break
 case 'name':user=val('rename').slice(0,36)||'ضيف';put('name',user);render();notify('حُفظ الاسم');break
 case 'perm':act('perm',v);break
 case 'preset':go('settings',false);break
 case 'enableService':
  if(!S.notify){notify('اسمح بالإشعارات أولًا حتى يصلك التنبيه');act('perm','notify');break}
  act('start');S.enabled=true;go('home',false);break
 case 'theme':C.night=!C.night;saveQuick('night');render();break
 case 'service':if(S.enabled){let f=pendingDay()||{day:day()};f.disable=true;put('future',f);notify('يتوقف التذكير منتصف الليل');render()}else go('permissions');break
 case 'drive':raw('drive',N.get('drive')==='1'?0:1);act('update');render();break
 case 'revoke':raw('future','');render();notify('أُلغيت التعديلات المؤجلة');break
 case 'demo':act('demo');break
 case 'trial':trial=true;locked='q';book={task:true,page:currentPlan().cursor,pid:currentPlan().id,left:1,until:Date.now()+C.seconds*1000};bookOptions=false;zoom=1;go('read');break
 case 'trialEnd':stopTrial();break
 case 'backup':act('export');break
 case 'restore':act('restore');break
 case 'csv':exportCsv();break
 case 'filter':dateFilter=v;render();break
 case 'chooseDate':if(val('dt')&&val('dt')<=today){viewDay=val('dt');render()}break
 case 'showDate':viewDay=v;dateFilter='day';render();scrollTo(0,0);break
 case 'source':act('source',v);break
 case 'saveTiming':saveTiming();break
 default:prayAction(k,v)||countAction(k,v)
 }
})
window.nativeEvent=function(k){
 if(k==='dialOpened')return bump('dials')
 if(k==='back')return back()
 if(k==='located')return located()
 if(k==='volume'){
  if(!C.volKeys||ask)return
  if(screen==='period')return tapPeriod()
  if(screen==='beads'&&ongoing)return beadHit(1)
  if(screen==='detail'&&detail&&detail.receipt&&!detail.demo)return countAction('ack')
  return
 }
 /* The service applied postponed settings, maybe after this screen had already moved to the new day. */
 if(k==='day'){loadDay();if(!locked&&['home','settings'].includes(screen))render()}
 if(k==='refresh'||k==='day')cycle(true)
}
window.addEventListener('blur',()=>cancelHold())
window.addEventListener('resize',()=>{if(screen==='read')fit()})
render();cycle();setInterval(()=>{if(!document.hidden)cycle(false)},750)
