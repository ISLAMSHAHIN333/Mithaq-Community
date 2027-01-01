package sy.mithaq.daily;
import java.util.*;
import org.json.*;

/** Checks a whole backup before anything is erased. No Android classes, so tests/BackupTest.java runs on plain Java. */
final class Backup {
    static final Set<String> TYPES=new HashSet<>(Arrays.asList("full","fixed","repeat","sura","range","random"));
    static final class Bad extends Exception{Bad(String s){super(s);}}
    static void need(boolean ok,String what) throws Bad{if(!ok)throw new Bad(what);}
    static double number(Object v,double lo,double hi,String what) throws Bad{
        need(v instanceof Number,what);double d=((Number)v).doubleValue();need(d>=lo&&d<=hi,what);return d;
    }
    static int whole(Object v,int lo,int hi,String what) throws Bad{
        double d=number(v,lo,hi,what);need(d==Math.rint(d),what);return (int)d;
    }
    static JSONObject object(Object v,String what) throws Bad{need(v instanceof JSONObject,what);return (JSONObject)v;}
    static JSONArray list(Object v,String what) throws Bad{need(v instanceof JSONArray,what);return (JSONArray)v;}
    static String text(Object v,String what) throws Bad{need(v instanceof String,what);return (String)v;}
    /** Saved values are JSON written as text; the whole text must be one value.
        This parser is more lenient than the one in the interface, so the checked value is written back in strict form. */
    static Object parse(JSONObject z,String k) throws Bad{
        String s=text(z.opt(k),k);
        try{
            JSONTokener t=new JSONTokener(s);Object v=t.nextValue();need(t.nextClean()==0,k);
            String strict=new JSONArray().put(v).toString();need(strict!=null,k);
            z.put(k,strict.substring(1,strict.length()-1));return v;
        }catch(JSONException e){throw new Bad(k);}
    }
    /** A backup file is one object and nothing after it. */
    static JSONObject file(String s){
        try{
            JSONTokener t=new JSONTokener(s);Object v=t.nextValue();
            if(v instanceof JSONObject&&t.nextClean()==0)return (JSONObject)v;
        }catch(JSONException ignored){}
        return new JSONObject();
    }
    static boolean empty(JSONObject z,String k){return !z.has(k)||"".equals(z.opt(k));}
    /** Only a closed task or counter is stored as null. */
    static boolean closed(JSONObject z,String k){return empty(z,k)||"null".equals(z.opt(k));}

    static void config(JSONObject c) throws Bad{
        Object[][] limits={{"qMin",10,120},{"dMin",3,60},{"grace",0,60},{"seconds",1,1800},{"pages",1,604},{"ring",10,600},{"gap",100,3000},{"emergency",1,60},{"rest",1,120},{"goal",1,3650},{"dGoal",1,1000000}};
        need(c.has("qMin")&&c.has("dMin"),"cfg");
        for(Object[] l:limits)if(c.has((String)l[0]))whole(c.opt((String)l[0]),(Integer)l[1],(Integer)l[2],"cfg."+l[0]);
        for(String k:new String[]{"qOn","dOn","amOn","pmOn","vib","sound","popup","volKeys","auto","night"})if(c.has(k))need(c.opt(k) instanceof Boolean,"cfg."+k);
        if(c.has("mode"))need(Arrays.asList("sum","session","wall").contains(c.opt("mode")),"cfg.mode");
        int[] t={420,660,960,1200};String[] n={"amB","amE","pmB","pmE"};
        for(int i=0;i<4;i++)if(c.has(n[i]))t[i]=whole(c.opt(n[i]),0,1439,"cfg."+n[i]);
        need(t[0]<t[1]&&t[1]<=t[2]&&t[2]<t[3],"cfg.time");
    }
    static void entries(JSONArray a,String what) throws Bad{
        Set<String> seen=new HashSet<>();
        for(int i=0;i<a.length();i++){
            JSONObject d=object(a.opt(i),what);String id=text(d.opt("id"),what);
            need(id.matches("[A-Za-z0-9_-]+")&&seen.add(id),what+".id");
            for(String k:new String[]{"title","text","grade","ref"})text(d.opt(k),what+"."+k);
            whole(d.opt("n"),1,1000000,what+".n");need(d.opt("on") instanceof Boolean,what+".on");
            if(d.has("original"))whole(d.opt("original"),1,1000000,what+".original");
        }
    }
    static void library(JSONObject az) throws Bad{for(String k:new String[]{"am","pm","d","own"})entries(list(az.opt(k),"az."+k),"az."+k);}
    static void plans(JSONArray plans) throws Bad{
        need(plans.length()>0,"p");Set<String> ids=new HashSet<>();boolean on=false;
        for(int i=0;i<plans.length();i++){
            JSONObject a=object(plans.opt(i),"p");String id=text(a.opt("id"),"p.id"),type=text(a.opt("type"),"p.type");
            need(id.matches("[a-z0-9]+")&&ids.add(id),"p.id");need(TYPES.contains(type),"p.type");text(a.opt("name"),"p.name");
            need(a.opt("enabled") instanceof Boolean,"p.enabled");on|=a.optBoolean("enabled");
            int from=whole(a.opt("from"),1,604,"p.from"),to=whole(a.opt("to"),from,604,"p.to");
            whole(a.opt("cursor"),from,to,"p.cursor");
            if("full".equals(type))need(from==1&&to==604,"p.range");
            if("fixed".equals(type))need(from==to,"p.range");
            if("sura".equals(type))whole(a.opt("sura"),1,114,"p.sura");
            whole(a.opt("repeat"),1,1000,"p.repeat");
            for(String k:new String[]{"step","laps","done"})whole(a.opt(k),0,Integer.MAX_VALUE,"p."+k);
            JSONArray v=list(a.opt("visited"),"p.visited");Set<Integer> pages=new HashSet<>();
            for(int j=0;j<v.length();j++)need(pages.add(whole(v.opt(j),from,to,"p.visited")),"p.visited");
            /* A complete round is always closed at once, so a full list can only be damage. */
            need(pages.size()<=to-from,"p.visited");
        }
        need(on,"p.enabled");
    }
    static void counts(JSONObject o,String what) throws Bad{
        for(Iterator<String> i=o.keys();i.hasNext();)whole(o.opt(i.next()),0,Integer.MAX_VALUE,what);
    }
    static void session(JSONObject s,String what) throws Bad{
        counts(object(s.opt("counts"),what),what);
        if(s.has("items"))entries(list(s.opt("items"),what),what);
        if(s.has("history")){JSONArray h=list(s.opt("history"),what);for(int i=0;i<h.length();i++)text(h.opt(i),what);}
        for(String k:new String[]{"started","done","empty"})if(s.has(k))need(s.opt(k) instanceof Boolean,what);
    }
    /** Day totals. A negative credit is tolerated: 1.2 could write one when undoing after midnight. */
    static void log(JSONObject o,String what) throws Bad{
        for(Iterator<String> i=o.keys();i.hasNext();){
            String k=i.next();Object v=o.opt(k);
            if("by".equals(k)||"receipts".equals(k)||"continuous".equals(k)){
                JSONObject by=object(v,what);for(Iterator<String> j=by.keys();j.hasNext();)number(by.opt(j.next()),-1e12,1e12,what);
            }else if("read".equals(k)){
                JSONArray r=list(v,what);
                for(int j=0;j<r.length();j++){JSONArray x=list(r.opt(j),what);whole(x.opt(0),1,604,what);text(x.opt(1),what);whole(x.opt(2),0,1439,what);}
            }else number(v,-1e12,1e12,what);
        }
    }
    static void check(JSONObject z) throws Bad{
        need(!text(parse(z,"name"),"name").trim().isEmpty(),"name");
        config(object(parse(z,"cfg"),"cfg"));library(object(parse(z,"az"),"az"));plans(list(parse(z,"p"),"p"));
        List<String> keys=new ArrayList<>();for(Iterator<String> it=z.keys();it.hasNext();)keys.add(it.next());
        for(String k:keys){
            if(empty(z,k))continue;
            if(k.matches("(am|pm):[0-9-]+"))session(object(parse(z,k),k),k);
            else if(k.equals("continuous")){
                JSONObject c=object(parse(z,k),k);
                String title=text(c.opt("title"),k).trim(),body=text(c.opt("text"),k).trim();
                need(!title.isEmpty()&&title.length()<=256&&!body.isEmpty()&&body.length()<=16000,k);
                whole(c.opt("count"),0,999999999,k);
            }else if(k.equals("bubbleOptions")){
                JSONObject c=object(parse(z,k),k);
                if(c.has("size"))whole(c.opt("size"),26,42,k);
                if(c.has("opacity"))whole(c.opt("opacity"),40,100,k);
                for(String f:new String[]{"vib","keys"})if(c.has(f))need(c.opt(f) instanceof Boolean,k);
            }else if(k.startsWith("salat:")){
                need(k.matches("salat:[0-9]{4}-[0-9]{2}-[0-9]{2}"),k);
                JSONObject r=object(parse(z,k),k);
                for(Iterator<String> it=r.keys();it.hasNext();){
                    String name=it.next();Object v=r.opt(name);
                    if(name.matches("fajr|dhuhr|asr|maghrib|isha|duha"))whole(v,0,"duha".equals(name)?1:2,k);
                    else if(name.matches("fajrPre|dhuhrPre|dhuhrPost|maghribPost|ishaPost"))need(whole(v,0,name.equals("dhuhrPre")?4:2,k)%2==0,k);
                    else if(name.matches("(fajr|dhuhr|asr|maghrib|isha|duha)(Later|At)"))number(v,0,9e15,k);
                    else if(name.matches("(fajr|dhuhr|asr|maghrib|isha)Auto"))need(v instanceof Boolean,k);
                    else throw new Bad(k);
                }
            }
            else if(k.matches("(log|native):[0-9-]+"))log(object(parse(z,k),k),k);
        }
        if(!empty(z,"future")){
            JSONObject f=object(parse(z,"future"),"future");need(text(f.opt("day"),"future").matches("[0-9]{4}-[0-9]{2}-[0-9]{2}"),"future");
            if(f.has("cfg"))config(object(f.opt("cfg"),"future"));
            if(f.has("az"))library(object(f.opt("az"),"future"));
        }
        if(!closed(z,"q")){
            JSONObject q=object(parse(z,"q"),"q");text(q.opt("pid"),"q");whole(q.opt("page"),1,604,"q");whole(q.opt("left"),1,604,"q");number(q.opt("until"),0,1e15,"q");
        }
        if(!closed(z,"tas")){
            JSONObject t=object(parse(z,"tas"),"tas");text(t.opt("title"),"tas");text(t.opt("text"),"tas");
            for(String k:new String[]{"count","goal","currentDay"})whole(t.opt(k),0,Integer.MAX_VALUE,"tas");
        }
        if(!closed(z,"salatCfg")){
            JSONObject cfg=object(parse(z,"salatCfg"),"salatCfg");
            for(Iterator<String> it=cfg.keys();it.hasNext();){
                String k=it.next();Object v=cfg.opt(k);
                if(k.equals("lead"))whole(v,1,90,k);
                else if(k.equals("after"))whole(v,0,120,k);
                else if(k.equals("level"))whole(v,1,100,k);
                else if(k.equals("duhaMin"))whole(v,20,240,k);
                else if(k.equals("mode"))need(text(v,k).matches("ask|note|off"),k);
                else if(k.equals("askAt"))need(text(v,k).matches("end|start|both"),k);
                else need(k.matches("on|fajr|dhuhr|asr|maghrib|isha|duha|panel|pre|at|adhan|quiet|sound|vibrate")&&v instanceof Boolean,k);
            }
        }
        if(!closed(z,"pray")){
            JSONObject a=object(parse(z,"pray"),"pray");need(text(a.opt("name"),"pray").length()<=60,"pray");
            number(a.opt("lat"),-90,90,"pray");number(a.opt("lon"),-180,180,"pray");
            need(text(a.opt("tz"),"pray").matches("[A-Za-z0-9_+/-]{1,60}"),"pray");
            need(text(a.opt("method"),"pray").matches("mwl|uq|egypt|tr"),"pray");
            whole(a.opt("asr"),1,2,"pray");int high=whole(a.opt("high"),2,7,"pray");need(high==2||high==7,"pray");
            JSONObject adj=object(a.opt("adj"),"pray");for(Iterator<String> i=adj.keys();i.hasNext();)whole(adj.opt(i.next()),-30,30,"pray");
        }
        if(!empty(z,"mark"))whole(parse(z,"mark"),1,604,"mark");
        if(!empty(z,"reader"))whole(parse(z,"reader"),0,11,"reader");
        if(!empty(z,"font"))number(parse(z,"font"),10,80,"font");
        if(!empty(z,"speed"))number(parse(z,"speed"),.5,2,"speed");
        if(!empty(z,"repeatV"))whole(parse(z,"repeatV"),1,100,"repeatV");
    }
    /** Finished days need their totals only; the full dhikr texts made storage and backups grow every day. */
    static String slim(String key,String value,String today){
        if(!key.matches("(am|pm):[0-9-]+")||key.substring(3).compareTo(today)>=0||!(value.contains("\"items\"")||value.contains("\"history\"")))return value;
        try{JSONObject d=new JSONObject(value);d.remove("items");d.remove("history");return d.toString();}catch(JSONException e){return value;}
    }
    /** Also rewrites every checked value of z in strict form. */
    static boolean valid(JSONObject z){try{check(z);return true;}catch(Bad e){return false;}}
}
