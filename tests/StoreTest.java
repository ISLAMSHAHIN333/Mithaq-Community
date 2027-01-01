package sy.mithaq.daily;
import android.content.SharedPreferences;
import java.lang.reflect.Proxy;
import java.util.*;
import org.json.*;
/** Restore against the real Store with preferences kept in a map. Class path: org.json first, then android.jar. */
public final class StoreTest {
 static boolean full; /* like Android on a full disk: memory changes, commit answers false */
 static SharedPreferences memory(Map<String,Object> data){
  return (SharedPreferences)Proxy.newProxyInstance(StoreTest.class.getClassLoader(),new Class<?>[]{SharedPreferences.class},(o,m,a)->{
   switch(m.getName()){
    case "getAll":return new HashMap<>(data);
    case "getString":return data.containsKey(a[0])?data.get(a[0]):a[1];
    case "edit":return editor(data);
    default:throw new UnsupportedOperationException(m.getName());
   }});
 }
 /** Like Android: clear first, then the other changes, all at once on apply or commit. */
 static SharedPreferences.Editor editor(Map<String,Object> data){
  Map<String,Object> changes=new HashMap<>();boolean[] clear={false};
  return (SharedPreferences.Editor)Proxy.newProxyInstance(StoreTest.class.getClassLoader(),new Class<?>[]{SharedPreferences.Editor.class},(o,m,a)->{
   switch(m.getName()){
    case "clear":clear[0]=true;return o;
    case "putString":changes.put((String)a[0],a[1]);return o;
    case "remove":changes.put((String)a[0],null);return o;
    case "apply":case "commit":
     if(clear[0])data.clear();
     changes.forEach((k,v)->{if(v==null)data.remove(k);else data.put(k,v);});
     return m.getName().equals("commit")?(Object)!full:null;
    default:throw new UnsupportedOperationException(m.getName());
   }});
 }
 static void check(boolean ok,String what){if(!ok)throw new AssertionError(what);}
 public static void main(String[] args) throws Exception{
  Map<String,Object> data=new HashMap<>();SharedPreferences p=memory(data);
  Store service=new Store(p),screen=new Store(p);
  service.put("qb",900000);service.put("name","\"old\"");
  Map<String,Object> before=new HashMap<>(data);
  String file=new JSONObject().put("format","MITHAQ1").put("state",BackupTest.good()).toString();
  for(String bad:new String[]{file+file,file+"\n"+file,file+",",file+" x","["+file+"]","",file.substring(0,file.length()-1)}){
   check(!screen.restore(bad),"refused file");check(data.equals(before),"data kept");
  }
  service.put("qb",900001);check(service.num("qb")==900001,"a refused file must not block saving");
  check(screen.restore(file+"\n"),"good file");
  check(new Store(p).num("qb")==12000&&new Store(p).get("name").equals("\"test\"")&&new Store(p).num("enabled")==0,"restored values");
  Map<String,Object> restored=new HashMap<>(data);
  service.put("qb",900000);service.add("ms",5000);service.rollover();screen.put("p","[]");
  check(data.equals(restored),"late writes of the old service and screen");
  Store fresh=new Store(p);fresh.put("qb",13000);check(fresh.num("qb")==13000,"new screen saves");
  check(fresh.restore(file)&&new Store(p).num("qb")==12000,"second restore");
  fresh=new Store(p);fresh.put("qb",777);fresh.put("name","\"kept\"");before=new HashMap<>(data);
  full=true;check(!fresh.restore(file)&&fresh.unsaved,"full disk is reported");full=false;
  check(data.equals(before),"full disk: old data back");
  fresh.put("qb",778);check(new Store(p).num("qb")==778&&new Store(p).get("name").equals("\"kept\""),"full disk: saving goes on");
  check(!fresh.restore("x")&&!fresh.unsaved,"bad file is not a full disk");
  check(fresh.restore(file)&&!fresh.unsaved&&new Store(p).num("qb")==12000,"restore after space was freed");
  System.out.println("Store tests passed");
 }
}
