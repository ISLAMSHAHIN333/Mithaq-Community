package sy.mithaq.daily;
import java.time.*;
import org.json.JSONObject;

/** Same calculation and rounding as prayer.js, including the selected city's local date. */
final class SalatTimes {
    interface Ramadan {boolean on(LocalDate d);}
    static final String[] AR={"الفجر","الشروق","الظهر","العصر","المغرب","العشاء","الضحى"};
    static final String[] KEYS={"fajr","sunrise","dhuhr","asr","maghrib","isha","duha"};
    static final long MIN=60000L,DAY=86400000L;
    static final double R=Math.PI/180;
    final double lat,lon;
    final int asr,high;
    final String method;
    final ZoneId zone;
    final Ramadan ramadan;
    final int[] adj=new int[6];
    SalatTimes(JSONObject p,Ramadan calendar){
        lat=p.optDouble("lat");lon=p.optDouble("lon");
        if(!(Math.abs(lat)<=90&&Math.abs(lon)<=180))throw new IllegalArgumentException();
        zone=ZoneId.of(p.optString("tz"));method=p.optString("method","mwl");
        high=p.optInt("high")==2?2:7;asr=p.optInt("asr")==2?2:1;
        JSONObject delta=p.optJSONObject("adj");
        for(int i=0;i<6;i++)adj[i]=delta==null?0:Math.min(30,Math.max(-30,delta.optInt(KEYS[i])));
        ramadan=calendar;
    }
    LocalDate date(long ms){return Instant.ofEpochMilli(ms).atZone(zone).toLocalDate();}
    private double at(long base,int side,double angle){
        double t=base+(720-4*lon)*MIN, f=lat*R;
        for(int i=0;i<6;i++){
            double T=(("tr".equals(method)?base:t)/DAY+2440587.5-2451545)/36525;
            double L=(280.46646+T*(36000.76983+T*.0003032))%360*R,m=(357.52911+T*(35999.05029-T*.0001537))*R;
            double e=.016708634-T*(.000042037+T*.0000001267),o=(125.04-1934.136*T)*R;
            double c=(Math.sin(m)*(1.914602-T*(.004817+T*.000014))+Math.sin(2*m)*(.019993-T*.000101)+Math.sin(3*m)*.000289)*R;
            double l=L+c-(.00569+.00478*Math.sin(o))*R,x=(23.4392911-T*.0130042+.00256*Math.cos(o))*R,y=Math.pow(Math.tan(x/2),2);
            double dec=Math.asin(Math.sin(x)*Math.sin(l)),eq=4/R*(y*Math.sin(2*L)-2*e*Math.sin(m)+4*e*y*Math.sin(m)*Math.cos(2*L)-.5*y*y*Math.sin(4*L)-1.25*e*e*Math.sin(2*m));
            double h=0;
            if(side!=0){
                double alt=angle<0?Math.atan(1/(asr+Math.tan(Math.abs(f-dec)))):-angle*R;
                double ratio=(Math.sin(alt)-Math.sin(f)*Math.sin(dec))/(Math.cos(f)*Math.cos(dec));
                if(!(Math.abs(ratio)<=1))return Double.NaN;
                h=Math.acos(ratio)/R;
            }
            t=base+(720-4*lon-eq+side*4*h)*MIN;
        }
        return t;
    }
    boolean high(double angle){return Math.abs(lat)>48||Math.abs(lat)+angle+23.44>=90;}
    long[] day(LocalDate d,int offset){
        long base=d.toEpochDay()*DAY;
        LocalDate noon=date((long)at(base,0,0));
        if(!d.equals(noon))base+=noon.isBefore(d)?DAY:-DAY;
        double rise=at(base,-1,.833),set=at(base,1,.833);
        double[] a={Double.NaN,rise,at(base,0,0),at(base,1,-1),set,Double.NaN};
        if(!Double.isNaN(rise)&&!Double.isNaN(set)){
            double angle="uq".equals(method)?18.5:"egypt".equals(method)?19.5:18;
            a[0]=at(base,-1,angle);
            if(Double.isNaN(a[0])||high(angle)){
                double prev=at(base-DAY,1,.833);
                double limit=rise-(rise-(Double.isNaN(prev)?set-DAY:prev))/high;
                if(Double.isNaN(a[0])||a[0]<limit)a[0]=limit;
            }
            if("uq".equals(method))a[5]=set+(ramadan.on(d)?120:90)*MIN;
            else{
                angle="egypt".equals(method)?17.5:17;
                a[5]=at(base,1,angle);
                if(Double.isNaN(a[5])||high(angle)){
                    double next=at(base+DAY,-1,.833);
                    double limit=set+((Double.isNaN(next)?rise+DAY:next)-set)/high;
                    if(Double.isNaN(a[5])||a[5]>limit)a[5]=limit;
                }
            }
        }
        long[] times=new long[8];
        int[] correction="tr".equals(method)?new int[]{0,-7,5,4,7,0}:new int[6];
        for(int i=0;i<6;i++)if(!Double.isNaN(a[i]))times[i]=Math.round(a[i]/MIN+adj[i]+correction[i])*MIN;
        long begin=Math.max(times[1]+offset*MIN,Math.round(rise/MIN+20)*MIN);
        times[7]=Math.min(times[2],Math.round(a[2]/MIN)*MIN)-20*MIN;
        if(times[1]!=0&&begin<times[7])times[6]=begin;
        return times;
    }
}
