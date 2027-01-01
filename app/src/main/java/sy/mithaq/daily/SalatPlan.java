package sy.mithaq.daily;
import java.time.*;
import org.json.JSONObject;

/** Combine simultaneous notices. Never replay an old queue on unlock. */
final class SalatPlan {
    static final int BEFORE=0, AT=1, ASK=2;
    static final long MIN=60000L;
    static final class Event {
        final long when,source,until; final int index,kind; final String key,day,id,token;
        Event(LocalDate date,int i,int type,long t,long time,long end){
            day=date.toString();index=i;kind=type;when=t;source=time;until=end;
            key=SalatTimes.KEYS[i];token=day+"_"+key;id=token+"_"+kind;
        }
    }
    Event deliver,prompt,card;
    long next=Long.MAX_VALUE, nextAdhan=Long.MAX_VALUE;
    final boolean strict,panel;
    private void candidate(Event e,long now,JSONObject seen,boolean done){
        if(e.when>=e.until||done&&e.kind==ASK)return;
        if(e.when>now){next=Math.min(next,e.when);return;}
        if(now>=e.until)return;
        if(e.kind!=ASK&&panel&&!done&&!seen.has("closed"+e.id)&&(card==null||card.when<e.when)){
            card=e;next=Math.min(next,e.until);
        }
        if(e.kind==ASK&&strict&&(prompt==null||prompt.when<e.when)){
            prompt=e;next=Math.min(next,e.until);
        }
        if(seen.optLong("lastTime",-1)!=e.when&&seen.optLong(e.id,-1)!=e.when&&now-e.when<2*MIN&&
            (deliver==null||e.when>deliver.when||e.when==deliver.when&&priority(e)>priority(deliver)))deliver=e;
    }
    static int priority(Event e){return e.kind==AT?3:e.kind==ASK?2:1;}
    interface Journal {JSONObject get(String key);}
    static boolean complete(JSONObject record,String key){
        if(!record.has(key))return false;
        if(record.optInt(key)!=1)return true;
        switch(key){
            case "fajr":return record.has("fajrPre");
            case "dhuhr":return record.has("dhuhrPre")&&record.has("dhuhrPost");
            case "maghrib":return record.has("maghribPost");
            case "isha":return record.has("ishaPost");
            default:return true;
        }
    }
    static int bound(JSONObject cfg,String k,int def,int min,int max){return Math.max(min,Math.min(max,cfg.optInt(k,def)));}
    SalatPlan(SalatTimes times,JSONObject cfg,Journal journal,JSONObject seen,long now){
        panel=cfg.optBoolean("panel",true);
        String mode=cfg.optString("mode","ask"),ask=cfg.optString("askAt","end");
        strict="ask".equals(mode);
        int advance=bound(cfg,"lead",15,1,90),after=bound(cfg,"after",15,0,120),offset=bound(cfg,"duhaMin",30,20,240);
        LocalDate d=times.date(now);
        long[][] days=new long[5][];
        for(int n=0;n<5;n++)days[n]=times.day(d.plusDays(n-1),offset);
        for(int n=0;n<4;n++){
            long[] t=days[n];LocalDate date=d.plusDays(n-1);
            JSONObject r=journal.get("salat:"+date);
            for(int i=0;i<7;i++){
                String key=SalatTimes.KEYS[i];
                if(i==1||t[i]==0)continue;
                long start=t[i],end=SalatJournal.end(i,t,days[n+1]);
                if(end>now)next=Math.min(next,end);
                if(!cfg.optBoolean(key,true))continue;
                boolean done=complete(r,key);
                long revisit=r.optLong(key+"Later",0);
                if(i!=6&&cfg.optBoolean("pre",true))candidate(new Event(date,i,BEFORE,start-advance*MIN,start,start),now,seen,false);
                if(i==6?!done:cfg.optBoolean("at",true)){
                    if(i!=6&&start>now&&cfg.optBoolean("adhan",true))nextAdhan=Math.min(nextAdhan,start);
                    Event entry=new Event(date,i,AT,start,start,end>start?end:start+5*MIN);
                    // Keep a delivered, unanswered card through screen-off, but never invent
                    // one for an old prayer on first setup. The audio has a much shorter TTL.
                    boolean old=now-start>=2*MIN&&seen.optLong(entry.id,-1)!=start;
                    candidate(entry,now,seen,done||revisit>=start||old);
                }
                if(end<=start||done||"off".equals(mode)&&revisit<start)continue;
                long beforeEnd=Math.max(start,end-advance*MIN),early=Math.min(start+after*MIN,Math.max(start,end-MIN));
                long at=i==6?start:"start".equals(ask)?early:"both".equals(ask)?Math.min(early,beforeEnd):beforeEnd;
                if(i!=6&&"both".equals(ask)&&early<beforeEnd){
                    if(now>=beforeEnd)at=beforeEnd;else next=Math.min(next,beforeEnd);
                }
                if(revisit>=start)at=revisit;
                candidate(new Event(date,i,ASK,at,start,end),now,seen,done);
            }
        }
        if(next==Long.MAX_VALUE)next=now+12*60*MIN;
    }
}
