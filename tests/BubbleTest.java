package sy.mithaq.daily;

import android.content.SharedPreferences;
import org.json.JSONObject;
import java.util.*;
import static sy.mithaq.daily.VolumePress.*;
import static sy.mithaq.daily.StoreTest.check;

public final class BubbleTest {
    public static void main(String[] args)throws Exception{
        VolumePress k=new VolumePress();
        check(k.press(1,false,false)==PASS&&k.release(60,true)==PASS,"inactive");
        check(k.press(80,true,false)==CONSUME&&k.release(529,true)==COUNT&&k.release(531,true)==PASS,"short once");
        k.press(600,true,false);check(k.release(1050,true)==ADJUST,"boundary");
        k.press(1100,true,false);check(k.tick(1549,true)==CONSUME&&k.tick(1550,true)==ADJUST,"long");
        check(k.press(1555,true,true)==CONSUME&&k.tick(1560,true)==CONSUME&&k.tick(1690,true)==ADJUST&&k.release(1700,true)==CONSUME,"repeats");
        k.press(1900,true,false);k.cancel();check(k.release(2000,true)==CONSUME,"interrupt");
        k.press(2100,true,false);check(k.release(2200,false)==CONSUME,"incoming call");
        k.press(2400,true,false);check(k.tick(13000,true)==CONSUME&&!k.running(),"lost up");
        SharedPreferences p=StoreTest.memory(new HashMap<>());Store db=new Store(p);
        String a="2027-01-01",b="2027-01-02",name="سبحان الله";
        JSONObject z=new JSONObject().put("title",name).put("text",name).put("receipt","r");
        check(DhikrLedger.begin(db,z,a)&&!DhikrLedger.begin(db,z,a),"do not replace active");
        check(db.json("continuous").getInt("count")==1&&db.json("native:"+a).getJSONObject("receipts").getInt(name)==1,"one confirmation");
        for(int i=2;i<=1001;i++)check(DhikrLedger.count(db,a)==i,"rapid presses");
        Store resume=new Store(p);
        check(DhikrLedger.count(resume,b)==1002,"resume after midnight");
        check(db.json("native:"+a).getJSONObject("continuous").getInt(name)==1000&&db.json("native:"+b).getJSONObject("continuous").getInt(name)==1,"split days");
        check(db.get("am:"+a).isEmpty()&&db.get("pm:"+a).isEmpty(),"no credit to mandatory sessions");
        DhikrLedger.end(db,b);DhikrLedger.end(db,b);
        check(DhikrLedger.count(db,b)<0&&db.json("native:"+b).getInt("bubbleSessions")==1,"stop once");
        check(DhikrLedger.begin(db,z,b)&&!db.json("native:"+b).has("receipts"),"already acknowledged");
        DhikrLedger.end(db,b);z.remove("receipt");
        check(DhikrLedger.begin(db,z,b)&&db.json("continuous").getInt("count")==0,"manual start");
        check(DhikrLedger.size(30,999)==30&&DhikrLedger.size(30,1000)==35&&DhikrLedger.size(1,1)==26&&DhikrLedger.clamp(-2,70)==0,"fit");
        JSONObject state=BackupTest.good().put("continuous",db.get("continuous")).put("native:"+a,db.get("native:"+a)).put("bubbleOptions","{\"keys\":false,\"size\":30}");
        check(Backup.valid(state),"new backup");
        check(db.restore(new JSONObject().put("format","MITHAQ1").put("state",state).toString()),"restore");
        check(DhikrLedger.count(resume,b)<0&&new Store(p).json("continuous").getInt("count")==0,"old service dropped");
        check(!Backup.valid(state.put("continuous","{}")),"reject corrupt session");
        System.out.println("Bubble: buttons, 1000 counts, persistence, split dates and restore passed");
    }
}
