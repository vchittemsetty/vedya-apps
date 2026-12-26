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
    for _ in range(3):
        if not tap("Start", exact=True): break
    time.sleep(2); shot(f"{app}-2-game")
    turn(True); shot(f"{app}-3-landscape"); time.sleep(8); shot(f"{app}-3-landscape-later"); turn(False); time.sleep(3); shot(f"{app}-3-back"); turn(True); time.sleep(8); shot(f"{app}-3-second"); ok(app, "survives turning", front(pkg)); turn(False)
    for _ in range(8):
        if tap("Remove ads"): break
        sh("input swipe 100 1000 100 500 300"); time.sleep(1)
    time.sleep(1); shot(f"{app}-4-buy")
    ok(app, "purchase box shows the price", tap("Remove ads, $2.99", last=True)); wait("Pretend store", 10)
    ok(app, "paying turns the ads off", (tap("PAY") or tap("Pay")) and wait("Ads are off", 10)); shot(f"{app}-5-paid")
    sh(f"am force-stop {pkg}"); adb("logcat", "-c"); start(pkg, "GameActivity"); time.sleep(12)
    ok(app, "no ads after reopening", front(pkg) and not banner()); shot(f"{app}-6-reopened")
    adb("uninstall", pkg)
finish()
