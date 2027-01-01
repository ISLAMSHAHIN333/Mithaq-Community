package sy.mithaq.daily;

/** A short press counts on release. Long press changes volume, never both. */
final class VolumePress {
    static final int PASS=0,CONSUME=1,COUNT=2,ADJUST=3;
    static final long HOLD=450,REPEAT=140;
    private boolean down,held,cancelled;
    private long began,last;
    int press(long ms,boolean eligible,boolean repeat){
        if(repeat)return down?CONSUME:PASS;
        down=eligible;held=cancelled=false;began=ms;
        return down?CONSUME:PASS;
    }
    int tick(long ms,boolean eligible){
        if(!down)return PASS;
        if(!eligible||ms-began>10000)cancelled=true;
        if(cancelled||ms-began<HOLD||(held&&ms-last<REPEAT))return CONSUME;
        held=true;last=ms;return ADJUST;
    }
    int release(long ms,boolean eligible){
        if(!down)return PASS;
        down=false;
        if(!eligible||cancelled||held||ms<began)return CONSUME;
        return ms-began>=HOLD?ADJUST:COUNT;
    }
    void cancel(){cancelled=true;}
    boolean running(){return down&&!cancelled;}
}
