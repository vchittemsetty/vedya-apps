"""Only the privacy link: scrolls to the end of each game, taps it and checks that the browser opens. Prints what the phone lists."""
import sys, time
from phone import *

SMALLEST[0] = 30
for app in sys.argv[1:]:
    pkg = f"com.vmcapps.{app}"
    adb("install", "-r", f"android-test/apk/{app}-pretend.apk"); start(pkg, "GameActivity"); wait("Start"); time.sleep(12)
    for _ in range(6):
        if tap("Cancel", exact=True): break
        sh("input swipe 540 1200 540 700 300"); time.sleep(1)
    for _ in range(6): sh("input swipe 100 1300 100 400 300"); time.sleep(.5)
    time.sleep(1); print([n for n in nodes() if n[0]][-6:])
    seen = tap("Privacy policy"); time.sleep(6)
    print(sh("dumpsys activity activities | grep ResumedActivity"), sh("logcat -d | grep -E 'START u0' | tail -2"))
    ok(app, "privacy link is found", seen); ok(app, "privacy policy opens outside the game", not front(pkg)); shot(f"{app}-link")
    sh("input keyevent 3"); adb("uninstall", pkg)
finish()
