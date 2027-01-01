package sy.mithaq.daily;

import org.json.JSONObject;
import static sy.mithaq.daily.Store.set;

/** A single editor publishes both counters. No write can debit the morning or evening counters. */
final class DhikrLedger {
    static final String SESSION="continuous", OPTIONS="bubbleOptions";
    static boolean begin(Store db,JSONObject item,String day){
        synchronized(Store.class){
            if(!db.current()||db.json(SESSION).has("title"))return false;
            String name=item.optString("title").trim(),text=item.optString("text").trim();
            if(name.isEmpty()||text.isEmpty()||name.length()>256||text.length()>16000||item.optBoolean("demo"))return false;
            String receipt=item.optString("receipt","");
            boolean fromNotice=!receipt.isEmpty();
            JSONObject session=new JSONObject();
            set(session,"title",name);set(session,"text",text);
            set(session,"count",fromNotice?1:0);
            set(session,"day",day);
            android.content.SharedPreferences.Editor edit=db.p.edit();
            if(fromNotice&&!receipt.equals(db.get("acked"))){
                JSONObject data=db.json("native:"+day);
                add(data,"receipts",name);
                edit.putString("acked",receipt).putString("native:"+day,data.toString());
            }
            edit.remove("lastDhikr").putString(SESSION,session.toString()).apply();
            return true;
        }
    }
    static void add(JSONObject data,String kind,String name){
        JSONObject x=data.optJSONObject(kind);
        if(x==null)x=new JSONObject();
        set(x,name,x.optLong(name)+1);set(data,kind,x);
    }
    static long count(Store db,String day){
        synchronized(Store.class){
            JSONObject s=db.json(SESSION);
            if(!db.current()||!s.has("title"))return -1;
            long total=s.optLong("count");
            if(total>=999999999L)return total;
            JSONObject data=db.json("native:"+day);
            add(data,"continuous",s.optString("title"));
            set(s,"count",++total);
            db.p.edit().putString("native:"+day,data.toString()).putString(SESSION,s.toString()).apply();
            return total;
        }
    }
    static void end(Store db,String day){
        synchronized(Store.class){
            JSONObject s=db.json(SESSION);
            if(!db.current()||!s.has("title"))return;
            android.content.SharedPreferences.Editor edit=db.p.edit();
            if(s.optLong("count")>0){
                JSONObject data=db.json("native:"+day);
                set(data,"bubbleSessions",data.optLong("bubbleSessions")+1);
                edit.putString("native:"+day,data.toString());
            }
            edit.remove(SESSION).apply();
        }
    }
    static int size(int requested,long n){
        int digits=String.valueOf(n).length();
        return Math.max(26,Math.min(requested,42))+Math.max(0,digits-3)*5;
    }
    static int clamp(int x,int max){return Math.max(0,Math.min(x,max));}
    private DhikrLedger(){}
}
