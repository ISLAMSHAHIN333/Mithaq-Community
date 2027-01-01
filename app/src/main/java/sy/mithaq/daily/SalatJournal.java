package sy.mithaq.daily;
import java.time.*;
import java.util.*;
import org.json.JSONObject;

final class SalatJournal {
    static final int[] FARD={0,2,3,4,5};
    static long end(int i,long[] t,long[] tomorrow){
        return i==5?tomorrow[0]:i==6?t[7]:t[i+1];
    }
    static boolean closeDay(JSONObject r,long[] t,long[] tomorrow,long after,long now){
        boolean changed=false;
        for(int i:FARD){
            long end=end(i,t,tomorrow);String k=SalatTimes.KEYS[i];
            if(t[i]==0||end<=t[i]||end<=after||end>now||r.has(k))continue;
            Store.set(r,k,0);Store.set(r,k+"Auto",true);r.remove(k+"Later");changed=true;
        }
        return changed;
    }
    static void settle(Store db,SalatTimes times,long now){
        long cursor=db.num("salatCursor");
        if(cursor==0||cursor>now){db.put("salatCursor",now);return;}
        LocalDate first=times.date(cursor).minusDays(1),last=times.date(now);
        // Bound work on a receiver following a long period with the phone off.
        if(first.isBefore(last.minusDays(32)))last=first.plusDays(32);
        long[] today=times.day(first,30);
        for(LocalDate d=first;!d.isAfter(last);d=d.plusDays(1)){
            long[] tomorrow=times.day(d.plusDays(1),30);String key="salat:"+d;
            synchronized(Store.class){
                JSONObject r=db.json(key);
                if(closeDay(r,today,tomorrow,cursor,now))db.put(key,r);
            }
            today=tomorrow;
        }
        db.put("salatCursor",Math.min(now,last.plusDays(1).atStartOfDay(times.zone).toInstant().toEpochMilli()-1));
    }
    static String debt(Store db,String day,int index){
        int today=0,older=0;
        for(Map.Entry<String,?> entry:db.p.getAll().entrySet()){
            String k=entry.getKey();
            if(!k.startsWith("salat:")||k.length()!=16)continue;
            int cmp=k.substring(6).compareTo(day);if(cmp>0)continue;
            JSONObject r=Store.obj(String.valueOf(entry.getValue()));
            if(cmp==0){for(int i:FARD)if(r.optInt(SalatTimes.KEYS[i],-1)==0)today++;}
            else if(index!=6&&r.optInt(SalatTimes.KEYS[index],-1)==0)older++;
        }
        return (today>0?" · فوائت اليوم "+today:"")+(older>0?" · قضاء "+SalatTimes.AR[index]+" السابق "+older:"");
    }
}
