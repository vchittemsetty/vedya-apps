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
for n, place in enumerate(("Lake", "River", "Sea")):
    ok(app, f"opens {place}", tap(place, exact=True)); time.sleep(3); sh("input swipe 100 550 500 400 500"); shot(f"ripples-3-{place}"); ok(app, f"{place} stays open", front(pkg))
ok(app, "opens the settings", tap("Settings") and wait("Night", 10)); shot("ripples-4-settings")
if tap("Night", exact=True): time.sleep(1); back()
time.sleep(1)
ok(app, "back closes the settings and stays in the app", front(pkg) and not any(t == "Night" for t in texts())); shot("ripples-5-night")
turn(True); time.sleep(4); shot("ripples-6-sideways"); ok(app, "survives turning", front(pkg)); turn(False); time.sleep(3)
sh(f"am force-stop {pkg}"); time.sleep(2); start(pkg); ok(app, "reopens", wait("Pond", 20) and front(pkg)); shot("ripples-7-reopened")
ok(app, "sells nothing", not any("Unlock" in t or "$" in t for t in texts()))
sizes = {f.name: zlib.crc32(f.read_bytes()) for f in OUT.glob("ripples-[1-3]*.png")}
ok(app, "every place looks different", len(set(sizes.values())) == len(sizes) > 4)
back(); ok(app, "back leaves the app", not front(pkg))
finish()
