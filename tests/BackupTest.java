package sy.mithaq.daily;
import org.json.*;
/** Damaged backups must be refused before the current data is erased. Needs org.json on the class path. */
public final class BackupTest {
 interface Edit{void run(JSONObject z) throws Exception;}
 static int n;
 static JSONObject good() throws Exception{
  String item="{\"id\":\"a\",\"title\":\"T\",\"text\":\"T\",\"n\":3,\"on\":true,\"ref\":\"\",\"grade\":\"\"}";
  return new JSONObject().put("name","\"test\"").put("enabled","1").put("qb","12000").put("future","").put("q","null").put("tas","null")
   .put("cfg","{\"qMin\":30,\"dMin\":10,\"amB\":420,\"amE\":660,\"pmB\":960,\"pmE\":1200,\"mode\":\"sum\",\"qOn\":true}")
   .put("az","{\"am\":["+item+"],\"pm\":["+item+"],\"d\":[],\"own\":[]}")
   .put("p","[{\"id\":\"x1\",\"name\":\"N\",\"type\":\"full\",\"from\":1,\"to\":604,\"cursor\":303,\"repeat\":3,\"step\":0,\"laps\":0,\"enabled\":true,\"visited\":[1,2,3],\"done\":3,\"start\":\"2026-12-01\"}]")
   .put("am:2026-12-29","{\"counts\":{\"a\":2},\"started\":true,\"done\":false,\"items\":["+item+"],\"history\":[\"a\",\"a\"]}")
   .put("log:2026-12-29","{\"pages\":1,\"read\":[[5,\"x1\",700]],\"by\":{\"T\":-1},\"am\":-1}")
   .put("native:2026-12-29","{\"ms\":5000,\"receipts\":{\"T\":2}}").put("mark","303").put("reader","0").put("speed","1.25");
 }
 static void is(boolean want,String name,Edit e) throws Exception{
  JSONObject z=good();e.run(z);n++;if(Backup.valid(z)!=want)throw new AssertionError(name);
 }
 static void bad(String name,Edit e) throws Exception{is(false,name,e);}
 static Edit plan(String k,Object v){return z->{JSONArray p=new JSONArray(z.getString("p"));p.getJSONObject(0).put(k,v);z.put("p",p.toString());};}
 static Edit in(String key,String k,Object v){return z->{JSONObject c=new JSONObject(z.getString(key));if(v==null)c.remove(k);else c.put(k,v);z.put(key,c.toString());};}
 public static void main(String[] args) throws Exception{
  is(true,"good",z->{});
  is(true,"salat journal",z->z.put("salat:2027-01-01","{\"fajr\":1,\"fajrPre\":2,\"dhuhr\":0,\"dhuhrAuto\":true,\"isha\":2,\"duha\":1}"));
  is(true,"salat prefs",z->z.put("salatCfg","{\"mode\":\"ask\",\"lead\":37,\"level\":85,\"duhaMin\":30,\"askAt\":\"both\"}"));
  bad("incorrect units",z->z.put("salat:2027-01-01","{\"fajrPre\":3}"));
  bad("incorrect limit",z->z.put("salatCfg","{\"lead\":0}"));
  bad("bad status",z->z.put("salat:2027-01-01","{\"duha\":2}"));
  is(true,"open Quran task",z->z.put("q","{\"pid\":\"x1\",\"page\":303,\"task\":true,\"left\":1,\"until\":1798600000000}"));
  is(true,"delayed settings",z->z.put("future","{\"day\":\"2026-12-30\",\"cfg\":"+z.getString("cfg")+",\"disable\":true}"));
  bad("one page khatma",z->{plan("to",1).run(z);plan("cursor",1).run(z);plan("visited",new JSONArray()).run(z);});
  bad("no plans",z->z.put("p","[]"));bad("no range",plan("to",null));bad("no name",plan("name",null));bad("type",plan("type","other"));
  bad("cursor",plan("cursor",605));bad("visited text",plan("visited",new JSONArray("[\"1\"]")));bad("visited twice",plan("visited",new JSONArray("[1,1]")));
  bad("visited outside",plan("visited",new JSONArray("[700]")));bad("all disabled",plan("enabled",false));bad("done",plan("done",null));bad("laps",plan("laps",-1));
  bad("whole khatma visited",z->{JSONArray v=new JSONArray();for(int i=1;i<605;i++)v.put(i);plan("visited",v).run(z);});
  bad("name",z->z.put("name","\"\""));bad("name is not text",z->z.put("name","5"));bad("broken cfg",z->z.put("cfg","{"));
  bad("qMin",in("cfg","qMin",0));bad("no qMin",in("cfg","qMin",null));bad("time order",in("cfg","amE",400));bad("mode",in("cfg","mode","x"));bad("emergency",in("cfg","emergency",0));bad("switch",in("cfg","qOn","yes"));
  bad("list",in("az","own",null));bad("item without grade",in("az","d",new JSONArray("[{\"id\":\"b\",\"title\":\"T\",\"text\":\"T\",\"n\":1,\"on\":true,\"ref\":\"\"}]")));
  bad("session",z->z.put("am:2026-12-29","{}"));bad("negative count",z->z.put("am:2026-12-29","{\"counts\":{\"a\":-1}}"));
  bad("log",z->z.put("log:2026-12-29","{\"read\":[[0]]}"));bad("log totals",z->z.put("log:2026-12-29","{\"by\":5}"));
  bad("future",z->z.put("future","{\"day\":\"2026-12-30\",\"cfg\":{}}"));bad("q",z->z.put("q","{\"pid\":\"x1\",\"page\":303}"));bad("tas",z->z.put("tas","{\"title\":\"T\"}"));bad("reader",z->z.put("reader","99"));
  for(String k:new String[]{"log:2026-12-29","native:2026-12-29","am:2026-12-29","mark","reader","p","cfg","az","name"})bad(k+" null",z->z.put(k,"null"));
  for(String k:new String[]{"p","cfg","az","name","am:2026-12-29","log:2026-12-29","mark"})for(String tail:new String[]{",null","],[1"," x","}"})bad(k+tail,z->z.put(k,z.getString(k)+tail));
  String pray="{\"name\":\"N\",\"lat\":33.51,\"lon\":36.29,\"tz\":\"Asia/Damascus\",\"method\":\"mwl\",\"asr\":1,\"high\":7,\"adj\":{\"fajr\":-2}}";
  is(true,"prayer place",z->z.put("pray",pray));is(true,"no prayer place",z->z.put("pray","null"));
  Object[][] wrong={{"lat",91},{"lat","33"},{"lon",-181},{"tz","<b>"},{"method","x"},{"asr",3},{"high",3},{"adj",new JSONObject("{\"fajr\":31}")},{"adj",null},{"name",null}};
  for(Object[] w:wrong)bad("pray."+w[0],z->{z.put("pray",pray);in("pray",(String)w[0],w[1]).run(z);});
  bad("json null",z->z.put("mark",JSONObject.NULL));bad("original",in("az","own",new JSONArray("[{\"id\":\"b\",\"title\":\"T\",\"text\":\"T\",\"n\":1,\"on\":true,\"ref\":\"\",\"grade\":\"\",\"original\":\"<b>\"}]")));
  JSONObject loose=good();loose.put("name","'te\"st'").put("mark"," 303 ");
  if(!Backup.valid(loose)||!loose.getString("name").equals("\"te\\\"st\"")||!loose.getString("mark").equals("303"))throw new AssertionError("strict form "+loose.getString("name"));
  String day=good().getString("am:2026-12-29"),cut=Backup.slim("am:2026-12-29",day,"2026-12-30");
  JSONObject left=new JSONObject(cut);
  if(left.has("items")||left.has("history")||left.getJSONObject("counts").getInt("a")!=2||!left.getBoolean("started"))throw new AssertionError("slim");
  if(!Backup.slim("am:2026-12-29",day,"2026-12-29").equals(day)||!Backup.slim("tas",day,"2026-12-30").equals(day))throw new AssertionError("slim touched open data");
  is(true,"slim day",z->z.put("am:2026-12-29",cut));
  System.out.println("Backup tests passed: "+n);
 }
}
