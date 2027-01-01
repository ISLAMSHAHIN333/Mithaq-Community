#!/usr/bin/env bash
# Reminder lifecycle on a real Android system image: tests/device.sh app.apk [part] (rootable emulator only).
# Parts do not depend on each other: life, sound, rest. Without one, everything runs.
set -uo pipefail
P=sy.mithaq.app; O=device-out; PART=${2:-all}; mkdir -p $O; bad=0; miss=0; boots=0
sh(){ adb shell "$@"; }
service(){ sh dumpsys activity services $P | grep -q 'isForeground=true'; }
# -a: the dump holds other apps' texts, and one odd byte makes grep hide every later line.
records(){ sh dumpsys notification --noredact | grep -a 'NotificationRecord(' | grep -a "pkg=$P "; }
note(){ records | grep -a "id=$1 " >/dev/null; }
# Absent only counts when the permanent service notification (10) is visible in the same dump.
# While the app is open its task card is grouped so that it stays in the list and does not drop over the top bar.
calm(){ records | grep -a "id=11 " | grep -aq 'groupKey=open'; }
loud(){ local r; r=$(records | grep -a "id=11 "); [ -n "$r" ] && ! grep -aq 'groupKey=open' <<<"$r"; }
nonote(){ local r; r=$(records); grep -aq 'id=10 ' <<<"$r" && ! grep -aq "id=$1 " <<<"$r"; }
pref(){ sh cat /data/data/$P/shared_prefs/mithaq.xml | tr -d '\r' | grep "name=\"$1\"" || true; }
until_ok(){ local n=$1; shift; for((i=0;i<n;i++)); do "$@" && return 0; sleep 1; done; return 1; }
check(){ local name=$1 t=$SECONDS; shift; if until_ok "${WAIT:-40}" "$@"; then echo "PASS $name ($((SECONDS-t))s)"; else echo "FAIL $name"; bad=1; sh screencap -p > "$O/fail-${name// /-}.png"; sh dumpsys notification --noredact > "$O/fail-${name// /-}.txt"; adb logcat -d -t 4000 > "$O/fail-${name// /-}.log"; sh dumpsys audio > "$O/fail-${name// /-}.audio.txt"; records | cut -c1-200; fi; }
# Error dialogs are hidden below, so a freeze of our own app is looked up in the event log.
# The logs must be readable first: a lost connection is not a pass.
nocrash(){ local c e; c=$(adb logcat -d -b crash | tr -d '\0') && e=$(adb logcat -d -b events | tr -d '\0') && [ -n "$e" ] || return 1
 ! grep -aq "Process: $P" <<<"$c" && ! grep -aq "am_anr.*$P" <<<"$e"; }
part(){ [ $PART = all ] || [ $PART = $1 ]; }
# Every section prints the device's own time, so that a crash line below can be placed.
section(){ echo "== $1 [$(sh date '+%m-%dT%H:%M:%S' | tr -d '\r')]"; }
# crashcheck <name>: on failure the lines that caused it are printed and the whole log is kept. A restart empties the logs.
crashcheck(){ check "$1" nocrash; local f="$O/crash-${1// /-}"
 nocrash && return 0
 adb logcat -d -b crash > $f.txt; adb logcat -d -b events > $f-events.txt; adb logcat -d > $f-main.txt
 sh dumpsys dropbox --print > $f-dropbox.txt 2>&1; adb pull /data/anr $f-anr >/dev/null 2>&1
 echo "crash evidence: $(grep -ac . $f-events.txt) event lines read"; grep -a -A12 "Process: $P" $f.txt | cut -c1-240 | head -40
 grep -aE "am_(anr|crash|proc_died|kill).*$P" $f-events.txt | cut -c1-300 | head -20; }
radio(){ sh getprop gsm.sim.state | grep -q LOADED && [ -n "$(sh getprop gsm.operator.alpha | tr -d '\r,')" ]; }
ringing(){ sh dumpsys telephony.registry | grep -aq 'mCallState=1'; }
answered(){ sh dumpsys telephony.registry | grep -aq 'mCallState=2'; }
idle(){ local r; r=$(sh dumpsys telephony.registry | tr -d '\0'); grep -aq 'mCallState=0' <<<"$r" && ! grep -aq 'mCallState=[12]' <<<"$r"; }
unlock(){ sh input keyevent KEYCODE_WAKEUP; sh wm dismiss-keyguard; sh svc power stayon true; }
booted(){ [ "$(sh getprop sys.boot_completed 2>/dev/null | tr -d '\r')" = 1 ]; }
root(){ adb root >/dev/null; sleep 2; adb wait-for-device; }
# state [enabled 1] [morning true]: morning wird covers the whole day and holds one dhikr counted once.
state(){
 sh am force-stop $P; local owner; owner=$(sh stat -c %u /data/data/$P | tr -d '\r')
 cat > $O/mithaq.xml <<X
<?xml version='1.0' encoding='utf-8' standalone='yes' ?>
<map>
<string name="name">"test"</string><string name="enabled">${1:-1}</string>
<string name="cfg">{"amOn":${2:-true},"amB":0,"amE":1440,"pmOn":false,"qOn":false,"dOn":false,"emergency":3,"rest":5,"sound":false}</string>
${3:-}
<string name="az">{"am":[{"id":"t1","title":"T","text":"T","n":1,"on":true,"ref":"","grade":""}],"pm":[],"d":[],"own":[]}</string>
</map>
X
 adb push $O/mithaq.xml /data/local/tmp/m.xml >/dev/null
 local i; for i in 1 2 3; do
 sh "mkdir -p /data/data/$P/shared_prefs && cp /data/local/tmp/m.xml /data/data/$P/shared_prefs/mithaq.xml && chown -R $owner:$owner /data/data/$P/shared_prefs && chmod 771 /data/data/$P/shared_prefs && chmod 660 /data/data/$P/shared_prefs/mithaq.xml && restorecon -R /data/data/$P/shared_prefs"
 # A copy of the app that came back in between would write its old state over this one.
 [ -z "$(sh pidof $P | tr -d '\r')" ] && return 0; echo "app came back while its state was written ($i)"; sh am force-stop $P; sleep 1
 done
}
launch(){ sh am start -W -n $P/sy.mithaq.daily.Main >/dev/null; }
spot(){ sh uiautomator dump /sdcard/u.xml >/dev/null 2>&1; sh cat /sdcard/u.xml | python3 -I -c '
import re,sys
for n in re.findall(r"<node[^>]*>",sys.stdin.read()):
    if sys.argv[1] in n:
        a,b,c,d=map(int,re.search(r"bounds=.\[(\d+),(\d+)\]\[(\d+),(\d+)\]",n).groups())
        if c>a and d>b: print((a+c)//2,(b+d)//2); break' "$1"; }
# A frozen system app puts its dialog over ours and swallows every touch. Ours is left alone: that is a real failure.
undialog(){ local w; w=$(sh dumpsys window | tr -d '\r' | grep -a mCurrentFocus | grep -aoE 'Application (Not Responding|Error): [A-Za-z0-9_.]+' | head -1); w=${w##*: }
 [ -z "$w" ] || [ "$w" = $P ] && return 0
 echo "closing the dialog of $w"; sh am force-stop "$w"; sleep 1
 w=$(spot aerr_wait); [ -z "$w" ] || sh input tap $w; }
tap(){ local at i; for((i=0;i<15;i++)); do undialog; at=$(spot "$1"); [ -n "$at" ] && { sh input tap $at; return 0; }; sleep 2; done; echo "not on screen: $1"; sh screencap -p > "$O/missing-$((++miss)).png"; return 1; }
# player <started|paused>: state of our own MediaPlayer as the system sees it (Android 10 words the line differently).
player(){ sh dumpsys audio | grep -a 'type:android.media.MediaPlayer' | grep -a "u/pid:$owner/" | grep -aq "state:$1"; }
# The same player object before and after a call means the recitation was paused, not reloaded.
piid(){ sh dumpsys audio | grep -a 'type:android.media.MediaPlayer' | grep -a "u/pid:$owner/" | grep -aoE '(piid|ID):[0-9]+' | tail -1; } # Android 10 writes ID:
same_player(){ [ -n "$1" ] && [ "$(piid)" = "$1" ]; }
# Position in seconds as the app shows it. Read while paused: a moving clock keeps uiautomator waiting.
position(){ local i p; for((i=0;i<6;i++)); do sh uiautomator dump /sdcard/u.xml >/dev/null 2>&1; p=$(sh cat /sdcard/u.xml | python3 -I -c '
import re,sys
m=re.search(r"(\d+):(\d\d)\s*/\s*\d+:\d\d",sys.stdin.buffer.read().decode("utf-8","replace"))
if m: print(int(m[1])*60+int(m[2]))'); [ -n "$p" ] && { echo "$p"; return 0; }; sleep 1; done; return 1; }
near(){ [ -n "$1" ] && [ -n "$2" ] && [ $(($1-$2)) -ge -$3 ] && [ $(($1-$2)) -le $3 ]; }
dial(){ adb emu gsm call 5551234 >/dev/null; check "$1" ringing; }
answer(){ adb emu gsm accept 5551234 >/dev/null; check "$1" answered; }
hang(){ adb emu gsm cancel 5551234 >/dev/null; check "$1" idle; }
is_mode(){ sh dumpsys audio | tr -d '\r' | grep -aqx -- "- mode (internal) = $1"; }
# ringer <SILENT|VIBRATE|NORMAL>: volume 0 means vibrate on some images and nothing on others, so the mode is always read
# back. The last resort is the saved setting, which the system reads when it starts.
ringer(){ local n; case $1 in SILENT) n=0;; VIBRATE) n=1;; *) n=2;; esac
 sh cmd audio set-ringer-mode $1 >/dev/null 2>&1; until_ok 3 is_mode $1 && return 0
 sh settings put global mode_ringer $n; sleep 5; restart; until_ok 20 is_mode $1; }
restart(){ crashcheck "no crash before restart $((++boots))"; adb reboot; sleep 15; adb wait-for-device; until_ok 240 booted; root; unlock; until_ok 120 radio; adb logcat -G 8M; }
in_settings(){ sh dumpsys activity activities | grep -a 'ResumedActivity' | grep -aqi 'com.android.settings'; }
held(){ pref hold | grep -Eq '>[1-9][0-9]+<'; }
finished(){ pref "am:$(sh date +%Y-%m-%d | tr -d '\r')" | grep -Eq 'done(&quot;|"):true'; }

if [ "$PART" = bubble ] && [ -f Mithaq-1.6.apk ]; then
 section 'upgrade from 1.6'
 adb install Mithaq-1.6.apk || exit 1
 root
 state 0 false '<string name="native:2026-12-29">{"receipts":{"Upgrade":15}}</string>'
 adb install -r "$1" || exit 1
 pref native:2026-12-29 | grep -q Upgrade || exit 1
 echo "PASS signed in-place upgrade with previous preferences"
else
 adb install -r "$1" || exit 1
fi
root
# Repeat the full size lifecycle run with a narrower screen. SwiftShader
# shares CPU with Android. Disable OS transitions, not app rendering.
# Keep Android's actual input timeout and the ANR checks in both runs.
if part life; then
 for scale in window_animation_scale transition_animation_scale animator_duration_scale; do sh settings put global "$scale" 0; done
 if [ "${3:-1}" = 2 ]; then sh wm size 720x1640; sh wm density 300; fi
 sh wm size
fi
# The emulator's own launcher may freeze while it starts; its dialog would cover the app and swallow every touch.
# As far as we know the setting is only read again when the configuration changes, hence the short night mode.
sh settings put global hide_error_dialogs 1; sh cmd uimode night yes >/dev/null; sleep 1; sh cmd uimode night no >/dev/null
# The image's own setup app froze once and covered ours; mark its work as done, then switch it off.
sh settings put global device_provisioned 1; sh settings put secure user_setup_complete 1
sh am force-stop com.google.android.googlesdksetup; sh pm disable-user --user 0 com.google.android.googlesdksetup >/dev/null 2>&1
until_ok 120 radio && echo 'radio ready' || echo 'radio NOT ready'
adb logcat -G 8M; adb logcat -c; unlock
SDK=$(sh getprop ro.build.version.sdk | tr -d '\r')
[ "$SDK" -ge 33 ] && sh pm grant $P android.permission.POST_NOTIFICATIONS
# This emulator represents the user opting in to detection during silent ringing.
if [ "$SDK" -ge 31 ]; then sh pm grant $P android.permission.READ_PHONE_STATE || exit 1; fi
sh appops set $P SYSTEM_ALERT_WINDOW allow; sh appops set $P SCHEDULE_EXACT_ALARM allow 2>/dev/null

if part life; then
section 'start'; state; launch
check 'service in foreground' service; check 'task notification shown' note 11
for round in 1 2 3; do
 section "phone call $round"; adb emu gsm call 5551234 >/dev/null
 check "emulator rings $round" ringing
 check "call removes the task $round" nonote 11
 adb emu gsm cancel 5551234 >/dev/null; check "emulator call ended $round" idle; check "task returns after the call $round" note 11
done
section 'task card, app open and in the background'; state; sh appops set $P SYSTEM_ALERT_WINDOW deny; launch
check 'open app shows the task without a banner' calm
sh input keyevent KEYCODE_HOME; sleep 2; dial 'emulator rings in the background'; check 'call removes the background task' nonote 11
hang 'call in the background ended'; check 'background task returns with a banner' loud; sh screencap -p > $O/background-task.png
launch; check 'opening the app takes the banner away' calm; sh appops set $P SYSTEM_ALERT_WINDOW allow
section 'emergency'; launch; at=''
for((i=0;i<15;i++)); do undialog; at=$(spot طوارئ); [ -n "$at" ] && break; sleep 2; done
echo "button at: ${at:-not found}"; sh screencap -p > $O/task.png
# A stationary long press is DOWN, elapsed time, UP. An input swipe produces an
# unbounded stream of synthetic MOVE events even for identical coordinates.
if [ -n "$at" ] && [ "$SDK" -ge 31 ]; then
 sh input motionevent DOWN $at || exit 1
 sleep 4
 sh input motionevent UP $at || exit 1
elif [ -n "$at" ]; then
 sh input swipe $at $at 4000
fi
check 'emergency saved a delay' held; check 'emergency removes the notification' nonote 11
section 'finish'; state; launch; check 'task shown again' note 11
for((i=0;i<15;i++)); do undialog; [ -n "$(spot طوارئ)" ] && break; sleep 2; done
sh input keyevent KEYCODE_VOLUME_UP
check 'wird saved as done' finished; check 'finishing removes the notification' nonote 11
sleep 8; check 'finished wird stays closed' nonote 11
section 'killed in background'; state; launch; check 'running before kill' note 11
sh input keyevent KEYCODE_HOME; sleep 2; sh "kill -9 \$(pidof $P)"
WAIT=100 check 'service returns after kill' service; crashcheck 'no crash after kill'
section 'reboot'
# The injected fixture uses force-stop. Android can wait ten seconds before
# persisting the package's started state. Reboot only after it has settled.
sleep 12
sh sync
sh dumpsys package $P > "$O/package-before-restart.txt"
restart
sh dumpsys package $P > "$O/package-after-restart.txt"
sh dumpsys activity broadcasts > "$O/broadcasts-after-restart.txt"
pref enabled > "$O/enabled-after-restart.txt"
WAIT=100 check 'service starts after reboot' service; WAIT=100 check 'task notification after reboot' note 11
fi
# A silent ten-minute recording stands in for every reciter.
recitals(){ state 1 false; owner=$(sh stat -c %u /data/data/$P | tr -d '\r')
python3 -I -c 'import wave,sys; w=wave.open(sys.argv[1],"wb"); w.setparams((1,2,8000,0,"NONE","")); w.writeframes(bytes(8000*2*600)); w.close()' $O/quiet.wav
adb push $O/quiet.wav /data/local/tmp/q.wav >/dev/null; rm $O/quiet.wav
sh "for r in 0 1 2 3 4 5 6 7 8 9 10 11; do mkdir -p /data/data/$P/files/recitals/\$r; ln /data/local/tmp/q.wav /data/data/$P/files/recitals/\$r/001001.mp3 2>/dev/null || cp /data/local/tmp/q.wav /data/data/$P/files/recitals/\$r/001001.mp3; done; chown -R $owner:$owner /data/data/$P/files; restorecon -R /data/data/$P/files"; }
recite(){ launch; tap 'متابعة القراءة'; tap 'استماع'; check "recitation plays$1" player started; }
if part sound; then
section 'recitation and a call'; recitals
recite ''; id=$(piid); sleep 8
dial 'emulator rings again'; check 'call pauses the recitation' player paused
a=$(position); sleep 12; b=$(position); echo "position while ringing: ${a:-unread}s, 12s later: ${b:-unread}s"
check 'position stands still during the call' near "$a" "$b" 1
hang 'missed call ended'; check 'recitation continues after the call' player started; t=$SECONDS; sleep 10
dial 'emulator rings once more'; check 'second call pauses the recitation' player paused; t=$((SECONDS-t)); c=$(position)
echo "position at the second call: ${c:-unread}s after ${t}s of playing"
check 'recitation went on from where it stopped' near "$c" "$((${a:-0}+t))" 4
answer 'second call answered'; sleep 6; check 'recitation stays paused in the answered call' player paused
hang 'answered call ended'; check 'recitation continues after the answered call' player started
check 'still the same player' same_player "$id"
section 'recitation, screen off'; sh input keyevent KEYCODE_SLEEP; sleep 6
dial 'emulator rings with the screen off'; check 'call pauses the recitation with the screen off' player paused
hang 'call with the screen off ended'; check 'recitation continues with the screen off' player started; unlock
fi
# The task and player must yield before answer in both silent modes.
quiet(){ local m=$1 id
 section "$m phone"; [ $m = VIBRATE ] && sh dumpsys audio | grep -aq 'mHasVibrator=false' && { echo "SKIP $m: this image has no vibrator"; return 0; }
 ringer $m; check "phone is really $m" is_mode $m; until_ok 10 is_mode $m || { echo "FAIL $m: the mode did not hold, section not run"; bad=1; return 0; }
 state; launch; check "$m task shown" note 11
 dial "$m rings"; check "$m task yields before answer" nonote 11; [ "$SDK" -ge 31 ] && answer "$m call answered"
 sh dumpsys audio > $O/$m-audio.txt; grep -aE '^- mode |(Requested|Actual) mode' $O/$m-audio.txt
 check "$m call removes the task" nonote 11; hang "$m call ended"; check "$m task returns after the call" note 11
 state 1 false; recite " on $m"; id=$(piid); sleep 5
 dial "$m rings during recitation"; check "$m player yields before answer" player paused; [ "$SDK" -ge 31 ] && answer "$m recitation call answered"
 check "$m call pauses the recitation" player paused; hang "$m recitation call ended"
 check "$m recitation continues after the call" player started; check "$m still the same player" same_player "$id"; }
# Autoplay on, forced Quran page: after a call the same player goes on, and a person's own pause stays.
# The buttons are located first with autoplay off, because a moving clock keeps uiautomator waiting.
quran(){ state 1 false '<string name="qflag">1</string><string name="layout">"flow"</string><string name="p">[{"id":"p1","name":"P","type":"full","from":1,"to":604,"cursor":1,"repeat":3,"step":0,"laps":0,"enabled":true,"visited":[],"done":0,"start":"2026-01-01"}]</string>'
 sed -i "s/\"qOn\":false/\"qOn\":true,\"seconds\":1,\"auto\":$1/" $O/mithaq.xml; adb push $O/mithaq.xml /data/local/tmp/m.xml >/dev/null
 sh "cp /data/local/tmp/m.xml /data/data/$P/shared_prefs/mithaq.xml"; launch; check "Quran task shown, autoplay $1" note 11; }
find_button(){ local i at; for((i=0;i<15;i++)); do undialog; at=$(spot "$1"); [ -n "$at" ] && { echo "$at"; return 0; }; sleep 2; done; return 1; }
silent(){ ! player started; }
if part sound; then
# The button in the top bar is used on purpose: the task banner once covered it for some seconds after a call.
section 'autoplay and calls'; quran false; sleep 3; listen=$(find_button 'تشغيل التلاوة أو إيقافها'); call=$(find_button 'اتصال هاتفي')
echo "buttons: audio ${listen:-none}, call ${call:-none}"
check 'both buttons located' test -n "$listen" -a -n "$call"
if [ -n "$listen" ] && [ -n "$call" ]; then
 quran true; check 'autoplay starts' player started; id=$(piid); sleep 8
 sh input tap $listen; check 'person pauses' player paused; a=$(position)
 sh input tap $listen; check 'person continues' player started; t=$SECONDS; sleep 4
 dial 'call during autoplay'; check 'call pauses autoplay' player paused; t=$((SECONDS-t)); check 'call puts the Quran task away' nonote 11; sleep 5
 hang 'call during autoplay ended'; check 'Quran task returns' note 11; check 'autoplay continues' player started; u=$SECONDS; sleep 4
 check 'autoplay kept the same player' same_player "$id"; sh input tap $listen; check 'person pauses again' player paused; u=$((SECONDS-u)); c=$(position)
 echo "position before ${a:-unread}s, played $t+${u}s, after the call ${c:-unread}s"; check 'autoplay went on from the same second' near "$c" "$((${a:-0}+t+u))" 5
 dial 'call while paused by hand'; check 'task away while paused by hand' nonote 11; hang 'call while paused by hand ended'; check 'task back while paused by hand' note 11; sleep 5
 check 'a pause by hand stays' player paused; d=$(position); check 'a pause by hand keeps its place' near "${c:-x}" "${d:-y}" 0
 sh input tap $listen; check 'person continues once more' player started; sleep 3
 sh input tap $call; check 'call button pauses autoplay' player paused; sleep 10; WAIT=1 check 'quiet while dialling' silent
 launch; check 'task back after dialling' note 11; check 'autoplay continues after dialling' player started; check 'same player after dialling' same_player "$id"
fi
fi
if part rest; then
recitals; quiet SILENT; quiet VIBRATE
[ "$SDK" -ge 31 ] && ringer NORMAL
if [ "$SDK" -ge 33 ]; then
 section 'notifications refused for good'; N=android.permission.POST_NOTIFICATIONS
 state 0 false; sh pm revoke $P $N; sh pm set-permission-flags $P $N user-set user-fixed; launch
 for attempt in 1 2 3; do tap 'تفعيل التذكيرات'; sleep 2; [ -n "$(spot 'تفعيل التذكيرات الآن')" ] && break; done
 tap 'تفعيل التذكيرات الآن'
 check 'refused permission opens settings' in_settings
 sh pm clear-permission-flags $P $N user-set user-fixed; sh pm grant $P $N; launch
 tap 'تفعيل التذكيرات الآن'; check 'service starts once allowed' service
fi
section 'prayer times'; COARSE=android.permission.ACCESS_COARSE_LOCATION; state 0 false; sh pm revoke $P $COARSE 2>/dev/null
# A press while the page is still loading can be lost, so the page itself is looked for.
prayers_page(){ local i; for i in 1 2 3; do tap 'أوقات الصلاة'; sleep 2; [ -n "$(spot 'تحديد موقعي مرة واحدة')" ] && return 0; done; echo 'prayer page did not open'; return 1; }
prayed(){ pref pray | grep -q "$1"; }
countdown(){ local i t; for((i=0;i<8;i++)); do sh uiautomator dump /sdcard/u.xml >/dev/null 2>&1; t=$(sh cat /sdcard/u.xml | python3 -I -c '
import re,sys
m=re.search(r"(الفجر|الظهر|العصر|المغرب|العشاء) [٠-٩]+:[٠-٩]+ [صم] · بعد [^\"<]*",sys.stdin.buffer.read().decode("utf-8","replace"))
if m: sys.stdout.buffer.write(m[0].encode())'); [ -n "$t" ] && { echo "$t"; return 0; }; sleep 1; done; return 1; }
[ "$SDK" -ge 33 ] && sh pm set-permission-flags $P $COARSE user-set user-fixed
launch; tap 'أوقات الصلاة'
if [ "$SDK" -ge 33 ]; then tap 'تحديد موقعي مرة واحدة'; sleep 3; sh screencap -p > $O/location-refused.png; check 'refused location saves nothing' test -z "$(pref pray)"; sh pm clear-permission-flags $P $COARSE user-set user-fixed; fi
tap 'دمشق'; check 'city chosen by hand without permission' prayed 'Asia/Damascus'; sh screencap -p > $O/prayers.png
# The times follow the clock when the person comes back: 13 hours later another prayer is next.
one=$(countdown); sh input keyevent KEYCODE_HOME; sh settings put global auto_time 0; now=$(sh date +%s | tr -d '\r'); sh date "@$((now+46800))" >/dev/null; sleep 2; launch; sleep 3; two=$(countdown)
echo "next prayer: ${one:-unread} / 13 hours later: ${two:-unread}"; check 'times follow the clock on return' test -n "$one" -a -n "$two" -a "${one% ·*}" != "${two% ·*}"
sh date "@$(($(sh date +%s | tr -d '\r')-46800))" >/dev/null; sh settings put global auto_time 1
# Up to Android 11 an approximate reading needs a network provider, which the emulator may not have: then the app must say so.
state 0 false; sh pm grant $P $COARSE; sh settings put secure location_mode 3; adb emu geo fix 39.83 21.43 >/dev/null; launch; prayers_page; tap 'تحديد موقعي مرة واحدة'
if WAIT=30 until_ok 30 prayed 'lat'; then echo "PASS location read once: $(pref pray | grep -oE '(lat|lon)(&quot;|"):[-0-9.]+' | tr '\n' ' ')"
elif [ "$SDK" -ge 31 ]; then check 'location read once' prayed 'lat'; else echo 'KNOWN location: no approximate provider on this image, city list used instead'; [ -n "$(spot 'تحديد موقعي مرة واحدة')" ] && echo 'PASS location gives up cleanly' || { echo 'FAIL location gives up cleanly'; bad=1; }; fi
sh screencap -p > $O/location.png; sh dumpsys location > $O/location.txt
fi
if part prayer; then
 prayed_snooze(){ pref salat:2027-01-01 | grep -q dhuhrLater; }
 section 'adhan with the screen asleep, then wake and hardware mute'
 owner=$(sh stat -c %u /data/data/$P | tr -d '\r')
 sh settings put global auto_time 0
 # Damascus / MWL 2027-01-01 Dhuhr. See SalatTest for the independent reference.
 state 1 false '<string name="pray">{"name":"Damascus","lat":33.51,"lon":36.29,"tz":"Asia/Damascus","method":"mwl","asr":1,"high":7,"adj":{}}</string><string name="salatCfg">{"lead":37,"quiet":false,"pre":false}</string>'
 sh date '@1798796255' >/dev/null
 launch;check 'prayer service ready' service
 sh input keyevent KEYCODE_SLEEP
 check 'adhan notification' note 23
 check 'offline adhan playback' player started
 check 'mute notification' note 24
 unlock; launch; sleep 3
 sh screencap -p > "$O/adhan.png"
 sh input keyevent KEYCODE_VOLUME_DOWN
 check 'volume down stopped adhan' nonote 24
 check 'prayer registration remains' note 23
 if player started; then echo 'FAIL MediaPlayer still playing';bad=1;else echo 'PASS no audio playing';fi
 tap 'بعد ٥ دقائق'; check 'snooze stored' prayed_snooze
 sh am force-stop $P; sh settings put global auto_time 1
fi
if part bubble; then
 section 'floating counter in an isolated emulator'
 state 1 false '<string name="continuous">{"title":"Test","text":"Test","count":37}</string>'
 launch
 check 'reminder service ready' service
 tap 'استئناف الفقاعة' || bad=1
 check 'bubble started' note 26
 old_services=$(sh settings get secure enabled_accessibility_services | tr -d '\r')
 old_state=$(sh settings get secure accessibility_enabled | tr -d '\r')
 sh settings put secure enabled_accessibility_services "$P/sy.mithaq.daily.DhikrKeys"
 sh settings put secure accessibility_enabled 1
 sh input keyevent KEYCODE_HOME
 sleep 12
 sh screencap -p > "$O/bubble.png"
 bubblecount(){ pref continuous | grep -Eq "count(&quot;|\\\"):$1[},]"; }
 # InputManager's injected key events can bypass the accessibility filter.
 # Use the emulator's keyboard and its normal input-reader path. This script
 # runs on disposable rooted AVDs only, never on a user's device.
 sh dumpsys accessibility > "$O/accessibility.txt"
 sh dumpsys input > "$O/input.txt"
 sh getevent -pl > "$O/buttons.txt" </dev/null &
 reader=$!; sleep 2; kill "$reader" 2>/dev/null || true
 keyboard=$(awk '/^add device/{dev=$NF} /KEY_VOLUMEUP/{print dev;exit}' "$O/buttons.txt" | tr -d '\r')
 echo "volume keyboard: $keyboard"
 grep -iE 'dhikrkeys|filterkey|filter_key|inputfilterenabled' "$O"/{accessibility,input}.txt | cut -c1-260 | head -15
 # The 64-bit test AVD can take over a second to spawn four sendevent
 # processes. Use one write for a tap, two timed writes for a hold.
 python3 - "$O" <<'PY'
from pathlib import Path
import struct,sys
for key in (114,115):
    def packet(state):
        return struct.pack('<qqHHi',0,0,1,key,state)+bytes(24)
    for suffix,events in [('press',packet(1)),('release',packet(0)),('tap',packet(1)+packet(0))]:
        (Path(sys.argv[1])/f'{key}.{suffix}').write_bytes(events)
PY
 adb push "$O"/11{4,5}.{press,release,tap} /data/local/tmp/ >/dev/null
 button(){
   local n=$1 delay=$2
   if [[ $keyboard =~ ^/dev/input/event[0-9]+$ ]];then
     if [ "$delay" = 0.06 ]; then
       sh "cat /data/local/tmp/$n.tap > $keyboard"
     else
       sh "cat /data/local/tmp/$n.press > $keyboard; sleep $delay; cat /data/local/tmp/$n.release > $keyboard"
     fi
   else
     adb emu event send "1:$n:1" "0:0:0"; sleep "$delay"; adb emu event send "1:$n:0" "0:0:0"
   fi
   sleep 1
   pref continuous
 }
 button 115 0.06
 WAIT=5 check 'other app short press' bubblecount 38
 button 114 0.85
 WAIT=2 check 'hold never counts' bubblecount 38
 button 114 0.06
 WAIT=4 check 'short press both directions' bubblecount 39
 sh input keyevent KEYCODE_SLEEP
 sleep 2
 button 115 0.06
 WAIT=2 check 'locked screen never counts' bubblecount 39
 unlock; sleep 2
 sh screencap -p > "$O/before-drag.png"
 # Locate the green disc by its light gold edge and move it on the home screen.
 xy=$(python3 - "$O/before-drag.png" <<'PY'
import sys
from PIL import Image
im=Image.open(sys.argv[1]).convert("RGB")
w,h=im.size
hits=[(x,y) for x in range(int(.86*w),int(.97*w)) for y in range(int(.30*h),int(.48*h)) if sum(abs(i-j) for i,j in zip(im.getpixel((x,y)),(0,56,49)))<34]
if hits:print(*(sum(q)//len(hits) for q in zip(*hits)),w//2,h//2)
PY
 )
 if [ -n "$xy" ]; then
   sh input swipe $xy 900; sleep 3; pref bubbleX; pref bubbleY
   pref bubbleX | grep -Eq '>[45][0-9]{3}<' && echo 'PASS drag saved' || { echo 'FAIL drag'; bad=1; }
   read -r _ _ x y <<<"$xy"
   sh input tap "$x" "$y"; sleep 2; sh screencap -p > "$O/panel.png"
   # Close the panel via its action using relative coordinates.
   density=$(sh wm density | awk 'END{print $NF}' | tr -d '\r')
   sh input tap "$x" "$((y + 32*density/160))"; sleep 1
   WAIT=3 check 'touch count' bubblecount 40
   sh input tap "$((x + 96*density/160))" "$((y + 88*density/160))"; sleep 1
 else
   echo 'FAIL expected bubble after screen unlock';bad=1
 fi
 launch; sleep 2
 tap 'حفظ وإخفاء' || bad=1
 check 'bubble paused' nonote 26
 button 114 0.06
 WAIT=2 check 'no count after pause' bubblecount 40
 sh settings put secure enabled_accessibility_services "$old_services"
 sh settings put secure accessibility_enabled "$old_state"
fi
sleep 10; crashcheck 'no crash at all'
adb logcat -d -b crash > $O/crash.txt; adb logcat -d -t 3000 > $O/log.txt
[ $bad = 0 ] && echo 'DEVICE: all passed' || echo 'DEVICE: failures above'
exit $bad
