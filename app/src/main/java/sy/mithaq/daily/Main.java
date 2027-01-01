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
import android.view.*;
import android.widget.*;
import java.util.*;
import java.io.*;
import java.nio.charset.StandardCharsets;
import org.json.*;
import static sy.mithaq.daily.Store.set;

import android.webkit.*;
import android.net.Uri;
import android.content.pm.PackageManager;
public class Main extends Activity {
    static volatile Main visible;
    volatile long permissionsUntil;
    WebView w; Store db; boolean volume,couldAsk=true; String doc="";
    static Intent launch(Context c){return new Intent(c,Main.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK|Intent.FLAG_ACTIVITY_CLEAR_TOP|Intent.FLAG_ACTIVITY_SINGLE_TOP);}
    void emit(String action){
        runOnUiThread(()->{if(w!=null)w.evaluateJavascript("window.nativeEvent&&window.nativeEvent("+JSONObject.quote(action)+")",null);});
    }
    void wake(boolean on){
        if(Build.VERSION.SDK_INT>=27){setShowWhenLocked(on);setTurnScreenOn(on);}
        else if(on)getWindow().addFlags(WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED|WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON);
        else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED|WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON);
    }
    // WebView can stall in HWUI's draw_gl fence on severely overloaded renderers.
    // Observe actual frame times rather than matching a particular device model.
    Window.OnFrameMetricsAvailableListener frameWatch;
    long lastStall;
    // A cold WebView can block HWUI before it produces even one measurable frame.
    // Keep the first paint off draw_gl on small surfaces. Limit this bitmap to 16 MiB.
    boolean startupLayer;
    void firstPaint(){
        android.util.DisplayMetrics m=getResources().getDisplayMetrics();
        long pixels=(long)m.widthPixels*m.heightPixels;
        if(pixels<=0||pixels>4_000_000L)return;
        startupLayer=true;
        w.setLayerType(View.LAYER_TYPE_SOFTWARE,null);
    }
    void finishPaint(){
        if(w==null||!startupLayer||isDestroyed()||visible!=this)return;
        ActivityManager manager=getSystemService(ActivityManager.class);
        if(manager.isLowRamDevice()||Runtime.getRuntime().availableProcessors()<=4)return;
        if(Adhan.player!=null||SalatAlarm.hasScreen()||Clock.inCall(this)){
            w.postDelayed(this::finishPaint,2500);return;
        }
        startupLayer=false;
        w.setLayerType(View.LAYER_TYPE_NONE,null);
        watchDrawing();
    }
    void watchDrawing(){
        if(startupLayer||w==null||isDestroyed()||!w.isHardwareAccelerated()||frameWatch!=null)return;
        frameWatch=(window,metrics,dropped)->{
            if(frameWatch==null||w==null||visible!=this||isDestroyed())return;
            if(metrics.getMetric(FrameMetrics.TOTAL_DURATION)<500_000_000L)return;
            long now=SystemClock.uptimeMillis(),prior=lastStall;lastStall=now;
            if(prior==0||now-prior>30000)return;
            // Bound the extra bitmap to roughly 16 MiB. This setting belongs to
            // this view only; a new activity starts with acceleration again.
            long area=(long)w.getWidth()*w.getHeight();
            if(area>0&&area<=4_000_000L&&w.getLayerType()==View.LAYER_TYPE_NONE){
                w.setLayerType(View.LAYER_TYPE_SOFTWARE,null);
                android.util.Log.i("Mithaq","Slow frames: switched this WebView to software drawing");
            }
            stopWatching();
        };
        try{getWindow().addOnFrameMetricsAvailableListener(frameWatch,new Handler(Looper.getMainLooper()));}
        catch(IllegalStateException ignored){frameWatch=null;}
    }
    void stopWatching(){
        if(frameWatch==null)return;
        try{getWindow().removeOnFrameMetricsAvailableListener(frameWatch);}
        catch(IllegalArgumentException|IllegalStateException ignored){}
        frameWatch=null;
    }
    void wakeIfDue(){wake(("am".equals(Clock.due)||"pm".equals(Clock.due))&&!Clock.inCall(this));}
    public void onCreate(Bundle b){
        super.onCreate(b);
        db=new Store(this);db.rollover();readNotice(getIntent());Recital.init(this);wakeIfDue();
        w=new WebView(this);firstPaint();w.setBackgroundColor(0xff002d29);
        FrameLayout root=new FrameLayout(this);root.setBackgroundColor(0xff002d29);root.addView(w);
        if(Build.VERSION.SDK_INT>=30){
            getWindow().setDecorFitsSystemWindows(false);
            root.setOnApplyWindowInsetsListener((v,in)->{
                android.graphics.Insets a=in.getInsets(WindowInsets.Type.systemBars()|WindowInsets.Type.displayCutout()|WindowInsets.Type.ime());
                v.setPadding(a.left,a.top,a.right,a.bottom);return WindowInsets.CONSUMED;
            });
        }
        setContentView(root);
        w.post(this::watchDrawing);
        WebSettings s=w.getSettings();
        s.setJavaScriptEnabled(true);s.setAllowFileAccess(false);s.setAllowContentAccess(false);
        s.setAllowUniversalAccessFromFileURLs(false);s.setAllowFileAccessFromFileURLs(false);
        s.setBlockNetworkLoads(true);s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);s.setTextZoom(100);
        w.setWebViewClient(new WebViewClient(){
            public boolean shouldOverrideUrlLoading(WebView v,WebResourceRequest r){return true;}
            public WebResourceResponse shouldInterceptRequest(WebView v,WebResourceRequest r){
                String u=r.getUrl().toString();
                if(u.startsWith("file:///android_asset/")&&!u.contains(".."))return null;
                return new WebResourceResponse("text/plain","UTF-8",new ByteArrayInputStream(new byte[0]));
            }
            public boolean onRenderProcessGone(WebView v,RenderProcessGoneDetail d){root.removeView(v);w=null;v.destroy();recreate();return true;}
        });
        w.setWebChromeClient(new WebChromeClient(){
            public boolean onConsoleMessage(ConsoleMessage m){
                if(m.messageLevel()==ConsoleMessage.MessageLevel.ERROR)android.util.Log.w("Mithaq","Web error line "+m.lineNumber()+" "+m.message().substring(0,Math.min(m.message().length(),100)));return true;}
        });
        w.addJavascriptInterface(new Bridge(),"Device");w.loadUrl("file:///android_asset/index.html");
    }
    void readNotice(Intent i){
        if(SalatAlarm.OPEN.equals(i.getAction())){
            String target=i.getStringExtra("salat");
            if(target!=null&&target.matches("times|[0-9]{4}-[0-9]{2}-[0-9]{2}_(fajr|dhuhr|asr|maghrib|isha|duha)"))db.put("openSalat",target);
            i.setAction(null);
        }
        if("sy.mithaq.DETAIL".equals(i.getAction())&&!db.get("notice").isEmpty()){
            db.put("openDetail",db.get("notice"));i.setAction(null);
        }
    }
    public void onNewIntent(Intent i){super.onNewIntent(i);setIntent(i);readNotice(i);wakeIfDue();emit("refresh");}
    public void onResume(){
        super.onResume();Clock.checkPhone(this);permissionsUntil=0;visible=this;db.rollover();db.put("dial",0); /* back in the app: the call window is over */
        if(db.num("enabled")==1){Clock.begin(this);SalatAlarm.sync(this);}
        if(w!=null){w.onResume();emit("refresh");if(startupLayer)w.postDelayed(this::finishPaint,3500);}
    }
    final VolumeControls bubbleButtons=new VolumeControls();
    public void onPause(){bubbleButtons.cancel();if(visible==this)visible=null;DhikrBubble.sync();if(w!=null)w.onPause();super.onPause();}
    public void onDestroy(){stopWatching();if(w!=null){w.removeJavascriptInterface("Device");w.destroy();w=null;}super.onDestroy();}
    public void onBackPressed(){emit("back");}
    boolean mutingAdhan;
    public boolean dispatchKeyEvent(KeyEvent e){
        if(e.getKeyCode()==KeyEvent.KEYCODE_VOLUME_DOWN&&mutingAdhan){
            if(e.getAction()==KeyEvent.ACTION_UP){mutingAdhan=false;return true;}
            if(e.getRepeatCount()>0)return true;
            mutingAdhan=false;
        }
        if(Adhan.player!=null&&e.getKeyCode()==KeyEvent.KEYCODE_VOLUME_DOWN&&!Clock.inCall(this)){
            if(e.getAction()==KeyEvent.ACTION_DOWN){mutingAdhan=true;Adhan.stop();}
            return true;
        }
        if(bubbleButtons.handle(e))return true;
        if(volume&&Adhan.player==null&&!SalatAlarm.hasScreen()&&(e.getKeyCode()==KeyEvent.KEYCODE_VOLUME_UP||e.getKeyCode()==KeyEvent.KEYCODE_VOLUME_DOWN)&&!Clock.inCall(this)){
            if(e.getAction()==0&&e.getRepeatCount()==0)emit("volume");return true;
        }
        return super.dispatchKeyEvent(e);
    }
    void toast(String msg){runOnUiThread(()->Toast.makeText(this,msg,Toast.LENGTH_SHORT).show());}
    /** After repeated refusals Android answers "denied" without showing its dialog; then only the settings page can help. */
    public void onRequestPermissionsResult(int request,String[] names,int[] results){
        super.onRequestPermissionsResult(request,names,results);
        permissionsUntil=0;emit("refresh");
        if(request==9){
            Clock.checkPhone(this);
            if(Clock.live!=null)Clock.live.force();
            if(!Clock.phoneGranted(this))toast("قد لا يتوقف الورد عند الرنين الصامت حتى الردّ");
            return;
        }
        if(request==8){if(results.length>0&&results[0]==PackageManager.PERMISSION_GRANTED)locate();else found(null,"denied");return;}
        if(request!=7||results.length==0||results[0]==PackageManager.PERMISSION_GRANTED)return;
        if(!couldAsk&&!shouldShowRequestPermissionRationale(names[0]))settings(new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE,getPackageName()));
    }
    void found(android.location.Location at,String error){
        JSONObject x=new JSONObject();
        if(at==null)set(x,"error",error);
        else{set(x,"lat",Math.round(at.getLatitude()*100)/100.0);set(x,"lon",Math.round(at.getLongitude()*100)/100.0);}
        db.put("located",x);emit("located");
    }
    /** One approximate reading for the prayer times. Nothing keeps running afterwards. */
    void locate(){
        String need="android.permission.ACCESS_COARSE_LOCATION";
        if(checkSelfPermission(need)!=PackageManager.PERMISSION_GRANTED){requestPermissions(new String[]{need},8);return;}
        final android.location.LocationManager m=getSystemService(android.location.LocationManager.class);
        final Handler h=new Handler(Looper.getMainLooper());final boolean[] over={false};
        final android.location.LocationListener[] all=new android.location.LocationListener[1];
        final Runnable late=()->{if(over[0])return;over[0]=true;m.removeUpdates(all[0]);found(null,"none");};
        /* Every method is written out: before Android 11 the system calls them and the interface has no defaults. */
        all[0]=new android.location.LocationListener(){
            public void onLocationChanged(android.location.Location at){if(over[0]||at==null)return;over[0]=true;h.removeCallbacks(late);m.removeUpdates(this);found(at,"");}
            public void onStatusChanged(String p,int s,Bundle b){} public void onProviderEnabled(String p){} public void onProviderDisabled(String p){}
        };
        int asked=0;
        /* Before Android 12 the approximate permission does not open the GPS provider; it refuses with a SecurityException. */
        for(String p:new String[]{"fused","network","gps"})try{
            if(!m.isProviderEnabled(p))continue;
            android.location.Location old=m.getLastKnownLocation(p);
            if(old!=null&&SystemClock.elapsedRealtimeNanos()-old.getElapsedRealtimeNanos()<3600_000_000_000L){over[0]=true;m.removeUpdates(all[0]);found(old,"");return;}
            m.requestLocationUpdates(p,0,0,all[0],Looper.getMainLooper());asked++;
        }catch(SecurityException|IllegalArgumentException ignored){}
        if(asked==0){boolean on=Build.VERSION.SDK_INT<28||m.isLocationEnabled();found(null,on?"none":"off");return;}
        h.postDelayed(late,25000);
    }
    void permission(String kind){
        Intent i; Uri uri=Uri.parse("package:"+getPackageName());
        switch(kind){
            case "phone":
                if(Build.VERSION.SDK_INT<31)return;
                if(!Clock.phoneGranted(this)&&(db.num("phoneAsked")==0||shouldShowRequestPermissionRationale(android.Manifest.permission.READ_PHONE_STATE))){
                    db.put("phoneAsked",1);requestPermissions(new String[]{android.Manifest.permission.READ_PHONE_STATE},9);return;
                }
                i=new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS,uri);break;
            case "notify":
                if(Build.VERSION.SDK_INT>=33&&checkSelfPermission("android.permission.POST_NOTIFICATIONS")!=PackageManager.PERMISSION_GRANTED){
                    couldAsk=shouldShowRequestPermissionRationale("android.permission.POST_NOTIFICATIONS");
                    requestPermissions(new String[]{"android.permission.POST_NOTIFICATIONS"},7);return;}
                i=new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE,getPackageName());break;
            case "bubbleKeys":i=new Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS);break;
            case "overlay":i=new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION,uri);break;
            case "alarm":if(Build.VERSION.SDK_INT<31)return;i=new Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM,uri);break;
            case "screen":if(Build.VERSION.SDK_INT<34)return;i=new Intent(Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT,uri);break;
            case "battery":i=new Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS);break;
            case "auto":i=new Intent().setClassName("com.miui.securitycenter","com.miui.permcenter.autostart.AutoStartManagementActivity");break;
            default:i=new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS,uri);
        }
        settings(i);
    }
    void settings(Intent i){
        try{startActivity(i);}catch(Exception e){try{startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS,Uri.parse("package:"+getPackageName())));}catch(Exception ignored){toast("افتح إعدادات التطبيقات ثم ميثاق");}}
    }
    class Bridge {
        @JavascriptInterface public String get(String k){return db.get(k);}
        @JavascriptInterface public void save(String k,String v){db.put(k,v);}
        @JavascriptInterface public boolean inCall(){return Clock.inCall(Main.this);}
        @JavascriptInterface public String all(){return db.dump(true);}
        private String seen="",permissionCache="{}";
        @JavascriptInterface public String state(){
            /* The screen may notice midnight before the service: apply postponed settings first. */
            String now=Store.day();if(!now.equals(seen)){db.rollover();seen=now;}
            long elapsed=SystemClock.elapsedRealtime();
            if(elapsed>=permissionsUntil){
            JSONObject o=new JSONObject();NotificationManager m=getSystemService(NotificationManager.class);
            set(o,"phone",Clock.phoneGranted(Main.this));
            set(o,"notify",m.areNotificationsEnabled());set(o,"alarm",Wake.exact(Main.this));
            set(o,"overlay",Settings.canDrawOverlays(Main.this));
            set(o,"battery",getSystemService(PowerManager.class).isIgnoringBatteryOptimizations(getPackageName()));
            set(o,"screen",Build.VERSION.SDK_INT<34||m.canUseFullScreenIntent());
            permissionCache=o.toString();permissionsUntil=elapsed+12000;
            }
            JSONObject o=Store.obj(permissionCache);
            set(o,"api",Build.VERSION.SDK_INT);set(o,"maker",Build.MANUFACTURER);
            set(o,"bubbleActive",DhikrBubble.live!=null);set(o,"bubbleKeys",DhikrKeys.connected!=null);
            set(o,"visible",visible==Main.this);set(o,"running",Clock.live!=null);set(o,"enabled",db.num("enabled")==1);
            Clock clock=Clock.live;
            long ahead=clock!=null&&clock.counting?Math.min(5000,Math.max(0,elapsed-clock.last)):0;
            set(o,"due",Clock.due);set(o,"qMs",Clock.qBank+(db.num("qflag")==1?0:ahead));set(o,"dMs",Clock.dBank+ahead);set(o,"continuous",Clock.continuous+ahead);
            set(o,"customAdhan",Adhan.file(Main.this,false).isFile());set(o,"customFajr",Adhan.file(Main.this,true).isFile());
            set(o,"salatPending",SalatAlarm.pending);set(o,"salatCard",SalatAlarm.card);
            set(o,"openSalat",db.get("openSalat"));set(o,"playingAdhan",Adhan.player!=null);
            set(o,"blocked",Clock.blocked);set(o,"hold",db.num("hold"));
            set(o,"audio",Recital.status());set(o,"detail",!db.get("openDetail").isEmpty());
            return o.toString();
        }
        @JavascriptInterface public void act(String action,String data){
            runOnUiThread(()->{try{
                switch(action){
                    case "salat":SalatAlarm.close(Main.this,data);break;
                    case "salatReset":db.put("salatCursor",System.currentTimeMillis());SalatAlarm.sync(Main.this);break;
                    case "muteAdhan":Adhan.stop();break;
                    case "playAdhan":Adhan.play(Main.this,"fajr".equals(data),true);break;
                    case "resetAdhan":
                        Adhan.stop();Adhan.file(Main.this,"fajr".equals(data)).delete();emit("refresh");break;
                    case "pickAdhan":
                        Adhan.stop();startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT)
                            .addCategory(Intent.CATEGORY_OPENABLE).setType("audio/*"),"fajr".equals(data)?62:61);break;
                    case "exit":moveTaskToBack(true);break;
                    case "perm":permission(data);break;
                    case "locate":locate();break;
                    case "start":db.put("enabled",1);Clock.begin(Main.this);Wake.schedule(Main.this);break;
                    case "update":Wake.schedule(Main.this);if(Clock.live!=null)Clock.live.force();break;
                    case "finish":if(Clock.live!=null)Clock.live.resolve(data);wake(false);break;
                    case "snooze":db.put("hold",System.currentTimeMillis()+Math.min(120,Math.max(1,Integer.parseInt(data)))*60000L);if(Clock.live!=null){Clock.live.snooze();Clock.live.force();}wake(false);break;
                    case "wake":wake("1".equals(data)&&!Clock.inCall(Main.this));break;
                    case "dial":
                        // The web request can sit in the UI queue while a call arrives.
                        if(visible!=Main.this||Clock.inCall(Main.this)){
                            if(Clock.live!=null)Clock.live.force();
                            break;
                        }
                        // Only suspend the task if Android accepted the dialer intent.
                        startActivity(new Intent(Intent.ACTION_DIAL));
                        int starts=db.json("log:"+Store.day()).optInt("dials");
                        db.put("dial",System.currentTimeMillis()+(starts>=3?15000L:45000L));
                        Recital.hush();
                        emit("dialOpened");
                        if(Clock.live!=null){
                            Clock.live.rememberCallTask();
                            Clock.live.suspend();Clock.live.force();
                        }
                        break;
                    case "bubbleStart":if(visible==Main.this&&db.current()){
                        if(DhikrBubble.launch(Main.this,Store.obj(data)))getSystemService(NotificationManager.class).cancel(Clock.NOTE_ID);
                    }break;
                    case "bubblePause":DhikrBubble.close(Main.this,false);break;
                    case "bubbleEnd":DhikrBubble.close(Main.this,true);break;
                    case "bubbleUpdate":if(DhikrBubble.live!=null)DhikrBubble.live.options();break;
                    case "volume":volume="1".equals(data);DhikrBubble.sync();break;
                    case "buzz":Clock.buzz(Main.this,Integer.parseInt(data));break;
                    case "ack":Clock.ack(db,Store.obj(data));getSystemService(NotificationManager.class).cancel(Clock.NOTE_ID);break;
                    case "demo":Clock.showPeriodic(Main.this,true);break;
                    case "export":case "csv":case "restore":file(action,data);break;
                    case "audio":Recital.command(Store.obj(data));break;
                    case "source":
                        if(data.equals("tanzil")||data.equals("islam")||data.equals("hadith"))startActivity(new Intent(Intent.ACTION_VIEW,Uri.parse(data.equals("tanzil")?"https://tanzil.net/":data.equals("hadith")?"https://dorar.net/hadith":"https://www.islambook.com/app/ar/azkr/1")));break;
                }
            }catch(Exception e){toast("تعذّر تنفيذ الطلب. راجع الصلاحيات.");}});
        }
    }
    void file(String cmd,String arg){
        boolean restore=cmd.equals("restore"),csv=cmd.equals("csv");
        Intent i=new Intent(restore?Intent.ACTION_OPEN_DOCUMENT:Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE);
        i.setType(restore?"*/*":csv?"text/csv":"application/json");
        if(!restore){
            if(Clock.live!=null)Clock.live.flush();
            i.putExtra(Intent.EXTRA_TITLE,"Mithaq-"+Store.day()+(csv?".csv":".json"));
            doc=csv?"\ufeff"+arg:"{\"format\":\"MITHAQ1\",\"state\":"+db.dump(false)+"}";
        }
        startActivityForResult(i,restore?21:22);
    }
    public void onActivityResult(int request,int result,Intent i){
        super.onActivityResult(request,result,i);
        if(result!=RESULT_OK||i==null||i.getData()==null){doc="";return;}
        Uri uri=i.getData();if(!"content".equals(uri.getScheme()))return;
        if(request==61||request==62){Adhan.importAudio(this,uri,request==62);return;}
        if(request==22&&!doc.isEmpty()){
            try(OutputStream out=getContentResolver().openOutputStream(uri,"wt")){
                out.write(doc.getBytes(StandardCharsets.UTF_8));doc="";toast("حُفظ الملف");
            }catch(Exception e){toast("تعذّر حفظ الملف");}
        }else if(request==21){
            try(InputStream in=getContentResolver().openInputStream(uri)){
                ByteArrayOutputStream buf=new ByteArrayOutputStream();byte[] b=new byte[8192];int n;
                while((n=in.read(b))!=-1){if(buf.size()+n>64*1024*1024)throw new IOException();buf.write(b,0,n);}
                String s=buf.toString("UTF-8");
                new AlertDialog.Builder(this).setTitle("استعادة بيانات ميثاق").setMessage("استخدم نسختك فقط. سيُستبدل التقدم المحلي بها. يلزم تفعيل التذكيرات مجددًا.").setNegativeButton("إلغاء",null).setPositiveButton("استعادة",(d,k)->{
                    try{Adhan.stop();Recital.stop();if(db.restore(s)){DhikrBubble.close(Main.this,false);Recital.db=new Store(this);Clock.stopNow(this);recreate();}else toast(db.unsaved?"تعذّر الحفظ. أفرغ مساحة على الجهاز ثم أعد المحاولة. لم تتغير بياناتك.":"ملف غير صالح");}catch(OutOfMemoryError e){toast("النسخة أكبر من ذاكرة التطبيق. لم تتغير بياناتك.");}
                }).show();
            }catch(Exception|OutOfMemoryError e){toast("تعذّر قراءة النسخة");}
        }
    }
}
