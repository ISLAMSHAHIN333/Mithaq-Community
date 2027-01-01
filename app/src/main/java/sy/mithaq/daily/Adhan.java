package sy.mithaq.daily;
import android.app.*;
import android.content.*;
import android.media.*;
import android.os.*;
import android.widget.Toast;
import java.io.*;

/** Only the current playback is silenced. No system volume settings are written. */
final class Adhan {
    static final String STOP="sy.mithaq.ADHAN_STOP";
    static volatile MediaPlayer player;
    static AudioFocusRequest focus;
    static Application app;
    static boolean preview;
    static final Handler ui=new Handler(Looper.getMainLooper());
    static final Runnable timeout=Adhan::stop;
    static int sequence,alarmVolume,mediaVolume;
    static File file(Context c,boolean fajr){return new File(c.getFilesDir(),fajr?"fajr.audio":"adhan.audio");}
    // When Android handles the key itself, a reduction in either stream also stops the adhan.
    private static final Runnable levels=new Runnable(){public void run(){
        if(player==null)return;
        AudioManager m=app.getSystemService(AudioManager.class);
        int a=m.getStreamVolume(AudioManager.STREAM_ALARM),v=m.getStreamVolume(AudioManager.STREAM_MUSIC);
        if(a<alarmVolume||v<mediaVolume||Clock.inCall(app)){stop();return;}
        alarmVolume=a;mediaVolume=v;
        ui.postDelayed(this,300);
    }};
    static void stop(){
        ++sequence;
        ui.removeCallbacks(timeout);ui.removeCallbacks(levels);
        MediaPlayer p=player;player=null;DhikrBubble.sync();
        if(p==null)return;
        try{p.release();}catch(RuntimeException ignored){}
        if(focus!=null){
            try{app.getSystemService(AudioManager.class).abandonAudioFocusRequest(focus);}catch(RuntimeException ignored){}
            focus=null;
        }
        app.getSystemService(NotificationManager.class).cancel(24);
        if(Clock.live!=null)try{Clock.live.foreground(!"idle".equals(Recital.play));}catch(RuntimeException ignored){}
        Recital.revive();
        if(Main.visible!=null)Main.visible.emit("refresh");
    }
    static void play(Context c,boolean fajr,boolean test){
        stop();preview=test;
        Context a=c.getApplicationContext();
        int n=sequence;
        if(!test&&Clock.live==null){
            Clock.begin(a);
            ui.postDelayed(()->{if(sequence==n&&new Store(a).num("enabled")==1)start(a,fajr);},800);
        }else start(a,fajr);
    }
    private static void start(Context c,boolean fajr){
        app=(Application)c.getApplicationContext();
        Store db=new Store(c);
        AudioManager am=c.getSystemService(AudioManager.class);
        if(Clock.inCall(c)||!preview&&(db.num("drive")==1||db.num("hold")>System.currentTimeMillis()||
            db.json("salatCfg").optBoolean("quiet",true)&&am.getRingerMode()!=AudioManager.RINGER_MODE_NORMAL))return;
        AudioAttributes attr=new AudioAttributes.Builder().setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
           .setUsage(preview?AudioAttributes.USAGE_MEDIA:AudioAttributes.USAGE_ALARM).build();
        MediaPlayer p=new MediaPlayer();player=p;DhikrBubble.sync();
        try{
            if(Clock.live!=null)Clock.live.foreground(true);
            Recital.hush();
            p.setAudioAttributes(attr);p.setWakeMode(c,PowerManager.PARTIAL_WAKE_LOCK);
            File pick=file(c,fajr);
            if(pick.isFile())p.setDataSource(pick.getAbsolutePath());
            else try(android.content.res.AssetFileDescriptor fd=c.getResources().openRawResourceFd(fajr?R.raw.fajr:R.raw.adhan)){
                p.setDataSource(fd.getFileDescriptor(),fd.getStartOffset(),fd.getLength());
            }
            float level=SalatPlan.bound(db.json("salatCfg"),"level",85,1,100)/100f;
            p.setVolume(level,level);
            p.setOnErrorListener((mp,what,extra)->{if(mp==player){stop();Toast.makeText(c,"تعذّر تشغيل ملف الأذان",Toast.LENGTH_SHORT).show();}return true;});
            p.setOnCompletionListener(mp->{if(mp==player)stop();});
            p.setOnPreparedListener(mp->{
                if(mp!=player)return;
                try{
                    if(Clock.inCall(c)||preview&&Main.visible==null){stop();return;}
                    focus=new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT)
                      .setAudioAttributes(attr).setOnAudioFocusChangeListener(change->{if(change<0&&player==mp)stop();}).build();
                    if(am.requestAudioFocus(focus)!=AudioManager.AUDIOFOCUS_REQUEST_GRANTED){stop();return;}
                    mp.start();
                    alarmVolume=am.getStreamVolume(AudioManager.STREAM_ALARM);
                    mediaVolume=am.getStreamVolume(AudioManager.STREAM_MUSIC);
                    ui.postDelayed(levels,300);
                    if(Main.visible!=null)Main.visible.emit("refresh");
                    NotificationManager m=c.getSystemService(NotificationManager.class);
                    NotificationChannel channel=new NotificationChannel("adhanPlaying","التحكم بالأذان",NotificationManager.IMPORTANCE_LOW);
                    channel.setSound(null,null);m.createNotificationChannel(channel);
                    PendingIntent end=PendingIntent.getBroadcast(c,24,new Intent(c,Wake.class).setAction(STOP),Clock.FLAGS);
                    m.notify(24,Clock.card(c,"adhanPlaying","الأذان قيد التشغيل","المس لكتم الأذان")
                       .setContentIntent(end).setOngoing(true).setOnlyAlertOnce(true)
                       .addAction(new Notification.Action.Builder(R.drawable.small,"كتم الأذان",end).build()).build());
                }catch(RuntimeException e){stop();}
            });
            ui.postDelayed(timeout,600000L);
            p.prepareAsync();
        }catch(Exception e){stop();Toast.makeText(c,"تعذّر تشغيل الأذان",Toast.LENGTH_SHORT).show();}
    }
    static void importAudio(Main a,android.net.Uri u,boolean fajr){
        Context c=a.getApplicationContext();
        new Thread(()->{
            File tmp=null;
            try{
                tmp=File.createTempFile("audio",".part",c.getFilesDir());
                try(InputStream is=c.getContentResolver().openInputStream(u);OutputStream os=new FileOutputStream(tmp)){
                    byte[] b=new byte[16384];int n,total=0;
                    while((n=is.read(b))!=-1){if((total+=n)>25*1024*1024)throw new IOException();os.write(b,0,n);}
                }
                MediaPlayer check=new MediaPlayer();
                try{
                    check.setDataSource(tmp.getAbsolutePath());check.prepare();
                    int ms=check.getDuration();
                    if(ms<1000||ms>600000||check.getVideoWidth()>0)throw new IOException();
                }finally{check.release();}
                if(!tmp.renameTo(file(c,fajr)))throw new IOException();
                ui.post(()->{a.toast("حُفظ صوت الأذان");a.emit("refresh");});
            }catch(Exception e){ui.post(()->a.toast("اختر ملف صوت صالحًا حتى ١٠ دقائق و٢٥ ميغابايت"));}
            finally{if(tmp!=null&&tmp.exists())tmp.delete();}
        }).start();
    }
}
