package sy.mithaq.daily;

import android.content.Context;
import android.media.AudioManager;
import android.os.*;
import android.view.KeyEvent;

/** Only the two volume buttons are handled. Key events are never stored. */
final class VolumeControls {
    final Handler ui=new Handler(Looper.getMainLooper());
    final class Button implements Runnable {
        final VolumePress key=new VolumePress();
        final int dir;
        Button(int direction){dir=direction;}
        public void run(){
            DhikrBubble bubble=DhikrBubble.live;
            int op=key.tick(SystemClock.uptimeMillis(),eligible(bubble));
            if(op==VolumePress.ADJUST)adjust(bubble);
            if(key.running())ui.postDelayed(this,VolumePress.REPEAT);
        }
        void adjust(Context c){
            try{
                c.getSystemService(AudioManager.class).adjustStreamVolume(
                    AudioManager.STREAM_MUSIC,dir,AudioManager.FLAG_SHOW_UI);
            }catch(RuntimeException ignored){}
        }
        boolean event(KeyEvent e){
            DhikrBubble bubble=DhikrBubble.live;
            long time=e.getEventTime();
            if(e.getAction()==KeyEvent.ACTION_DOWN){
                boolean repeat=e.getRepeatCount()>0;
                int op=key.press(time,eligible(bubble),repeat);
                if(repeat&&e.isLongPress()&&key.tick(time,eligible(bubble))==VolumePress.ADJUST)adjust(bubble);
                if(!repeat){
                    ui.removeCallbacks(this);
                    if(op!=VolumePress.PASS)ui.postAtTime(this,time+VolumePress.HOLD);
                }
                return op!=VolumePress.PASS;
            }
            if(e.getAction()!=KeyEvent.ACTION_UP)return false;
            ui.removeCallbacks(this);
            int op=key.release(time,!e.isCanceled()&&eligible(bubble));
            if(op==VolumePress.ADJUST)adjust(bubble);
            if(op==VolumePress.COUNT)bubble.hit();
            return op!=VolumePress.PASS;
        }
    }
    static boolean eligible(DhikrBubble b){return b!=null&&b.keys&&b.allowed()&&b.attached();}
    final Button up=new Button(AudioManager.ADJUST_RAISE),down=new Button(AudioManager.ADJUST_LOWER);
    boolean handle(KeyEvent e){
        switch(e.getKeyCode()){
            case KeyEvent.KEYCODE_VOLUME_UP:return up.event(e);
            case KeyEvent.KEYCODE_VOLUME_DOWN:return down.event(e);
            default:return false;
        }
    }
    void cancel(){
        ui.removeCallbacks(up);ui.removeCallbacks(down);
        up.key.cancel();down.key.cancel();
    }
}
