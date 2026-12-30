"""A shorter ads and purchase test for the other games that use the same shell. Give the app names to test.
Puli Meka gets the full test in ads.py."""
import sys, time
from phone import *

sh("settings put system accelerometer_rotation 0; settings put global hide_error_dialogs 1")
for app in sys.argv[1:]:
    pkg = f"com.vmcapps.{app}"
    banner = lambda: "Banner loaded" in adb("logcat", "-d", "-s", "Ads:*")
    adb("install", "-r", f"android-test/apk/{app}-pretend.apk")
    adb("logcat", "-c"); start(pkg, "GameActivity")
    opened = wait("Start")
    ok(app, "opens on the new game box", opened)
    if not opened:
        print(sh("logcat -d | grep -iE 'vmcapps|crash|lowmemory|lmkd|died|ANR|Render|chromium|FATAL' | tail -60"), sh("top -b -n 1 -m 12"), sh("free -m"))
    end = time.time() + 60
    while time.time() < end and not banner(): time.sleep(1)
    ok(app, "test banner loads", banner()); time.sleep(2); shot(f"{app}-1-new")
    for _ in range(5):  # on a small screen the button is reached by scrolling inside the box
        if "New game" not in texts() or not any(t == "Start" for t in texts()): break
        if not tap("Start", exact=True): sh("input swipe 500 1200 500 700 300"); time.sleep(1)
    ok(app, "the game starts", not any(t == "Start" for t in texts()))
    time.sleep(2); shot(f"{app}-2-game")
    now = "English"
    for n, lang in enumerate(["తెలుగు", "हिन्दी", "தமிழ்", "ಕನ್ನಡ", "नेपाली", "English"]):
        listed = tap(now, exact=True)
        wait(lang, 5); time.sleep(1); listed and n == 0 and shot(f"{app}-lang-list")
        ok(app, f"language list changes to {lang}", listed and tap(lang, exact=True)); now = lang
        time.sleep(4); shot(f"{app}-lang-{n}")
    turn(True); time.sleep(6); shot(f"{app}-3-landscape")
    ok(app, "changes to Tamil sideways", tap("English", exact=True) and tap("தமிழ்", exact=True)); time.sleep(5); shot(f"{app}-3-landscape-tamil")
    ok(app, "survives turning", front(pkg)); turn(False)  # sideways, the list scrolls and hides English
    ok(app, "changes back to English", tap("தமிழ்", exact=True) and tap("English", exact=True)); time.sleep(2)
    for _ in range(8):
        if tap("Remove ads"): break
        sh("input swipe 100 1000 100 500 300"); time.sleep(1)
    time.sleep(1); shot(f"{app}-4-buy")
    ok(app, "purchase box shows the price", tap("Remove ads, $2.99", last=True)); wait("Pretend store", 10)
    ok(app, "paying turns the ads off", (tap("PAY") or tap("Pay")) and wait("Ads are off", 10)); shot(f"{app}-5-paid")
    sh(f"am force-stop {pkg}"); adb("logcat", "-c"); start(pkg, "GameActivity"); time.sleep(12)
    ok(app, "no ads after reopening", front(pkg) and not banner()); shot(f"{app}-6-reopened")
    SMALLEST[0] = 30  # one line of text
    for _ in range(12):
        if tap("Privacy policy", exact=True): break
        sh("input swipe 100 1500 100 500 300"); time.sleep(1)
    shot(f"{app}-7-end"); time.sleep(4); ok(app, "privacy policy opens outside the game", not front(pkg)); shot(f"{app}-8-privacy"); SMALLEST[0] = 60
    adb("uninstall", pkg)
finish()
