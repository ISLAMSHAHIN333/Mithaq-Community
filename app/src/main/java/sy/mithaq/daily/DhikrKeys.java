package sy.mithaq.daily;
import android.accessibilityservice.*;
import android.view.KeyEvent;
import android.view.accessibility.AccessibilityEvent;

/** Optional hardware shortcut. No window-content, gestures or accessibility events. */
public final class DhikrKeys extends AccessibilityService {
    static volatile DhikrKeys connected;
    private final VolumeControls buttons=new VolumeControls();
    static void update(boolean enabled){
        DhikrKeys s=connected;if(s==null)return;
        if(!enabled)s.buttons.cancel();
        try{
            AccessibilityServiceInfo info=s.getServiceInfo();
            if(info==null)return;
            int mask=AccessibilityServiceInfo.FLAG_REQUEST_FILTER_KEY_EVENTS;
            if(((info.flags&mask)!=0)==enabled)return;
            if(enabled)info.flags|=mask;else info.flags&=~mask;
            s.setServiceInfo(info);
        }catch(RuntimeException ignored){}
    }
    @Override protected void onServiceConnected(){
        connected=this;
        update(VolumeControls.eligible(DhikrBubble.live));
        if(Main.visible!=null)Main.visible.emit("refresh");
    }
    @Override protected boolean onKeyEvent(KeyEvent e){return buttons.handle(e);}
    @Override public void onAccessibilityEvent(AccessibilityEvent e){}
    @Override public void onInterrupt(){buttons.cancel();}
    @Override public void onDestroy(){
        buttons.cancel();if(connected==this)connected=null;
        if(Main.visible!=null)Main.visible.emit("refresh");
        super.onDestroy();
    }
}
