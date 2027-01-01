'use strict'
const $=q=>document.querySelector(q),root=$('#root'),N=window.Device,
get=(k,f=null)=>{try{return JSON.parse(N.get(k)||JSON.stringify(f))}catch(e){return f}},
put=(k,v)=>N.save(k,JSON.stringify(v)),raw=(k,v)=>N.save(k,''+v),act=(k,v='')=>N.act(k,''+v),
cmd=(cmd,data={})=>act('audio',JSON.stringify({cmd,...data})),pad=n=>('0'+n).slice(-2),fn=n=>('00'+n).slice(-3),
ar=v=>String(v).replace(/[0-9]/g,x=>'٠١٢٣٤٥٦٧٨٩'[x]),esc=x=>String(x==null?'':x).replace(/[&<>"']/g,v=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[v])),
clamp=(n,a,b)=>Math.max(a,Math.min(+n||0,b)),val=id=>document.getElementById(id).value.trim(),
num=(id,a,b)=>Math.round(clamp(val(id).replace(/[٠-٩]/g,x=>'٠١٢٣٤٥٦٧٨٩'.indexOf(x)),a,b)),
day=(d=new Date)=>`${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`,
atDay=(n,k=day())=>{let d=new Date(k+'T12:00:00');d.setDate(d.getDate()+n);return day(d)},
minute=()=>new Date().getHours()*60+new Date().getMinutes(),
clock=m=>pad(Math.floor(m/60))+':'+pad(m%60),
hm=t=>ar((Math.floor(t/60)%12||12)+':'+pad(t%60)+(t>=720?' م':' ص')),tm=t=>ar(Math.floor(t/60)+':'+pad(Math.floor(t%60))),
dur=t=>{let n=Math.floor((+t||0)/1000);return ar(n>=3600?Math.floor(n/3600)+' س '+Math.floor(n/60%60)+' د':n>=60?Math.floor(n/60)+' د '+n%60+' ث':n+' ث')},
sum=o=>Object.values(o||{}).reduce((a,b)=>a+(Number(b)||0),0),copy=o=>JSON.parse(JSON.stringify(o)),
uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,5);
const icons={
 home:'M3 10 12 3 21 10V21H15V14H9V21H3Z',
 book:'M12 6 Q7 3 2 5V19Q7 17 12 20Q17 17 22 19V5Q17 3 12 6V20',
 moon:'M21 13A9 9 0 1 1 11 3A8 8 0 0 0 21 13Z',
 sun:'M17 12A5 5 0 1 1 7 12A5 5 0 1 1 17 12M12 2V4M12 20V22M2 12H4M20 12H22M5 5L6 6M18 18L19 19M5 19L6 18M18 6L19 5',
 stats:'M4 20V11M10 20V4M16 20V8M22 20H2',gear:'M3 6H15M19 6H21M3 12H7M11 12H21M3 18H13M17 18H21M19 6a2 2 0 1 1-4 0a2 2 0 1 1 4 0M11 12a2 2 0 1 1-4 0a2 2 0 1 1 4 0M17 18a2 2 0 1 1-4 0a2 2 0 1 1 4 0',
 back:'M9 4L17 12 9 20',next:'M15 4L7 12 15 20',check:'M4 12L9 17 20 6',plus:'M12 5V19M5 12H19',minus:'M5 12H19',
 list:'M4 5H16M4 12H16M4 19H16M20 5H21M20 12H21M20 19H21',
 beads:'M12 18A8 8 0 1 1 13 18M12 18L10 22M12 18L14 22M5 7L7 8M17 6L19 5M4 12H6M18 12H20M12 2V5',
 bell:'M5 10A7 7 0 0 1 19 10V14L21 17H3L5 14ZM10 20Q12 23 14 20',
 edit:'M3 21L4 16 17 3 21 7 8 20ZM14 6L18 10',down:'M12 2V16M6 10L12 16 18 10M3 16V21H21V16',
 clock:'M21 12A9 9 0 1 1 3 12A9 9 0 1 1 21 12M12 6V12L16 14',
 shield:'M12 2L21 6V11Q21 17 12 22Q3 17 3 11V6ZM8 11L11 14 16 9',
 play:'M7 4L20 12 7 20Z',pause:'M8 5V19M16 5V19',stop:'M5 5H19V19H5Z',
 audio:'M3 16V12C3 0 21 0 21 12V16M3 14H7V21H3ZM17 14H21V21H17Z'
}
const ic=n=>`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${icons[n]}"/></svg>`,
btn=(a,l,c='',i='')=>`<button data-a="${esc(a)}" class="btn ${c}">${i?ic(i):''}<span>${l}</span></button>`,
ico=(a,i,t)=>`<button aria-label="${esc(t)}" data-a="${esc(a)}" class="icon">${ic(i)}</button>`,
link=(a,t)=>`<button data-a="${esc(a)}" class="link">${t}</button>`,
pill=(t,c='')=>`<span class="pill ${c}">${t}</span>`,
tile=(a,i,title,hint='')=>`<button class="tile" data-a="${esc(a)}"><span class="mark">${ic(i)}</span><span class="grow"><b>${title}</b>${hint?`<small>${hint}</small>`:''}</span>${ic('next')}</button>`,
card=(t,c='')=>`<section class="card stack ${c}">${t}</section>`,
line=(a,b)=>`<div class="line">${a}${b}</div>`,row=(...parts)=>`<div class="row">${parts.join('')}</div>`,
section=(t,r='')=>`<div class="section"><h2>${t}</h2>${r}</div>`,
progress=(n,d)=>`<div class="progress"><i style="width:${clamp(n/Math.max(1,d)*100,0,100)}%"></i></div>`,
field=(k,t,v,lo,hi,type='number')=>`<label class="field">${t}<input id="${k}" type="${type}" value="${esc(v)}" ${type==='number'?`min="${lo}" max="${hi}" inputmode="numeric"`:''}></label>`,
select=(k,t,items,v)=>`<label class="field">${t}<select id="${k}">${items.map(([a,b])=>`<option value="${esc(a)}" ${a==v?'selected':''}>${esc(b)}</option>`).join('')}</select></label>`,
toggle=(id,t,b,sub='')=>`<button type="button" class="switch" role="switch" aria-checked="${!!b}" data-a="toggle:${id}" id="${id}"><span><b>${t}</b>${sub?`<small>${sub}</small>`:''}</span><i></i></button>`,
checked=id=>$('#'+id).getAttribute('aria-checked')==='true',
hdr=(t,s='',extra='',back=true)=>`<header class="barTop">${back?ico('back','back','عودة'):''}<div class="grow"><h2>${t}</h2>${s?`<small>${s}</small>`:''}</div>${extra}</header>`,
wrap=(html,c='')=>`<div class="wrap ${c}">${html}</div>`,
nav=()=>`<nav class="nav">${[['home','home','اليوم'],['plans','book','المصحف'],['list','beads','الأذكار'],['stats','stats','السجل'],['settings','gear','الإعدادات']].map(([a,i,l])=>`<button class="${screen===a?'sel':''}" data-a="go:${a}"><span>${ic(i)}</span>${l}</button>`).join('')}</nav>`,
tabs=(key,arr,v)=>`<div class="chips">${arr.map(([k,t])=>`<button data-a="${key}:${esc(k)}" class="${v==k?'on':''}">${t}</button>`).join('')}</div>`;
const DEFAULT_CFG={qOn:true,dOn:true,amOn:true,pmOn:true,amB:420,amE:660,pmB:960,pmE:1200,grace:5,qMin:30,dMin:10,seconds:90,mode:'sum',ring:30,emergency:20,rest:5,gap:300,vib:true,sound:true,popup:true,volKeys:true,auto:false,night:false,goal:30,dGoal:100,pages:1};
function newPlan(){return {id:uid(),name:'ختمتي',type:'full',from:1,to:604,cursor:1,repeat:3,step:0,laps:0,enabled:true,visited:[],done:0,start:day()}}
let C={...DEFAULT_CFG,...get('cfg',{})},A=get('az',copy(DEFAULT_AZ)),plans=get('p',[newPlan()]),user=get('name',''),S=JSON.parse(N.state()),today=day(),screen=user?'home':'welcome',activeTab='am',dateFilter='day',viewDay=today,locked='',historyStack=[],readingSince=0,ask=null;
const labels={am:'أذكار الصباح',pm:'أذكار المساء',d:'الذكر الدوري',own:'أذكاري الشخصية'},traits={full:'ختمة متسلسلة',fixed:'صفحة ثابتة',repeat:'تكرار ثم انتقال',sura:'سورة محددة',range:'نطاق صفحات',random:'مراجعة عشوائية'};
let snackTimer;
function notify(s){clearTimeout(snackTimer);$('#snack').textContent=s;$('#snack').classList.add('on');snackTimer=setTimeout(()=>$('#snack').classList.remove('on'),3300)}
function dialog(title,txt,fn){ask=fn;root.insertAdjacentHTML('beforeend',`<div id="confirm" style="position:fixed;top:0;right:0;bottom:0;left:0;background:#001c19b3;z-index:18;display:grid;place-items:center;padding:20px"><div style="width:100%;max-width:470px">${card(`<h2>${title}</h2><p>${txt}</p>`+row(btn('yes','تأكيد'),btn('no','إلغاء','sub')))}</div></div>`)}
function stat(d=day()){return get('log:'+d,{})}
function bump(k,n=1,d=day()){let o=stat(d);o[k]=(o[k]||0)+n;put('log:'+d,o)}
function credit(title,n,cat,d=day()){
 let o=stat(d);o.by=o.by||{};o.by[title]=(Number(o.by[title])||0)+n;o[cat]=(o[cat]||0)+n;put('log:'+d,o)
}
function total(d=day()){return sum(stat(d).by)+sum(get('native:'+d,{}).receipts)+sum(get('native:'+d,{}).continuous)}
function slot(k,d=day()){return get(k+':'+d,{counts:{},started:false,done:false})}
function inWindow(k){return minute()>=C[k+'B']&&minute()<C[k+'E']}
function getPlan(id){return plans.find(p=>p.id===id)||plans[0]}
function savePlans(){put('p',plans)}
function countInfo(k){
 let x=slot(k),items=x.items||A[k].filter(y=>y.on),goal=items.reduce((s,y)=>s+y.n,0),now=sum(x.counts);
 return {goal,now,done:x.done,started:x.started,empty:x.empty||!goal}
}
function saveBase(){put('cfg',C);put('az',A);savePlans();put('name',user)}
function currentPlan(){return getPlan(get('chosen',''))}
function duePlan(){
 let all=plans.filter(x=>x.enabled);if(!all.length)return plans[0];
 return all[(all.findIndex(x=>x.id===get('round',''))+1)%all.length]
}
function pendingDay(){let f=get('future',null);return f&&f.day===day()?f:null}
function delayed(k,obj){let f=pendingDay()||{day:day()};f[k]=obj;put('future',f);notify('حُفظ التعديل، ويسري عند منتصف الليل')}
/* Change one value on top of what is stored: midnight may have replaced the rest a moment ago. */
function saveQuick(k){C={...DEFAULT_CFG,...get('cfg',{}),[k]:C[k]};put('cfg',C);let f=pendingDay();if(f&&f.cfg){f.cfg[k]=C[k];put('future',f)}}
function setup(){let m=/Chrome\/(\d+)/.exec(navigator.userAgent);document.documentElement.classList.toggle('old',!!m&&+m[1]<84);document.body.classList.toggle('dark',C.night)}
