package sy.mithaq.daily;
import java.io.*;
import java.time.LocalDate;
import org.json.*;

public final class SalatParity {
    public static void main(String[] args) throws Exception{
        BufferedReader in=new BufferedReader(new InputStreamReader(System.in));
        String line;int count=0;
        while((line=in.readLine())!=null){
            JSONObject x=new JSONObject(line);
            long[] times=new SalatTimes(x.getJSONObject("p"),d->x.optBoolean("r")).day(LocalDate.parse(x.getString("d")),30);
            for(int i=0;i<6;i++){
                if(times[i]!=x.getJSONArray("t").optLong(i,0))throw new AssertionError(line+" at "+i);
                count++;
            }
        }
        if(count!=13140)throw new AssertionError("Not all cases were compared");
        System.out.println("UI and alarm timestamps agree: "+count);
    }
}
