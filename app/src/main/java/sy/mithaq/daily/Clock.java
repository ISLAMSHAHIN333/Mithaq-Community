package sy.mithaq.daily;
import android.app.*;
import android.content.*;
import android.content.pm.ServiceInfo;
import android.content.res.Configuration;
import android.graphics.*;
import android.graphics.drawable.GradientDrawable;
import android.media.*;
import android.os.*;
import android.provider.Settings;
import android.telephony.TelephonyManager;
import android.view.*;
import android.widget.*;
import java.util.*;
import java.io.*;
import java.nio.charset.StandardCharsets;
import org.json.*;
import static sy.mithaq.daily.Store.set;

public class Clock extends Service {
    static volatile Clock live;
    static volatile long qBank,dBank,continuous;
    static volatile String due="";
    static volatile boolean blocked;
    Store db;
    volatile long last;
    volatile boolean counting;
    long flushAt,repeatAt,bankWall,used,lastLaunch;
    boolean wasActive;
    String today;
    NotificationManager nm;
    AudioManager sound;
    PowerManager power;
    KeyguardManager keyguard;
    Handler h=new Handler(Looper.getMainLooper());
    static final String RUN="progress", TASK="tasks", NOTE="reminder";
    static final int RUN_ID=10,TASK_ID=11,NOTE_ID=12,HALT_ID=13;
    boolean refused,loud;
    static Runnable clean;
    static Handler ui=new Handler(Looper.getMainLooper());
    static final int FLAGS=PendingIntent.FLAG_IMMUTABLE|PendingIntent.FLAG_UPDATE_CURRENT;
    static void begin(Context c){begin(c,true);}
    static void begin(Context c,boolean retry){
        if(live!=null){live.force();return;}
        try{c.startForegroundService(new Intent(c,Clock.class));}catch(RuntimeException e){
            android.util.Log.w("Mithaq","Start refused",e);halted(c);if(retry)Wake.retry(c);
        }
    }
    /** Android refused a background start: say so instead of stopping silently. */
    static void halted(Context c){
        channels(c);
        try{c.getSystemService(NotificationManager.class).notify(HALT_ID,card(c,TASK,"توقفت تذكيرات ميثاق","أوقفها النظام في الخلفية. المس هنا لمتابعتها.").setAutoCancel(true).build());}catch(Exception ignored){}
    }
    static void stopNow(Context c){
        new Store(c).put("enabled",0);Wake.schedule(c);
        if(live!=null){live.snooze();live.stopForeground(true);live.stopSelf();}
    }
    static void channels(Context c){
        NotificationManager m=c.getSystemService(NotificationManager.class);
        for(String[] val:new String[][]{{RUN,"خدمة ميثاق"},{TASK,"تنبيهات الورد"},{NOTE,"الذكر الدوري"}}){
            NotificationChannel n=new NotificationChannel(val[0],val[1],RUN.equals(val[0])?NotificationManager.IMPORTANCE_LOW:NotificationManager.IMPORTANCE_HIGH);
            n.setShowBadge(false);n.setSound(null,null);n.enableVibration(false);m.createNotificationChannel(n);
        }
    }
    static PendingIntent open(Context c){return PendingIntent.getActivity(c,1,Main.launch(c),FLAGS);}
    static Notification.Builder card(Context c,String channel,String title,String txt){
        return new Notification.Builder(c,channel).setSmallIcon(R.drawable.small).setColor(0xff125c50)
          .setContentTitle(title).setContentText(txt).setStyle(new Notification.BigTextStyle().bigText(txt))
          .setContentIntent(open(c)).setShowWhen(false);
    }
    void foreground(boolean media){
        media=media||Adhan.player!=null;
        Notification.Builder b=card(this,RUN,"ميثاق",Adhan.player!=null?"الأذان قيد التشغيل":media?"التلاوة قيد التشغيل":"يُحسب وقت الشاشة المفتوحة محليًا").setOngoing(true);
        if(media&&Adhan.player==null)b.addAction(new Notification.Action.Builder(R.drawable.small,"إيقاف التلاوة",PendingIntent.getService(this,22,new Intent(this,Clock.class).setAction("endAudio"),FLAGS)).build());
        b.addAction(new Notification.Action.Builder(R.drawable.small,"إيقاف من الغد",PendingIntent.getService(this,2,new Intent(this,Clock.class).setAction("stop"),FLAGS)).build());
        if(Build.VERSION.SDK_INT>=34)startForeground(RUN_ID,b.build(),ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE|(media?ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK:0));
        else startForeground(RUN_ID,b.build());
    }
    public void onCreate(){
        super.onCreate();db=new Store(this);db.rollover();nm=getSystemService(NotificationManager.class);
        power=getSystemService(PowerManager.class);keyguard=getSystemService(KeyguardManager.class);sound=getSystemService(AudioManager.class);
        channels(this);
        /* A sticky restart from the background may be refused on Android 12+; this must not crash. */
        try{foreground(false);}catch(RuntimeException e){refused=true;halted(this);Wake.retry(this);stopSelf();return;}
        Wake.clearRetry(this);if(Adhan.player==null)nm.cancel(24);nm.cancel(HALT_ID);nm.cancel(TASK_ID);live=this; /* pulse shows the task again if it is still due */
        last=SystemClock.elapsedRealtime();flushAt=last;today=Store.day();qBank=db.num("qb");dBank=db.num("db");continuous=0;
        bankWall=db.num("bankWall");
        IntentFilter f=new IntentFilter();
        for(String a:new String[]{Intent.ACTION_SCREEN_ON,Intent.ACTION_SCREEN_OFF,Intent.ACTION_USER_PRESENT,Intent.ACTION_TIME_CHANGED,Intent.ACTION_TIMEZONE_CHANGED})f.addAction(a);
        if(Build.VERSION.SDK_INT>=33)registerReceiver(receiver,f,Context.RECEIVER_NOT_EXPORTED);else registerReceiver(receiver,f);
        watchCalls(this);
        Wake.schedule(this);
    }
    // One process observer covers the service and independent mushaf playback.
    // Telecom may take seconds to respond during routing. Never wait on the UI.
    private static final java.util.concurrent.Executor phoneWorker=
        java.util.concurrent.Executors.newSingleThreadExecutor();
    private static boolean watching,queryPending;
    private static volatile boolean cellular;
    private static int phoneEpoch;
    static void watchCalls(Context context){
        Context app=context.getApplicationContext();
        if(!watching){
            IntentFilter f=new IntentFilter(TelephonyManager.ACTION_PHONE_STATE_CHANGED);
            try{
                if(Build.VERSION.SDK_INT>=33)app.registerReceiver(callChanged,f,Context.RECEIVER_EXPORTED);
                else app.registerReceiver(callChanged,f);
                watching=true;
            }catch(RuntimeException e){android.util.Log.w("Mithaq","Call events unavailable");}
        }
        checkPhone(app);
    }
    private static void phoneState(boolean busy){
        cellular=busy;DhikrBubble.sync();
        Clock service=live;
        if(service!=null){
            if(busy)service.yieldToPhone();
            service.force();
        }else if(busy)Recital.hush();
        else Recital.revive();
    }
    private static final BroadcastReceiver callChanged=new BroadcastReceiver(){
        public void onReceive(Context c,Intent i){
            if(!TelephonyManager.ACTION_PHONE_STATE_CHANGED.equals(i.getAction()))return;
            // Protected system broadcast. Only read the state, never a number.
            String state=i.getStringExtra(TelephonyManager.EXTRA_STATE);
            ++phoneEpoch;
            if(TelephonyManager.EXTRA_STATE_RINGING.equals(state)||TelephonyManager.EXTRA_STATE_OFFHOOK.equals(state)){
                phoneState(true);
            }else if(TelephonyManager.EXTRA_STATE_IDLE.equals(state)){
                // Check the aggregate state before resuming on dual SIM phones.
                checkPhone(c);
            }
        }
    };
    /** Main thread only. Newer broadcasts invalidate older results. */
    @SuppressWarnings("deprecation")
    static void checkPhone(Context c){
        if(queryPending)return;
        if(!phoneGranted(c)){if(cellular)phoneState(false);return;}
        Context app=c.getApplicationContext();
        int epoch=phoneEpoch;
        queryPending=true;
        phoneWorker.execute(()->{
            boolean busy=false;
            try{
                TelephonyManager t=app.getSystemService(TelephonyManager.class);
                busy=t!=null&&t.getCallState()!=TelephonyManager.CALL_STATE_IDLE;
            }catch(RuntimeException ignored){}
            boolean result=busy;
            ui.post(()->{
                queryPending=false;
                if(epoch!=phoneEpoch){checkPhone(app);return;}
                if(result!=cellular)phoneState(result);
            });
        });
    }
    boolean phoneBusy;
    void yieldToPhone(){
        Adhan.stop();
        rememberCallTask();
        Recital.hush();
        if(!phoneBusy){
            phoneBusy=true;dropBanner();nm.cancel(NOTE_ID);nm.cancel(TASK_ID);
            if(Main.visible!=null)Main.visible.wake(false);
        }
    }
    public int onStartCommand(Intent i,int flags,int id){
        if(refused)return START_NOT_STICKY;
        String a=i==null?"":i.getAction();
        if("stop".equals(a)&&db.num("enabled")==1){
            /* Same rule as the in-app switch: stopping takes effect at midnight. */
            JSONObject f=db.json("future");if(!Store.day().equals(f.optString("day")))f=new JSONObject();
            set(f,"day",Store.day());set(f,"disable",true);db.put("future",f);
            Toast.makeText(this,"يتوقف التذكير منتصف الليل",Toast.LENGTH_LONG).show();
        }
        if("endAudio".equals(a))Recital.finish();
        if(db.num("enabled")!=1){stopSelf();return START_NOT_STICKY;}
        force();return START_STICKY;
    }
    public IBinder onBind(Intent i){return null;}
    BroadcastReceiver receiver=new BroadcastReceiver(){public void onReceive(Context c,Intent i){
        if(Intent.ACTION_TIME_CHANGED.equals(i.getAction())||Intent.ACTION_TIMEZONE_CHANGED.equals(i.getAction()))Wake.schedule(c);
        if(Intent.ACTION_SCREEN_OFF.equals(i.getAction())){dropBanner();nm.cancel(NOTE_ID);continuous=0;}
        // On unlock, let pulse recheck call state and the time window before opening Main.
        force();
    }};
    void force(){h.removeCallbacks(pulse);if(live==this)h.post(pulse);}
    void resolve(String what){
        if("q".equals(what)){qBank=0;db.put("qb",0);db.put("qflag",0);bankWall=System.currentTimeMillis();db.put("bankWall",bankWall);}
        if(due.equals(what)){due="";nm.cancel(TASK_ID);}
        force();
    }
    void snooze(){Recital.stop();suspend();}
    /** Puts the task away; a recitation paused for a call keeps its place. */
    void suspend(){
        due="";nm.cancel(TASK_ID);nm.cancel(NOTE_ID);dropBanner();if(live==this)foreground(!"idle".equals(Recital.play));
        if(Main.visible!=null)Main.visible.emit("refresh");
    }
    void flush(){
        if(used>0)db.add("ms",used);
        used=0;db.put("qb",qBank);db.put("db",dBank);db.put("bankWall",bankWall);flushAt=SystemClock.elapsedRealtime();
    }
    static boolean phoneGranted(Context c){
        return Build.VERSION.SDK_INT<31||c.checkSelfPermission(android.Manifest.permission.READ_PHONE_STATE)==android.content.pm.PackageManager.PERMISSION_GRANTED;
    }
    static boolean inCall(Context c){
        if(cellular)return true;
        int m=c.getSystemService(AudioManager.class).getMode();
        return m==AudioManager.MODE_IN_CALL||m==AudioManager.MODE_IN_COMMUNICATION||m==AudioManager.MODE_RINGTONE;
    }
    void rememberCallTask(){
        if(!due.isEmpty())db.put("resume",today+":"+due);
    }
    boolean inCar(){
        return (getResources().getConfiguration().uiMode&Configuration.UI_MODE_TYPE_MASK)==Configuration.UI_MODE_TYPE_CAR;
    }
    boolean window(JSONObject c,String k,int now,int a,int b){
        return c.optBoolean(k+"On",true)&&Rules.within(now,c.optInt(k+"B",a),c.optInt(k+"E",b))&&!db.json(k+":"+today).optBoolean("done");
    }
    final Runnable pulse=new Runnable(){public void run(){
        if(live!=Clock.this)return;
        long ms=SystemClock.elapsedRealtime(),delta=Math.max(ms-last,0),wall=System.currentTimeMillis();
        last=ms;
        checkPhone(Clock.this);
        boolean calling=inCall(Clock.this);
        if(calling)yieldToPhone();else{phoneBusy=false;Recital.revive();}
        if(!Store.day().equals(today)){
            today=Store.day();db.rollover();Wake.schedule(Clock.this);
            if(Main.visible!=null)Main.visible.emit("day");
        }
        if(db.num("enabled")!=1){stopNow(Clock.this);return;}
        JSONObject c=db.json("cfg");
        boolean active=power.isInteractive()&&!keyguard.isKeyguardLocked();
        boolean paused=calling||inCar()||db.num("hold")>wall||db.num("dial")>wall||db.num("drive")==1;
        if(wall>=SalatAlarm.nextAt)SalatAlarm.sync(Clock.this);
        boolean prayerScreen=active&&!paused&&SalatAlarm.hasScreen();
        boolean previouslyBlocked=blocked;blocked=paused;
        long qLim=60000L*Math.max(10,c.optInt("qMin",30)),dLim=60000L*Math.max(3,c.optInt("dMin",10));
        String mode=c.optString("mode","sum");
        if(wasActive)used+=delta;
        if(counting)continuous+=delta;
        if(!active)continuous=0;
        if(c.optBoolean("qOn",true)&&db.num("qflag")==0){
            if("session".equals(mode)&&!active)qBank=0;
            else if("wall".equals(mode))qBank=Rules.advance(qBank,bankWall>0?wall-bankWall:0,qLim,!previouslyBlocked&&!paused);
            else qBank=Rules.advance(qBank,delta,qLim,counting);
        }
        bankWall=wall;
        if(c.optBoolean("dOn",true))dBank=Rules.advance(dBank,delta,dLim,counting);
        if((active&&ms-flushAt>=15000)||active!=wasActive)flush();
        wasActive=active;counting=active&&!paused;
        int now=Store.minute();
        String next=Rules.task(paused,window(c,"am",now,420,660),window(c,"pm",now,960,1200),
           active||"q".equals(due),db.num("qflag")==1,qBank,qLim,continuous,60000L*c.optInt("grace",5),c.optBoolean("qOn",true));
        if(!next.equals(due)){
            due=next;DhikrBubble.sync();dropBanner();nm.cancel(NOTE_ID);nm.cancel(TASK_ID);foreground(!"idle".equals(Recital.play));
            if(!next.isEmpty()){
                /* Incoming and outgoing calls both resume the same task silently. */
                boolean resumed=(today+":"+next).equals(db.get("resume"));
                db.put("resume","");
                if("q".equals(next))db.put("qflag",1);else if(!resumed)db.add(next+"Due",1);
                signal(next,!resumed);
                if(resumed)repeatAt=ms+Math.max(10,c.optInt("ring",30))*1000L;
            }
            if(Main.visible!=null){Main.visible.wakeIfDue();Main.visible.emit("refresh");}
        }else if(!next.isEmpty()&&!"q".equals(next)&&ms>=repeatAt&&!db.json(next+":"+today).optBoolean("started")){
            ping(Clock.this,c);repeatAt=ms+Math.max(10,c.optInt("ring",30))*1000L;
        }
        /* The person is in the app now: take the banner off the top bar, keep the card in the list. */
        if(loud&&!due.isEmpty()&&Main.visible!=null)post(due,true);
        /* Return to an unfinished task; calls, driving and emergency holds clear due first. */
        if(prayerScreen||active&&!due.isEmpty())bringForward();
        if(!prayerScreen&&Adhan.player==null&&active&&!paused&&due.isEmpty()&&dBank>=dLim&&c.optBoolean("dOn",true)){
            dBank=0;db.put("db",0);showPeriodic(Clock.this,false);
        }
        long qWait=counting&&due.isEmpty()&&c.optBoolean("qOn",true)?Math.max(qLim-qBank,60000L*c.optInt("grace",5)-continuous):0;
        long dWait=counting&&due.isEmpty()&&c.optBoolean("dOn",true)?dLim-dBank:0;
        boolean ringing="am".equals(due)||"pm".equals(due);
        long clockNow=System.currentTimeMillis();
        boolean fast=prayerScreen||calling||active&&!due.isEmpty()||!"idle".equals(Recital.play);
        long wait=Rules.nextDelay(active,fast,qWait,dWait,ringing?repeatAt-ms:0,
            SalatAlarm.nextAt-clockNow,db.num("dial")-clockNow,db.num("hold")-clockNow,60000L-clockNow%60000L,
            active?flushAt+15000-ms:0);
        h.postDelayed(this,wait);
    }};
    /** Quiet: only in the notification list. A group that leaves alerting to a summary we never post does not drop down. */
    void post(String k,boolean quiet){
        boolean q="q".equals(k);
        String title=q?"حان وقت القرآن":"أذكار "+(k.equals("am")?"الصباح":"المساء");
        String desc=q?"اقرأ وردك من آخر صفحة وصلت إليها":"افتح العدّاد لإكمال وردك";
        Notification.Builder b=card(this,TASK,title,desc).setOngoing(true).setCategory(Notification.CATEGORY_ALARM).setVisibility(Notification.VISIBILITY_PRIVATE);
        boolean locked=!power.isInteractive()||keyguard.isKeyguardLocked();
        if(!q&&locked&&(Build.VERSION.SDK_INT<34||nm.canUseFullScreenIntent()))b.setFullScreenIntent(open(this),true);
        if(quiet)b.setGroup("open").setGroupAlertBehavior(Notification.GROUP_ALERT_SUMMARY);
        loud=!quiet;
        try{nm.notify(TASK_ID,b.build());}catch(Exception e){android.util.Log.w("Mithaq","Task notification refused: "+e);}
    }
    void signal(String k,boolean first){
        if(inCall(this)){yieldToPhone();force();return;}
        boolean q="q".equals(k);post(k,Main.visible!=null);
        if(first){if(q||!db.json(k+":"+today).optBoolean("started"))ping(this,db.json("cfg"));repeatAt=SystemClock.elapsedRealtime()+1000L*db.json("cfg").optInt("ring",30);}
        bringForward();
    }
    void bringForward(){
        long now=SystemClock.elapsedRealtime();
        if(Main.visible==null&&!inCall(this)&&(lastLaunch==0||now-lastLaunch>=3000)&&Settings.canDrawOverlays(this)){
            lastLaunch=now;
            try{startActivity(Main.launch(this));}catch(Exception ignored){}
        }
    }
    static void buzz(Context c,int ms){
        try{c.getSystemService(Vibrator.class).vibrate(VibrationEffect.createOneShot(Math.min(500,Math.max(1,ms)),VibrationEffect.DEFAULT_AMPLITUDE));}catch(Exception ignored){}
    }
    static void ping(Context c,JSONObject cfg){
        if(inCall(c)||Adhan.player!=null)return;
        if(cfg.optBoolean("vib",true))buzz(c,125);
        if(cfg.optBoolean("sound",true)){
            try{final ToneGenerator t=new ToneGenerator(AudioManager.STREAM_NOTIFICATION,66);t.startTone(ToneGenerator.TONE_PROP_BEEP,260);ui.postDelayed(t::release,450);}catch(Exception ignored){}
        }
    }
    static void dropBanner(){if(clean!=null){ui.removeCallbacks(clean);clean.run();clean=null;}}

    static JSONObject pick(Store db,boolean demo){
        JSONArray a=db.json("az").optJSONArray("d");if(a==null)return null;
        HashMap<String,JSONObject> by=new HashMap<>();ArrayList<String> deck=new ArrayList<>();
        for(int i=0;i<a.length();i++){JSONObject o=a.optJSONObject(i);if(o!=null&&o.optBoolean("on",true))by.put(o.optString("id"),o);}
        if(by.isEmpty())return null;
        if(demo)return by.containsKey("d0")?by.get("d0"):by.values().iterator().next();
        if(by.containsKey("d1")&&(by.size()==1||db.num("sinceSalat")>=4)){db.put("sinceSalat",0);return by.get("d1");}
        JSONArray old=Store.array(db.get("deck"));
        for(int i=0;i<old.length();i++)if(by.containsKey(old.optString(i)))deck.add(old.optString(i));
        if(deck.isEmpty()){deck.addAll(by.keySet());deck.remove("d1");Collections.shuffle(deck);
            if(deck.size()>1&&deck.get(0).equals(db.get("lastId")))Collections.swap(deck,0,1);}
        String id=deck.remove(0);db.put("lastId",id);db.put("deck",new JSONArray(deck));db.put("sinceSalat",db.num("sinceSalat")+1);
        return by.get(id);
    }
    static void showPeriodic(Context context,boolean demo){
        if(inCall(context))return;
        Context c=context.getApplicationContext();Store db=new Store(c);channels(c);dropBanner();
        JSONObject az=pick(db,demo);if(az==null){if(demo)Toast.makeText(c,"فعّل ذكرًا دوريًا أولًا",Toast.LENGTH_LONG).show();return;}
        JSONObject cfg=db.json("cfg");String t=az.optString("text");
        final String receipt=UUID.randomUUID().toString();
        set(az,"receipt",receipt);set(az,"demo",demo);
        if(!demo)db.add("shown",1);
        ping(c,cfg);
        if(cfg.optBoolean("popup",true)&&Settings.canDrawOverlays(c)){
            try{
                WindowManager wm=c.getSystemService(WindowManager.class);
                float dp=c.getResources().getDisplayMetrics().density;
                int u=(int)(18*dp);
                LinearLayout box=new LinearLayout(c);box.setOrientation(LinearLayout.VERTICAL);box.setGravity(Gravity.CENTER_HORIZONTAL);box.setPadding(u,u,u,u);
                GradientDrawable bg=new GradientDrawable();bg.setColor(0xff003831);bg.setStroke((int)(1.5*dp),0xffc7ab78);bg.setCornerRadius(u);box.setBackground(bg);
                String[] parts={demo?"ميثاق  •  تجربة":"ميثاق  ✦  "+az.optString("title"),t,"لمسة للتفاصيل  •  اضغط مطوّلًا للإنجاز"};
                for(int j=0;j<3;j++){
                    TextView v=new TextView(c);v.setText(parts[j]);v.setTextSize(j==1?23:14);v.setGravity(Gravity.CENTER);
                    v.setTextColor(j==1?Color.WHITE:0xffe6caaa);v.setPadding(0,j==1?u/2:0,0,j==1?u/2:0);
                    if(j==1){v.setTypeface(Typeface.createFromAsset(c.getAssets(),"amiri.ttf"));v.setMaxLines(6);v.setEllipsize(android.text.TextUtils.TruncateAt.END);}
                    box.addView(v);
                }
                if(!demo&&!db.json(DhikrLedger.SESSION).has("title")){
                    TextView more=new TextView(c);more.setText("قرأتُ وأتابع");more.setGravity(Gravity.CENTER);
                    more.setTextSize(17);more.setTextColor(0xff003831);more.setPadding(u,u/2,u,u/2);
                    GradientDrawable pill=new GradientDrawable();pill.setCornerRadius(u);pill.setColor(0xffe6caaa);more.setBackground(pill);
                    more.setOnClickListener(v->{if(DhikrBubble.launch(c,az))dropBanner();else box.performClick();});
                    box.addView(more);
                }
                box.setOnClickListener(v->{db.put("openDetail",az);dropBanner();try{c.startActivity(Main.launch(c));}catch(Exception ignored){}});
                box.setOnLongClickListener(v->{if(!demo)ack(db,az);if(cfg.optBoolean("vib",true))buzz(c,65);dropBanner();return true;});
                WindowManager.LayoutParams lp=new WindowManager.LayoutParams(Math.min((int)(398*dp),(int)(c.getResources().getDisplayMetrics().widthPixels*.9)),WindowManager.LayoutParams.WRAP_CONTENT,
                  WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE|WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL,PixelFormat.TRANSLUCENT);
                lp.gravity=Gravity.CENTER;wm.addView(box,lp);
                clean=()->{try{wm.removeView(box);}catch(Exception ignored){}};ui.postDelayed(clean,10000);return;
            }catch(Exception ignored){}
        }
        db.put("notice",az);
        PendingIntent pi=PendingIntent.getActivity(c,5,Main.launch(c).setAction("sy.mithaq.DETAIL"),FLAGS);
        PendingIntent done=PendingIntent.getBroadcast(c,6,new Intent(c,Done.class).putExtra("r",receipt),FLAGS);
        Notification.Builder b=card(c,NOTE,az.optString("title"),t).setContentIntent(pi).setAutoCancel(true).setTimeoutAfter(10000)
            .addAction(new Notification.Action.Builder(R.drawable.small,"أتممت الذكر",done).build());
        if(!demo)b.addAction(new Notification.Action.Builder(R.drawable.small,"متابعة الذكر",pi).build());
        try{c.getSystemService(NotificationManager.class).notify(NOTE_ID,b.build());}catch(Exception ignored){}
    }
    static void ack(Store db,JSONObject az){
        String id=az.optString("receipt");if(id.isEmpty()||id.equals(db.get("acked"))||az.optBoolean("demo"))return;
        synchronized(Store.class){
            if(!db.current()||id.equals(db.get("acked")))return;
            String key="native:"+Store.day();JSONObject n=db.json(key);
            DhikrLedger.add(n,"receipts",az.optString("title"));
            db.p.edit().putString("acked",id).putString("lastDhikr",az.toString()).putString(key,n.toString()).apply();
            DhikrBubble.changed();
        }
    }
    public static class Done extends BroadcastReceiver{
        public void onReceive(Context c,Intent i){
            Store db=new Store(c);JSONObject a=db.json("notice");
            if(a.optString("receipt").equals(i.getStringExtra("r")))ack(db,a);
            c.getSystemService(NotificationManager.class).cancel(NOTE_ID);
        }
    }
    public void onDestroy(){
        if(refused){super.onDestroy();return;} /* nothing was loaded, so nothing may be saved */
        live=null;Adhan.stop();due="";blocked=false;flush();h.removeCallbacksAndMessages(null);snooze();
        try{unregisterReceiver(receiver);}catch(Exception ignored){}
        super.onDestroy();
    }
}
