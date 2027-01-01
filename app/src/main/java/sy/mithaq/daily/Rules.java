package sy.mithaq.daily;
/** Local time windows are in minutes. Accumulated durations are in milliseconds. */
public final class Rules {
    public static boolean within(int m,int a,int b){return m>=a && m<b;}
    public static long advance(long bank,long diff,long limit,boolean count){
        return Math.min(limit,Math.max(0,bank)+(count?Math.max(0,diff):0));
    }
    /** A broadcast resets the timer immediately. Handler delays never wake a sleeping phone. */
    public static long nextDelay(boolean awake,boolean urgent,long... deadlines){
        long delay=urgent?1000L:(awake?5000L:60000L);
        for(long deadline:deadlines)if(deadline>0)delay=Math.min(deadline,delay);
        return Math.max(50L,delay);
    }
    public static String task(boolean blocked,boolean am,boolean pm,boolean active,boolean already,
        long bank,long limit,long continuous,long grace,boolean qOn){
        if(blocked)return "";
        if(am)return "am";
        if(pm)return "pm";
        if(active&&qOn&&(already||(bank>=limit&&continuous>=grace)))return "q";
        return "";
    }
}
