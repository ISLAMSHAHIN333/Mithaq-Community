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

public class Wake extends BroadcastReceiver {
    static boolean exact(Context c){return Build.VERSION.SDK_INT<31||c.getSystemService(AlarmManager.class).canScheduleExactAlarms();}
    static void schedule(Context c){
        SalatAlarm.sync(c);
        Store db=new Store(c);AlarmManager a=c.getSystemService(AlarmManager.class);
        PendingIntent pi=PendingIntent.getBroadcast(c,0,new Intent(c,Wake.class).setAction("sy.mithaq.TIMER"),PendingIntent.FLAG_IMMUTABLE|PendingIntent.FLAG_UPDATE_CURRENT);
        if(db.num("enabled")!=1){a.cancel(pi);clearRetry(c);return;}
        long n=System.currentTimeMillis(),next=Long.MAX_VALUE;
        JSONObject cfg=db.json("cfg");
        for(int m:new int[]{0,cfg.optInt("amB",420),cfg.optInt("amE",660),cfg.optInt("pmB",960),cfg.optInt("pmE",1200)}){
            Calendar cal=Calendar.getInstance();
            cal.set(Calendar.HOUR_OF_DAY,m/60);cal.set(Calendar.MINUTE,m%60);cal.set(Calendar.SECOND,0);cal.set(Calendar.MILLISECOND,0);
            if(cal.getTimeInMillis()<=n+300)cal.add(Calendar.DATE,1);
            next=Math.min(next,cal.getTimeInMillis());
        }
        try{
            if(exact(c))a.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP,next,pi);
            else a.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP,next,pi);
        }catch(Exception e){a.set(AlarmManager.RTC_WAKEUP,next,pi);}
    }
    /** One more try through an alarm, which may start the service when exact alarms are allowed. */
    static void clearRetry(Context c){
        PendingIntent pi=PendingIntent.getBroadcast(c,1,new Intent(c,Wake.class).setAction("sy.mithaq.RETRY"),PendingIntent.FLAG_IMMUTABLE|PendingIntent.FLAG_NO_CREATE);
        if(pi!=null)c.getSystemService(AlarmManager.class).cancel(pi);
    }
    static void retry(Context c){
        PendingIntent pi=PendingIntent.getBroadcast(c,1,new Intent(c,Wake.class).setAction("sy.mithaq.RETRY"),PendingIntent.FLAG_IMMUTABLE|PendingIntent.FLAG_UPDATE_CURRENT);
        AlarmManager a=c.getSystemService(AlarmManager.class);long at=System.currentTimeMillis()+60000L;
        try{if(exact(c))a.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP,at,pi);else a.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP,at,pi);}catch(Exception ignored){}
    }
    public void onReceive(Context c,Intent i){
        String action=i==null?null:i.getAction();
        if(action==null)return;
        switch(action){
            case Adhan.STOP:Adhan.stop();return;
            case SalatAlarm.ACTION:{
                Store current=new Store(c);current.rollover();
                if(current.num("enabled")==1&&Clock.live==null)Clock.begin(c);
                SalatAlarm.sync(c);return;
            }
            case Intent.ACTION_BOOT_COMPLETED:case Intent.ACTION_MY_PACKAGE_REPLACED:
            case Intent.ACTION_TIME_CHANGED:case Intent.ACTION_TIMEZONE_CHANGED:
            case "android.app.action.SCHEDULE_EXACT_ALARM_PERMISSION_STATE_CHANGED":
            case "sy.mithaq.TIMER":case "sy.mithaq.RETRY":break;
            default:return;
        }
        Store db=new Store(c);db.rollover();
        if(db.num("enabled")==1){
            boolean boot=Intent.ACTION_BOOT_COMPLETED.equals(action)||Intent.ACTION_MY_PACKAGE_REPLACED.equals(action);
            if(boot&&Clock.live==null)retry(c); // Cancelled when onCreate brings the service online.
            Clock.begin(c,!"sy.mithaq.RETRY".equals(action));
        }
        schedule(c);
    }
}
