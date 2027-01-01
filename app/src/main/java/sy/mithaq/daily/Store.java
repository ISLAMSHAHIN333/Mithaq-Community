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

final class Store {
    /** Grows with every restore. A Store opened earlier belongs to the replaced data, so its late writes are dropped. */
    private static int restores;
    private final int born;
    final SharedPreferences p;
    Store(Context c){this(c.getApplicationContext().getSharedPreferences("mithaq",Context.MODE_PRIVATE));}
    Store(SharedPreferences saved){p=saved;synchronized(Store.class){born=restores;}}
    boolean current(){synchronized(Store.class){return born==restores;}}
    static String day(){return new java.text.SimpleDateFormat("yyyy-MM-dd",Locale.US).format(new Date());}
    static int minute(){Calendar c=Calendar.getInstance();return c.get(Calendar.HOUR_OF_DAY)*60+c.get(Calendar.MINUTE);}
    static JSONObject obj(String s){try{return new JSONObject(s);}catch(Exception x){return new JSONObject();}}
    static JSONArray array(String s){try{return new JSONArray(s);}catch(Exception x){return new JSONArray();}}
    static void set(JSONObject j,String k,Object v){try{j.put(k,v);}catch(Exception ignored){}}
    /** Set when the last restore failed because the device could not save, not because of the file. */
    boolean unsaved;
    String get(String k){synchronized(Store.class){return p.getString(k,"");}} /* never a half-done restore */
    long num(String k){try{return Long.parseLong(get(k));}catch(Exception x){return 0;}}
    void put(String k,Object v){synchronized(Store.class){if(born==restores)p.edit().putString(k,String.valueOf(v)).apply();}}
    JSONObject json(String k){return obj(get(k));}
    void rollover(){synchronized(Store.class){if(born==restores)turn();}}
    private void turn(){
        SharedPreferences.Editor small=null;String now=day();
        for(Map.Entry<String,?> x:p.getAll().entrySet())if(x.getValue() instanceof String){
            String old=(String)x.getValue(),cut=Backup.slim(x.getKey(),old,now);
            if(!cut.equals(old)){if(small==null)small=p.edit();small.putString(x.getKey(),cut);}
        }
        if(small!=null)small.apply();
        if(get("future").isEmpty())return;
        JSONObject x=json("future");
        if(day().compareTo(x.optString("day"))<=0)return;
        SharedPreferences.Editor e=p.edit();
        for(String k:new String[]{"cfg","az"})if(x.has(k))e.putString(k,x.optString(k));
        if(x.optBoolean("disable"))e.putString("enabled","0");
        e.remove("future").remove("deck").apply();
    }
    void add(String k,long n){
        synchronized(Store.class){String key="native:"+day();JSONObject x=json(key);set(x,k,x.optLong(k)+n);put(key,x);}
    }
    String dump(boolean stats){
        JSONObject all=new JSONObject();
        Map<String,?> now;synchronized(Store.class){now=p.getAll();}
        for(Map.Entry<String,?> entry:now.entrySet()){
            String key=entry.getKey();
            if(key.equals("lastDhikr")||key.equals("openSalat")||key.equals("salatCursor")||key.equals("salatSeen"))continue;
            if(stats&&!key.matches("(log|native|am|pm|salat):[0-9-]+"))continue;
            if(stats&&(key.startsWith("am:")||key.startsWith("pm:"))){
                JSONObject d=obj(entry.getValue().toString());d.remove("items");set(all,key,d.toString());
            }else set(all,key,entry.getValue());
        }
        return all.toString();
    }
    boolean restore(String s){
        unsaved=false;
        JSONObject x=Backup.file(s);JSONObject z=x.optJSONObject("state");
        if(!"MITHAQ1".equals(x.optString("format"))||z==null||!Backup.valid(z))return false;
        synchronized(Store.class){
        Map<String,?> before=new HashMap<>(p.getAll());
        SharedPreferences.Editor e=p.edit().clear();
        for(Iterator<String> it=z.keys();it.hasNext();){String k=it.next();
            if(k.matches("[A-Za-z0-9:_-]{1,60}") && z.opt(k) instanceof String)e.putString(k,Backup.slim(k,z.optString(k),day()));}
        boolean saved=e.putString("enabled","0").remove("lastDhikr").remove("openDetail").remove("notice").remove("hold").remove("dial").remove("resume").remove("drive").remove("located").remove("phoneAsked").remove("openSalat").remove("salatSeen").remove("salatCursor").commit();
        if(saved)restores++;
        else{
            /* A failed commit has already replaced the values in memory: put the old ones back. */
            unsaved=true;SharedPreferences.Editor back=p.edit().clear();
            for(Map.Entry<String,?> was:before.entrySet())if(was.getValue() instanceof String)back.putString(was.getKey(),(String)was.getValue());
            back.commit();
        }
        return saved;
        }
    }
}

