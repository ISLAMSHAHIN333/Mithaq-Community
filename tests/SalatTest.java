package sy.mithaq.daily;
import org.json.JSONObject;
import java.time.*;
import java.util.*;

public final class SalatTest {
 static final long M=60000;
 static final LocalDate date=LocalDate.parse("2027-01-01");
 static final JSONObject place=new JSONObject("{\"lat\":33.51,\"lon\":36.29,\"tz\":\"Asia/Damascus\"}");
 static final SalatTimes times=new SalatTimes(place,d->false);
 static final JSONObject cfg=new JSONObject(),seen=new JSONObject(),record=new JSONObject();
 static int checks;
 static void ok(boolean b){if(!b)throw new AssertionError("Prayer check #"+(checks+1));checks++;}
 static SalatPlan plan(long ms){return new SalatPlan(times,cfg,k->k.equals("salat:"+date)?record:new JSONObject(),seen,ms);}
 public static void main(String[] args){
    long[] t=times.day(date,30),u=times.day(date.plusDays(1),30);
    long[] javascript={1798773000000L,1798778340000L,1798796280000L,1798805940000L,1798814280000L,1798819260000L};
    for(int i=0;i<6;i++)ok(t[i]==javascript[i]);
    ok(t[6]==t[1]+30*M);
    for(int i:SalatJournal.FARD){
      long end=SalatJournal.end(i,t,u);
      JSONObject r=new JSONObject();
      ok(!SalatJournal.closeDay(r,t,u,t[i],end-1));
      ok(SalatJournal.closeDay(r,t,u,t[i],end)&&r.optInt(SalatTimes.KEYS[i],-1)==0);
      ok(!r.has("duha")&&!SalatJournal.closeDay(r,t,u,t[i],end));
      ok(plan(t[i]).deliver.kind==SalatPlan.AT&&plan(t[i]).deliver.index==i);
      ok(plan(end-15*M).prompt.index==i);
    }
    // Exact audible alarm remains reserved even when a prior reminder is less than nine minutes away.
    seen.put("2027-01-01_dhuhr_1",t[2]);
    ok(plan(t[2]+30*M).card.index==2&&plan(t[2]+30*M).deliver==null);
    seen.put("closed2027-01-01_dhuhr_1",t[2]+31*M);
    ok(plan(t[2]+35*M).card==null);
    cfg.put("adhan",false);ok(plan(t[2]+35*M).nextAdhan==Long.MAX_VALUE);cfg.remove("adhan");
    for(int n:new int[]{1,7,15,30,45,90}){
      ok(plan(t[3]-n*M).nextAdhan==t[3]);
      cfg.put("lead",n);
      ok(plan(t[2]-n*M).deliver.index==2);
      ok(plan(t[3]-n*M).prompt.index==2);
    }
    cfg.put("lead",30);
    long when=t[3]-30*M;
    ok(plan(when).deliver.kind==SalatPlan.ASK);
    seen.put("lastTime",when);ok(plan(when+1).deliver==null);
    record.put("dhuhrLater",t[2]+5*M);
    ok(plan(t[2]+M).next==t[2]+5*M);
    ok(plan(t[2]+5*M).prompt.index==2);
    record.put("dhuhrLater",t[3]+2*M);
    ok(plan(t[3]-M).prompt==null&&plan(t[3]).deliver.index==3);
    record.remove("dhuhrLater");record.put("dhuhr",1).put("dhuhrPre",4);
    ok(plan(when).prompt!=null);
    record.put("dhuhrPost",0);ok(plan(when).prompt==null);
    ok(plan(u[0]-M).prompt.day.equals(date.toString()));
    ok(plan(t[1]+30*M).deliver.index==6);
    Store db=new Store(StoreTest.memory(new HashMap<>()));
    SalatJournal.settle(db,times,t[2]+M);ok(db.json("salat:"+date).length()==0);
    SalatJournal.settle(db,times,u[0]);JSONObject saved=db.json("salat:"+date);
    ok(saved.optBoolean("ishaAuto")&&!saved.has("fajr")&&!saved.has("duha"));
    ok(SalatJournal.debt(db,date.toString(),5).contains("4"));
    ok(SalatJournal.debt(db,date.plusDays(1).toString(),5).contains("1"));
    saved.put("isha",2);db.put("salat:"+date,saved);
    ok(SalatJournal.debt(db,date.plusDays(1).toString(),5).isEmpty());
    System.out.println("Prayer schedule, snooze, ledger and debts: "+checks+" passed");
 }
}
