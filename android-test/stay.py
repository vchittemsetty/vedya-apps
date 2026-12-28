"""Opens each app many times and taps, to see whether anything sends it to the home screen, and prints why."""
import sys, time
from phone import *
sh("settings put system accelerometer_rotation 0; settings put global hide_error_dialogs 1; logcat -G 8M")
APPS = {"code-breaker": "codebreaker", "paramapada-amazon": "paramapada"}
for n in range(6):
    for apk, last in APPS.items():
        pkg = "com.vmcapps." + last
        adb("logcat", "-c"); adb("install", "-r", f"android-test/apk/{apk}.apk"); start(pkg)
        wait("Check" if last == "codebreaker" else "Start", 20)
        gone = None
        for i in range(8):
            sh("input tap 330 640"); time.sleep(1)
            if not front(pkg): gone = i; break
        ok(last, f"stays open, round {n}", gone is None)
        if gone is not None:
            keep = [l for l in sh("logcat -d -b main,system,crash,events").splitlines() if any(k in l for k in ("wm_", "am_", "START u0", "Force stopping", "Killing", "died", "vmcapps", "HOME"))]
            print("\n".join(l[:230] for l in keep[-90:]))
        sh(f"am force-stop {pkg}"); time.sleep(1); adb("uninstall", pkg)
finish()
