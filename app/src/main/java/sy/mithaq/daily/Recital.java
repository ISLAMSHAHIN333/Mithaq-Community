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

import java.net.URL;
import javax.net.ssl.HttpsURLConnection;

final class Recital {
    static Context app;
    static Store db;
    static JSONArray readers;
    static volatile JSONObject sizes=new JSONObject();
    static MediaPlayer player;static AudioFocusRequest focus;
    static final AudioAttributes ATTR=new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA).setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build();
    static String[] ids;static volatile int reader,pos,len;static int index,reps,remaining;
    static boolean loop;static float speed;
    static volatile String play="idle",current="",error="",notice="";
    static volatile int total,done,failed;
    static volatile boolean cancel,working;
    static long started;
    /** held: audio focus is ours now. yielded: paused by a call or another app, not by the person, so it may continue. */
    static boolean held,yielded;static int session;
    /** tag: which reading this recitation belongs to (page, kind, plan), kept while it stands.
        ended: the reading whose recitation finished or was stopped by the person, so it does not start by itself again. */
    static volatile String tag="",ended="";
    static Handler ui=new Handler(Looper.getMainLooper());
    static void init(Context c){
        if(app!=null)return;app=c.getApplicationContext();db=new Store(app);
        try(BufferedReader in=new BufferedReader(new InputStreamReader(c.getAssets().open("readers.json"),"UTF-8"))){
            readers=new JSONArray(in.readLine());
        }catch(Exception ignored){readers=new JSONArray();}
        new Thread(Recital::inventory).start();
        // Independent mushaf playback can outlive the reminder service.
        Clock.watchCalls(app);
        /* Headphones unplugged or Bluetooth lost: never continue on the loudspeaker. */
        BroadcastReceiver noisy=new BroadcastReceiver(){public void onReceive(Context x,Intent i){pause();}};
        IntentFilter f=new IntentFilter(AudioManager.ACTION_AUDIO_BECOMING_NOISY);
        if(Build.VERSION.SDK_INT>=33)app.registerReceiver(noisy,f,Context.RECEIVER_NOT_EXPORTED);else app.registerReceiver(noisy,f);
    }
    /** Every start asked for by the person passes here: no sound over a call or without audio focus. */
    static boolean claim(){
        if(focus==null||Adhan.player!=null)return false;
        if(Clock.inCall(app)){error="التلاوة متوقفة أثناء المكالمة";return false;}
        held=app.getSystemService(AudioManager.class).requestAudioFocus(focus)==AudioManager.AUDIOFOCUS_REQUEST_GRANTED;
        if(held){error="";yielded=false;}else error="تعذّر تشغيل الصوت الآن";
        return held;
    }
    static void focusChanged(int v){
        if(focus==null)return;
        if(v==AudioManager.AUDIOFOCUS_LOSS)stop();
        else if(v<0){held=false;hush();} /* speech pauses instead of playing quietly under another sound */
        else{held=true;revive();}
    }
    static void hush(){
        if("playing".equals(play)){pause();yielded="paused".equals(play);}
        else if("loading".equals(play))yielded=true;
    }
    static void revive(){
        /* The call button gives the person time to dial: stay quiet until it runs out or they come back. */
        if(Adhan.player!=null||!yielded||!held||Clock.inCall(app)||db.num("dial")>System.currentTimeMillis())return;
        yielded=false;if("paused".equals(play))start();
    }
    static String url(int n,String k){
        if(!k.matches("[0-9]{6}")||n<0||n>=readers.length())throw new IllegalArgumentException();
        return "https://everyayah.com/data/"+readers.optJSONArray(n).optString(1)+"/"+k+".mp3";
    }
    static File dir(int r){File f=new File(app.getFilesDir(),"recitals/"+r);f.mkdirs();return f;}
    static File file(int r,String id){if(!id.matches("[0-9]{6}"))throw new IllegalArgumentException();return new File(dir(r),id+".mp3");}
    static void inventory(){
        JSONObject o=new JSONObject();
        for(int r=0;r<readers.length();r++){
            long bytes=0,count=0;File[] all=dir(r).listFiles();
            if(all!=null)for(File f:all)if(f.getName().endsWith(".mp3")){bytes+=f.length();count++;}
            if(count>0)set(o,""+r,new JSONArray().put(count).put(bytes));
        }
        sizes=o;
    }
    static void command(JSONObject x){
        String k=x.optString("cmd");int r=x.optInt("reader");
        if(k.equals("cancel")){cancel=true;return;}
        if(k.equals("download")||k.equals("delete")){
            JSONArray a=x.optJSONArray("ids");if(working||a==null||a.length()>6236||r<0||r>=readers.length())return;
            working=true;cancel=false;notice="";done=failed=0;total=a.length();
            new Thread(()->transfer(r,a,k.equals("delete")),"MithaqMediaFiles").start();return;
        }
        try{
            switch(k){
                case "play":
                    stop();error="";ended="";tag=x.optString("tag");reader=r;JSONArray a=x.getJSONArray("ids");
                    ids=new String[a.length()];for(int i=0;i<a.length();i++)ids[i]=a.getString(i);
                    index=x.optInt("index");reps=remaining=Math.max(1,x.optInt("repeat",1));
                    loop=x.optBoolean("loop");speed=(float)x.optDouble("speed",1);
                    final int mine=++session;
                    focus=new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN).setAudioAttributes(ATTR)
                        .setOnAudioFocusChangeListener(v->{if(mine==session)focusChanged(v);}).build();
                    if(!claim()){stop();return;}
                    if(Clock.live!=null)Clock.live.foreground(true);
                    load();break;
                case "pause":pause();break;
                case "resume":if(player!=null&&"paused".equals(play)&&claim())start();break;
                case "seek":if(player!=null&&len>0)player.seekTo(x.optInt("pos"));break;
                case "stop":error="";if(x.optBoolean("person"))finish();else stop();break;
                case "next":case "prev":if(ids!=null&&claim()){index=Math.max(0,index+(k.equals("next")?1:-1));remaining=reps;load();}break;
            }
        }catch(Exception e){fail();}
    }
    static void record(){
        if(started>0){db.add("hear"+reader,SystemClock.elapsedRealtime()-started);started=0;}
    }
    static void start(){
        try{
            if(player==null)return;
            player.start();error="";try{player.setPlaybackParams(player.getPlaybackParams().setSpeed(speed));}catch(Exception ignored){}
            play="playing";started=SystemClock.elapsedRealtime();ui.removeCallbacks(tick);ui.post(tick);
        }catch(Exception e){fail();}
    }
    static Runnable tick=new Runnable(){public void run(){
        if(player==null||!"playing".equals(play))return;
        try{pos=player.getCurrentPosition();}catch(Exception ignored){}
        if(started>0&&SystemClock.elapsedRealtime()-started>=15000){record();started=SystemClock.elapsedRealtime();}
        ui.postDelayed(this,500);
    }};
    static void pause(){
        yielded=false;
        if(player!=null&&"playing".equals(play)){record();try{player.pause();play="paused";}catch(Exception e){stop();}}
        else if("loading".equals(play))stop();
    }
    static void release(){
        record();ui.removeCallbacks(tick);pos=0;len=0;
        if(player!=null){MediaPlayer old=player;player=null;old.release();}
    }
    static void finish(){if(!tag.isEmpty())ended=tag;stop();}
    static void stop(){
        release();play="idle";current=tag="";ids=null;held=yielded=false;
        if(focus!=null){app.getSystemService(AudioManager.class).abandonAudioFocusRequest(focus);focus=null;}
        if(Clock.live!=null&&db!=null&&db.num("enabled")==1)Clock.live.foreground(false);
    }
    static void fail(){error="تعذّر تشغيل المقطع. افحص الاتصال أو نزّل السورة ثم أعد المحاولة.";stop();}
    static void load(){
        release();
        if(ids==null||ids.length==0||index>=ids.length&&!loop){finish();return;}
        if(index>=ids.length)index=0;
        play="loading";current=ids[index];
        try{
            MediaPlayer m=player=new MediaPlayer();m.setAudioAttributes(ATTR);m.setWakeMode(app,PowerManager.PARTIAL_WAKE_LOCK);
            File f=file(reader,current);
            if(validClip(f))m.setDataSource(f.getAbsolutePath());else m.setDataSource(url(reader,current));
            m.setOnPreparedListener(p->{if(p==player){len=p.getDuration();if(Adhan.player!=null||yielded||!held||Clock.inCall(app)){play="paused";yielded=true;}else start();}});
            m.setOnErrorListener((p,w,e)->{if(p==player)fail();return true;});
            m.setOnCompletionListener(p->{if(p==player){if(--remaining<=0){index++;remaining=reps;}load();}});
            m.prepareAsync();
        }catch(Exception e){fail();}
    }
    static void transfer(int r,JSONArray a,boolean del){
        try{
            for(int i=0;i<total&&!cancel;i++){
                String k=a.optString(i);File f=file(r,k);
                if(del){if(f.exists()&&!f.delete())failed++;}
                else if(!validClip(f)){
                    for(int j=0;j<3&&!cancel;j++){try{fetch(r,k,f);break;}catch(Exception e){if(j==2)failed++;}}
                }
                if(!cancel)done++;if(done%150==0)inventory();
            }
            notice=cancel?"أُوقف الطلب وحُفظت الملفات المكتملة":failed>0?"تعذّر حفظ بعض المقاطع. أعد المحاولة لاستكمالها.":del?"اكتمل الحذف":"اكتمل التنزيل";
        }catch(Exception e){notice="تعذّر إتمام الطلب";}finally{inventory();working=false;}
    }
    static boolean validClip(File f){
        if(!f.isFile()||f.length()<500)return false;
        try(FileInputStream in=new FileInputStream(f)){
            int a=in.read(),b=in.read(),c=in.read(),d=in.read();
            if(a==82&&b==73&&c==70&&d==70){
                return in.skip(4)==4&&in.read()==87&&in.read()==65&&in.read()==86&&in.read()==69;
            }
            return a==73&&b==68&&c==51||a==255&&(b&224)==224&&(b&6)!=0&&(c&240)!=240;
        }catch(IOException e){return false;}
    }
    static void fetch(int r,String k,File f)throws IOException{
        File tmp=new File(f+".part");HttpsURLConnection con=(HttpsURLConnection)new URL(url(r,k)).openConnection();
        con.setConnectTimeout(12000);con.setReadTimeout(18000);
        try{
            if(con.getResponseCode()!=200||String.valueOf(con.getContentType()).contains("text"))throw new IOException();
            try(InputStream in=con.getInputStream();FileOutputStream out=new FileOutputStream(tmp)){
                byte[] b=new byte[32768];int n;while(!cancel&&(n=in.read(b))!=-1)out.write(b,0,n);
            }
            long size=con.getContentLengthLong();
            if(cancel||!validClip(tmp)||size>0&&tmp.length()!=size||!tmp.renameTo(f))throw new IOException();
        }finally{con.disconnect();tmp.delete();}
    }
    static JSONObject status(){
        JSONObject x=new JSONObject();set(x,"status",play);set(x,"id",current);set(x,"reader",reader);
        set(x,"tag",tag);set(x,"ended",ended);set(x,"yielded",yielded);
        set(x,"error",error);set(x,"pos",pos);set(x,"len",len);set(x,"sizes",sizes);set(x,"working",working);
        set(x,"done",done);set(x,"total",total);set(x,"failed",failed);set(x,"notice",notice);return x;
    }
}
