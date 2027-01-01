package sy.mithaq.daily;
import android.app.*;
import android.content.*;
import android.os.*;
import android.icu.util.IslamicCalendar;
import java.util.*;
import java.time.*;
import org.json.JSONObject;
import static sy.mithaq.daily.SalatTimes.AR;

final class SalatAlarm {
    static final String ACTION="sy.mithaq.SALAT",OPEN="sy.mithaq.SALAT_OPEN";
    static final int NOTICE=23;
    static volatile String pending="",card="";
    static volatile long nextAt=Long.MAX_VALUE;
    static boolean ramadan(LocalDate d){
        IslamicCalendar cal=new IslamicCalendar(android.icu.util.TimeZone.getTimeZone("UTC"));
        cal.setCalculationType(IslamicCalendar.CalculationType.ISLAMIC_UMALQURA);
        cal.setTimeInMillis(d.toEpochDay()*86400000L+43200000L);
        return cal.get(android.icu.util.Calendar.MONTH)==8;
    }
    static void cancelNotification(Context c){c.getSystemService(NotificationManager.class).cancel(NOTICE);}
    static void close(Context c,String token){
        Store db=new Store(c);
        if(token.equals(card)&&!token.isEmpty()){
            JSONObject seen=db.json("salatSeen");Store.set(seen,"closed"+token,System.currentTimeMillis());db.put("salatSeen",seen);
        }
        cancelNotification(c);sync(c);
    }
    static boolean hasScreen(){return !pending.isEmpty()||!card.isEmpty();}
    static void sync(Context c){
        Store db=new Store(c);
        AlarmManager alarms=c.getSystemService(AlarmManager.class);
        PendingIntent pi=PendingIntent.getBroadcast(c,23,new Intent(c,Wake.class).setAction(ACTION),Clock.FLAGS);
        PendingIntent audible=PendingIntent.getBroadcast(c,25,new Intent(c,Wake.class).setAction(ACTION),Clock.FLAGS);
        long nextAdhan=Long.MAX_VALUE;
        JSONObject cfg=db.json("salatCfg");
        String old=pending+card;
        if(db.num("enabled")!=1||db.get("pray").isEmpty()||!cfg.optBoolean("on",true)){
            if(db.num("salatCursor")!=0)db.put("salatCursor",0);
            if(!Adhan.preview)Adhan.stop();
            pending="";card="";nextAt=Long.MAX_VALUE;alarms.cancel(pi);alarms.cancel(audible);cancelNotification(c);return;
        }
        long now=System.currentTimeMillis();
        try{
            SalatTimes times=new SalatTimes(db.json("pray"),SalatAlarm::ramadan);
            SalatJournal.settle(db,times,now);
            JSONObject seen=db.json("salatSeen");
            SalatPlan plan=new SalatPlan(times,cfg,db::json,seen,now);
            nextAdhan=plan.nextAdhan;
            nextAt=db.num("salatCursor")<now-86400000L?Math.min(now+10000L,plan.next):plan.next;
            card=plan.card==null?"":plan.card.id;
            pending=plan.prompt==null?"":plan.prompt.token;
            if(!old.equals(pending+card)&&!old.isEmpty())cancelNotification(c);
            if(plan.deliver!=null){
                SalatPlan.Event event=plan.deliver;
                for(Iterator<String> it=seen.keys();it.hasNext();)if(seen.optLong(it.next())<now-3*86400000L)it.remove();
                Store.set(seen,event.id,event.when);Store.set(seen,"lastTime",event.when);db.put("salatSeen",seen);
                if(!Clock.inCall(c)&&db.num("drive")==0&&db.num("hold")<=now&&db.num("dial")<=now)
                    show(c,db,event,cfg,times,now);
            }
        }catch(RuntimeException ex){
            android.util.Log.w("Mithaq","Cannot calculate prayer schedule",ex);pending="";card="";nextAt=now+3600000;
        }
        try{
            // Keep the user-facing audible alarm independent of any shorter reminder interval.
            boolean exact=Wake.exact(c),reserved=false;
            if(exact&&nextAdhan!=Long.MAX_VALUE){
                try{
                    alarms.setAlarmClock(new AlarmManager.AlarmClockInfo(nextAdhan,Clock.open(c)),audible);
                    reserved=true;
                }catch(RuntimeException ignored){}
            }
            if(!reserved)alarms.cancel(audible);
            if(reserved&&nextAdhan==nextAt)alarms.cancel(pi);
            else if(exact)alarms.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP,nextAt,pi);
            else alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP,nextAt,pi);
        }catch(RuntimeException e){
            try{alarms.set(AlarmManager.RTC_WAKEUP,nextAt,pi);}catch(RuntimeException ignored){}
        }
        if(!old.equals(pending+card)&&Clock.live!=null)Clock.live.force();
    }
    private static void show(Context c,Store db,SalatPlan.Event e,JSONObject cfg,SalatTimes times,long now){
        String name=AR[e.index];
        String title=e.kind==SalatPlan.BEFORE?"اقترب أذان "+name:e.kind==SalatPlan.ASK?"هل صلّيت "+name+"؟":e.index==6?"تذكير بصلاة الضحى":"حان وقت صلاة "+name;
        String text=e.kind==SalatPlan.BEFORE?"الأذان "+Instant.ofEpochMilli(e.source).atZone(times.zone).format(java.time.format.DateTimeFormatter.ofPattern("HH:mm",Locale.US))+" بتوقيت المدينة":
           e.kind==SalatPlan.ASK?"سجّل صلاتك"+(e.index==3||e.index==6?"":" والسنن الرواتب")+" أو اطلب تذكيرًا لاحقًا":"اضغط لفتح سجلّ الصلاة";
        NotificationManager m=c.getSystemService(NotificationManager.class);
        boolean adhan=e.kind==SalatPlan.AT&&e.index!=6&&cfg.optBoolean("adhan",true);
        if(e.kind==SalatPlan.AT&&e.index!=6)text+=SalatJournal.debt(db,e.day,e.index);
        if(e.kind==SalatPlan.ASK&&e.index!=6)text="باقي "+Math.max(1,(e.until-now+59999)/60000)+" د على نهاية الوقت · "+text;
        if(adhan)Adhan.play(c,e.index==0,false);
        boolean sound=!adhan&&cfg.optBoolean("sound",true),vibration=cfg.optBoolean("vibrate",true);
        String id="prayers"+(sound?"S":"Q")+(vibration?"V":"");
        try{
            NotificationChannel ch=new NotificationChannel(id,"الصلاة · "+(sound?"صوت":"صامت")+(vibration?" واهتزاز":""),NotificationManager.IMPORTANCE_HIGH);
            if(!sound)ch.setSound(null,null);
            ch.enableVibration(vibration);m.createNotificationChannel(ch);
            Intent i=Main.launch(c).setAction(OPEN).putExtra("salat",e.kind==SalatPlan.BEFORE?"times":e.token);
            PendingIntent tap=PendingIntent.getActivity(c,23,i,Clock.FLAGS);
            Notification n=Clock.card(c,id,title,text).setCategory(Notification.CATEGORY_REMINDER)
                .setContentIntent(tap).setVisibility(Notification.VISIBILITY_PRIVATE)
                .setTimeoutAfter(Math.max(1000L,e.until-now)).setAutoCancel(true).build();
            m.notify(NOTICE,n);
        }catch(RuntimeException ignored){android.util.Log.w("Mithaq","Prayer notification unavailable");}
    }
}
