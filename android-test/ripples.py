"""Touches the water in Ripples Unlimited laid out as on a Fire HD 10, with fewer pixels because an emulator has no graphics card, and checks that the picture really changes."""
import sys, time, zlib
from phone import *
SMALLEST[0] = 10
sh("settings put system accelerometer_rotation 0; settings put global hide_error_dialogs 1; wm size 600x960; wm density 120")
app, pkg = "ripples", "com.vmcapps.ripplesunlimited"
adb("install", "-r", "android-test/apk/ripplesunlimited-amazon.apk"); adb("logcat", "-c"); start(pkg)
ok(app, "opens on the water", wait("Pond")); time.sleep(3); shot("ripples-1-pond")
ok(app, "the water can be drawn", bool(texts()) and not any("can\u2019t" in t or "can't" in t for t in texts()))
sh("input tap 300 450"); time.sleep(.5); sh("input swipe 100 550 500 350 400"); time.sleep(.5); shot("ripples-2-touched")
OLD = int(sh("getprop ro.build.version.sdk")) < 31  # Android 11 has a taller status bar here
def press(name, x, y):  # adb often can't read a page that never stops moving, so fall back to where the button is
    if not tap(name, exact=True): sh(f"input tap {x} {y}"); time.sleep(1.2)
spot = {"Lake": 274, "River": 325, "Sea": 376}
print("READS", [n[:2] for n in nodes() if n[0]][:12])
for n, place in enumerate(("Lake", "River", "Sea")):
    press(place, spot[place], 890 if OLD else 879); time.sleep(3); sh("input swipe 100 550 500 400 500"); shot(f"ripples-3-{place}"); ok(app, f"{place} stays open", front(pkg))
press("Settings", 569, 171 if OLD else 43); time.sleep(3); shot("ripples-4-settings"); print("SETTINGS", texts()[:12])
back()
time.sleep(1)
ok(app, "back closes the settings and stays in the app", front(pkg) and not any(t == "Night" for t in texts())); shot("ripples-5-night")
turn(True); time.sleep(4); shot("ripples-6-sideways"); ok(app, "survives turning", front(pkg)); turn(False); time.sleep(3)
sh(f"am force-stop {pkg}"); time.sleep(2); start(pkg); ok(app, "reopens", wait("Pond", 20) and front(pkg)); shot("ripples-7-reopened")
ok(app, "sells nothing", not any("Unlock" in t or "$" in t for t in texts()))
sizes = {f.name: zlib.crc32(f.read_bytes()) for f in OUT.glob("ripples-[1-3]*.png")}
ok(app, "every place looks different", len(set(sizes.values())) == len(sizes) > 4)
back(); ok(app, "back leaves the app", not front(pkg))
finish()
