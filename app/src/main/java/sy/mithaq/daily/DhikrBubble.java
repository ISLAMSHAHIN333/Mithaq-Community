package sy.mithaq.daily;

import android.app.*;
import android.content.*;
import android.content.pm.ServiceInfo;
import android.content.res.Configuration;
import android.graphics.*;
import android.graphics.drawable.GradientDrawable;
import android.os.*;
import android.provider.Settings;
import android.util.TypedValue;
import android.view.*;
import android.widget.*;
import org.json.JSONObject;

/** User-started counter. The overlay never takes keyboard focus. */
public final class DhikrBubble extends Service {
    static volatile DhikrBubble live;
    private static final int ID=26, GREEN=0xff003831, GOLD=0xffdfbf82;
    private final Handler ui=new Handler(Looper.getMainLooper());
    private Store db;
    private WindowManager wm;
    private WindowManager.LayoutParams lp,trashLp;
    private FrameLayout root;
    private TextView circle,trash,detailNumber;
    private int width,height,size,alpha,fx,fy,slop;
    private boolean vibrate,expanded,dragging,ending,registered;
    boolean keys;
    private long count;
    private float downX,downY;
    private int startX,startY;
    private String label;

    static boolean launch(Context c,JSONObject item){
        if(!Settings.canDrawOverlays(c)){say(c,"فعّل الظهور فوق التطبيقات أولًا");return false;}
        if(item.has("title")&&new Store(c).json(DhikrLedger.SESSION).has("title")){
            say(c,"لديك جلسة محفوظة. استأنفها أو أنهِها أولًا.");return false;
        }
        try{
            c.startForegroundService(new Intent(c,DhikrBubble.class).putExtra("item",item.toString()));
            return true;
        }catch(RuntimeException x){say(c,"افتح ميثاق لبدء الذكر المستمر");return false;}
    }
    static void say(Context c,String s){Toast.makeText(c,s,Toast.LENGTH_SHORT).show();}
    static void sync(){DhikrBubble b=live;if(b!=null)b.refresh();}
    static void close(Context c,boolean end){
        if(live!=null)live.finish(end);
        else if(end){DhikrLedger.end(new Store(c),Store.day());changed();}
    }
    static void changed(){if(Main.visible!=null)Main.visible.emit("refresh");}
    @Override public IBinder onBind(Intent intent){return null;}
    private final BroadcastReceiver screen=new BroadcastReceiver(){
        public void onReceive(Context c,Intent i){
            if(Intent.ACTION_SCREEN_OFF.equals(i.getAction()))hide();
            else {Clock.checkPhone(c);refresh();}
        }
    };
    @Override public void onCreate(){
        super.onCreate();db=new Store(this);wm=getSystemService(WindowManager.class);
        slop=ViewConfiguration.get(this).getScaledTouchSlop();
        IntentFilter f=new IntentFilter(Intent.ACTION_SCREEN_ON);f.addAction(Intent.ACTION_SCREEN_OFF);f.addAction(Intent.ACTION_USER_PRESENT);
        if(Build.VERSION.SDK_INT>=33)registerReceiver(screen,f,Context.RECEIVER_NOT_EXPORTED);
        else registerReceiver(screen,f);
        registered=true;
    }
    private Notification notice(){
        Clock.channels(this);
        Notification.Builder b=Clock.card(this,Clock.RUN,"الذّكر المستمر","المس الفقاعة للعدّ أو اسحبها إلى × للإنهاء")
            .setOngoing(true).setOnlyAlertOnce(true);
        for(String a:new String[]{"pause","end"}){
            PendingIntent p=PendingIntent.getService(this,ID,new Intent(this,DhikrBubble.class).setAction(a),Clock.FLAGS);
            b.addAction(new Notification.Action.Builder(R.drawable.small,"end".equals(a)?"إنهاء":"حفظ وإخفاء",p).build());
        }
        return b.build();
    }
    @Override public int onStartCommand(Intent intent,int flags,int id){
        if(intent==null||intent.getAction()!=null){finish(intent!=null&&"end".equals(intent.getAction()));return START_NOT_STICKY;}
        try{
            if(Build.VERSION.SDK_INT>=34)startForeground(ID,notice(),ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE);
            else startForeground(ID,notice());
        }catch(RuntimeException x){say(this,"تعذّر تشغيل الفقاعة. جرّب من داخل ميثاق.");finish(false);return START_NOT_STICKY;}
        ending=false;
        JSONObject item=Store.obj(intent.getStringExtra("item"));
        if(!Settings.canDrawOverlays(this)||!db.current()){finish(false);return START_NOT_STICKY;}
        if(item.has("title")&&!DhikrLedger.begin(db,item,Store.day()))say(this,"تعذّر بدء جلسة جديدة");
        JSONObject s=db.json(DhikrLedger.SESSION);
        if(!s.has("title")){finish(false);return START_NOT_STICKY;}
        label=s.optString("text");count=s.optLong("count");
        fx=readFraction("bubbleX",9600);fy=readFraction("bubbleY",3500);
        live=this;Clock.watchCalls(this);options();changed();
        return START_NOT_STICKY;
    }
    private int readFraction(String key,int def){
        return db.get(key).isEmpty()?def:DhikrLedger.clamp((int)db.num(key),10000);
    }
    void options(){
        JSONObject opts=db.json(DhikrLedger.OPTIONS);
        size=opts.optInt("size",30);alpha=Math.min(100,Math.max(40,opts.optInt("opacity",96)));
        vibrate=opts.optBoolean("vib",true);keys=opts.optBoolean("keys",true);
        hide();refresh();
    }
    boolean allowed(){
        long now=System.currentTimeMillis();Main a=Main.visible;
        return !ending&&db.current()&&getSystemService(PowerManager.class).isInteractive()
            &&!getSystemService(KeyguardManager.class).isKeyguardLocked()&&!Clock.inCall(this)
            &&Adhan.player==null&&!SalatAlarm.hasScreen()&&Clock.due.isEmpty()&&!Clock.blocked
            &&db.num("drive")==0&&db.num("dial")<=now&&db.num("hold")<=now&&(a==null||!a.volume);
    }
    boolean attached(){return root!=null&&root.isAttachedToWindow();}
    private final Runnable heartbeat=this::refresh;
    private void refresh(){
        ui.removeCallbacks(heartbeat);
        if(ending||live!=this)return;
        if(!Settings.canDrawOverlays(this)||!db.current()){finish(false);return;}
        boolean on=getSystemService(PowerManager.class).isInteractive();
        if(!allowed())hide();
        else if(root==null){
            try{show();}catch(RuntimeException e){say(this,"تعذّر عرض الفقاعة. حُفظت الجلسة.");finish(false);return;}
        }
        if(on)ui.postDelayed(heartbeat,1000);
    }
    private void remove(View v){if(v!=null)try{wm.removeViewImmediate(v);}catch(RuntimeException ignored){}}
    private void hide(){
        dragging=false;expanded=false;removeTrash();
        if(root!=null){
            DhikrKeys.update(false);if(Main.visible!=null)Main.visible.bubbleButtons.cancel();
            remove(root);root=null;circle=null;detailNumber=null;
        }
    }
    @Override public void onConfigurationChanged(Configuration c){super.onConfigurationChanged(c);hide();refresh();}
    private void finish(boolean end){
        if(ending)return;
        ending=true;ui.removeCallbacks(heartbeat);hide();
        if(live==this)live=null;
        if(end)DhikrLedger.end(db,Store.day());
        stopForeground(STOP_FOREGROUND_REMOVE);stopSelf();changed();
    }
    @Override public void onDestroy(){
        ending=true;ui.removeCallbacksAndMessages(null);hide();
        if(registered)unregisterReceiver(screen);
        if(live==this){live=null;changed();}super.onDestroy();
    }
    private int dp(int d){return Math.round(getResources().getDisplayMetrics().density*d);}
    private GradientDrawable shape(int color,int radius){
        GradientDrawable g=new GradientDrawable();g.setColor(color);g.setStroke(dp(1),GOLD);
        if(radius==0)g.setShape(GradientDrawable.OVAL);else g.setCornerRadius(dp(radius));return g;
    }
    private TextView text(String s,int font,int color){
        TextView v=new TextView(this);v.setGravity(Gravity.CENTER);v.setTextColor(color);v.setText(s);
        v.setTextSize(TypedValue.COMPLEX_UNIT_DIP,font);v.setIncludeFontPadding(false);
        v.setLayoutDirection(View.LAYOUT_DIRECTION_RTL);return v;
    }
    private WindowManager.LayoutParams params(int w,int h){
        WindowManager.LayoutParams p=new WindowManager.LayoutParams(w,h,WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE|WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL,PixelFormat.TRANSLUCENT);
        p.gravity=Gravity.TOP|Gravity.LEFT;return p;
    }
    private void show(){
        Point bounds=new Point();wm.getDefaultDisplay().getSize(bounds);
        width=bounds.x;height=bounds.y;
        root=new FrameLayout(this);root.setClipChildren(false);
        lp=params(1,1);collapsed();wm.addView(root,lp);
        DhikrKeys.update(keys);
    }
    private void place(){
        lp.x=Math.round(Math.max(0,width-lp.width)*fx/10000f);lp.y=Math.round(Math.max(0,height-lp.height)*fy/10000f);
        if(attached())wm.updateViewLayout(root,lp);
    }
    private String number(){
        String s=Long.toString(count);StringBuilder out=new StringBuilder();
        for(int i=0;i<s.length();i++)out.append((char)('٠'+s.charAt(i)-'0'));
        return out.toString();
    }
    private void collapsed(){
        expanded=false;detailNumber=null;root.removeAllViews();
        circle=text(number(),15,Color.WHITE);circle.setBackground(shape(GREEN,0));circle.setSingleLine(true);
        circle.setTypeface(Typeface.DEFAULT_BOLD);circle.setAutoSizeTextTypeUniformWithConfiguration(9,16,1,TypedValue.COMPLEX_UNIT_DIP);
        circle.setPadding(dp(2),0,dp(2),0);circle.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO);
        root.addView(circle,new FrameLayout.LayoutParams(1,1,Gravity.CENTER));
        root.setContentDescription("الذكر المستمر "+number());root.setOnClickListener(v->expand());root.setOnTouchListener(this::touch);
        lp.alpha=alpha/100f;resize();
    }
    private void resize(){
        int d=dp(DhikrLedger.size(size,count));ViewGroup.LayoutParams p=circle.getLayoutParams();
        p.width=p.height=d;circle.setLayoutParams(p);
        lp.width=lp.height=Math.max(dp(48),d+dp(8));place();
    }
    private TextView action(String s,Runnable work){
        TextView t=text(s,15,GOLD);t.setMinHeight(dp(44));t.setOnClickListener(v->work.run());return t;
    }
    private void expand(){
        if(!allowed())return;
        expanded=true;root.removeAllViews();root.setOnTouchListener(null);root.setOnClickListener(null);
        root.setClickable(false);root.setContentDescription(null);
        LinearLayout box=new LinearLayout(this);box.setOrientation(LinearLayout.VERTICAL);box.setGravity(Gravity.CENTER);
        box.setBackground(shape(GREEN,18));box.setPadding(dp(10),dp(8),dp(10),dp(8));box.setLayoutDirection(View.LAYOUT_DIRECTION_RTL);
        ScrollView scroll=new ScrollView(this);TextView word=text(label,19,Color.WHITE);
        word.setPadding(dp(6),dp(6),dp(6),dp(6));scroll.addView(word);
        box.addView(scroll,new LinearLayout.LayoutParams(-1,0,1));
        detailNumber=action("عدّة   +١   ·   "+number(),this::hit);detailNumber.setBackground(shape(0xff10594b,14));box.addView(detailNumber,new LinearLayout.LayoutParams(-1,-2));
        LinearLayout row=new LinearLayout(this);
        for(TextView t:new TextView[]{action("تصغير",this::collapsed),action("حفظ وإخفاء",()->finish(false)),action("إنهاء",()->finish(true))})
            row.addView(t,new LinearLayout.LayoutParams(0,-2,1));
        box.addView(row,new LinearLayout.LayoutParams(-1,-2));root.addView(box);
        lp.width=Math.min(width,dp(306));lp.height=Math.min(height,dp(223));lp.alpha=1;place();
    }
    void hit(){
        if(!attached()||!allowed())return;
        long n=DhikrLedger.count(db,Store.day());if(n<0){finish(false);return;}
        if(n==count)return;
        int oldSize=DhikrLedger.size(size,count);count=n;
        if(vibrate)Clock.buzz(this,24);
        if(expanded)detailNumber.setText("عدّة   +١   ·   "+number());
        else{
            circle.setText(number());root.setContentDescription("الذكر المستمر "+number());
            if(oldSize!=DhikrLedger.size(size,n)&&!dragging)resize();
            circle.animate().cancel();circle.setScaleX(1.14f);circle.setScaleY(1.14f);
            circle.animate().scaleX(1f).scaleY(1f).setDuration(175).start();
        }
    }
    private void removeTrash(){remove(trash);trash=null;}
    private boolean overTrash(){
        return Math.hypot(lp.x+lp.width/2f-width/2f,lp.y+lp.height/2f-(height-dp(57)))<dp(50);
    }
    private void moveTo(float x,float y){
        lp.x=DhikrLedger.clamp(startX+Math.round(x-downX),width-lp.width);
        lp.y=DhikrLedger.clamp(startY+Math.round(y-downY),height-lp.height);
    }
    private boolean touch(View v,MotionEvent e){
        float x=e.getRawX(),y=e.getRawY();
        switch(e.getActionMasked()){
            case MotionEvent.ACTION_DOWN:
                downX=x;downY=y;startX=lp.x;startY=lp.y;dragging=false;return true;
            case MotionEvent.ACTION_MOVE:
                if(!dragging&&Math.hypot(x-downX,y-downY)>slop){
                    dragging=true;trash=text("×",30,Color.WHITE);trash.setContentDescription("اسحب هنا لإنهاء الذكر");
                    trashLp=params(dp(56),dp(56));trashLp.flags|=WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE;
                    trashLp.x=(width-dp(56))/2;trashLp.y=height-dp(85);
                    try{wm.addView(trash,trashLp);}catch(RuntimeException ignored){trash=null;}
                }
                if(dragging){
                    moveTo(x,y);
                    wm.updateViewLayout(root,lp);
                    if(trash!=null)trash.setBackground(shape(overTrash()?0xffaa3333:GREEN,0));
                }return true;
            case MotionEvent.ACTION_UP:
                // The last MOVE can be coalesced or missing under load. UP has
                // the actual drop point even when a frame was skipped.
                if(!dragging&&Math.hypot(x-downX,y-downY)<=slop){v.performClick();return true;}
                moveTo(x,y);
                dragging=false;
                if(trash!=null&&overTrash()){finish(true);return true;}
                removeTrash();
                fx=Math.round(lp.x*10000f/Math.max(1,width-lp.width));fy=Math.round(lp.y*10000f/Math.max(1,height-lp.height));
                db.put("bubbleX",fx);db.put("bubbleY",fy);resize();return true;
            case MotionEvent.ACTION_CANCEL:dragging=false;removeTrash();place();return true;
            default:return true;
        }
    }
}
