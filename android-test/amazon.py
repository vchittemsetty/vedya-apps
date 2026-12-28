"""Tests the games built with STORE=amazon on a screen the size of a Fire HD 10. Give the app names to test."""
import sys, time
from phone import *
SMALLEST[0] = 20

sh("settings put system accelerometer_rotation 0; settings put global hide_error_dialogs 1; wm size 1200x1920; wm density 240")
for app in sys.argv[1:]:
    pkg = f"com.vmcapps.{app}"
    adb("install", "-r", f"android-test/apk/{app}-amazon.apk"); adb("logcat", "-c"); start(pkg)
    ok(app, "opens on the new game box", wait("Start")); time.sleep(1); shot(f"{app}-1-new")
    tap("Start", exact=True); time.sleep(3); shot(f"{app}-2-game")
    ok(app, "the new game box closes", not any(t == "Start" for t in texts()))
    # On a tablet the language list is a separate window that adb can't read, so choose with the arrow keys.
    x, y = {"pulimeka": (1105, 234), "paramapada": (960, 188)}.get(app, (1105, 196))
    y += 110 if int(sh("getprop ro.build.version.sdk")) < 31 else 0  # Android 11 has a taller status bar here
    telugu = lambda: any("\u0c00" <= c <= "\u0c7f" for t in texts() if "\u0c24\u0c46\u0c32" not in t for c in t)
    for lang, key, want in (("Telugu", 20, True), ("English", 19, False)):
        sh(f"input tap {x} {y}"); time.sleep(2); shot(f"{app}-3-list-{lang}")
        sh(f"input keyevent {key}"); time.sleep(1); sh("input keyevent 66"); time.sleep(3); shot(f"{app}-3-{lang}")
        ok(app, f"changes to {lang}", telugu() == want)
    ok(app, "sells nothing and shows no ads", bool(texts()) and not any(w in t for t in texts() for w in ("Remove ads", "Unlock", "$", "Ad privacy")))
    turn(True); time.sleep(5); shot(f"{app}-4-sideways"); ok(app, "survives turning", front(pkg)); turn(False); time.sleep(3)
    sh(f"am force-stop {pkg}"); time.sleep(3); start(pkg); back_again = wait("New game", 20); shot(f"{app}-5-reopened")
    ok(app, "reopens on the game", front(pkg) and back_again)
    ok(app, "no crash", pkg not in sh("logcat -d -s AndroidRuntime:E"))
    adb("uninstall", pkg)
finish()
