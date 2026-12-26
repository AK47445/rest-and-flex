P=org.ayank.restflex.demo.debug; mkdir -p shots
adb install -r -g $(ls android/app/build/outputs/apk/demo/debug/*.apk)
adb shell am start -n $P/com.noop.ui.MainActivity; sleep 15; adb exec-out screencap -p > shots/0-first.png
adb shell am force-stop $P
printf '%s' '<?xml version="1.0" encoding="utf-8" standalone="yes" ?><map><string name="noop.acceptedTermsVersion">2.0</string><boolean name="noop.onboarded" value="true" /><string name="noop.lastSeenChangelogVersion">12.0.0</string></map>' > p.xml
adb push p.xml /data/local/tmp/p.xml; adb shell run-as $P cp /data/local/tmp/p.xml shared_prefs/noop_prefs.xml
adb logcat -c; adb shell am start -n $P/com.noop.ui.MainActivity; sleep 25; adb exec-out screencap -p > shots/1-home.png
adb shell input swipe 500 1800 500 500 400; sleep 2; adb exec-out screencap -p > shots/2-scrolled.png
adb shell input swipe 500 500 500 2200 400; sleep 2
adb shell input tap 800 900; sleep 6; adb exec-out screencap -p > shots/3-stress.png
adb shell input keyevent 4; sleep 4; adb exec-out screencap -p > shots/4-back.png
adb shell input tap 500 2250; sleep 5; adb exec-out screencap -p > shots/5-sleep.png
adb shell input tap 160 2250; sleep 4; adb shell input tap 850 230; sleep 5; adb exec-out screencap -p > shots/6-settings.png
adb logcat -d | grep -E 'AndroidRuntime|chromium|FATAL' | tail -40 > shots/log.txt; adb shell pidof $P >> shots/log.txt
