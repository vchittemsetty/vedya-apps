"""Tests Chess Competition Clock: running, keeping the screen on, pausing, the settings and the privacy link."""
import re
from phone import *

app, pkg = "chessclock", "com.vmcapps.chessclock"
open_app = lambda: start(pkg)
awake = lambda: "KEEP_SCREEN_ON" in sh(f"dumpsys window windows | grep -A12 '{pkg}/' | grep -i 'fl='")
def clocks(): return [t for t in texts() if re.fullmatch(r"\d+:\d\d(\.\d)?(:\d\d)?", t)]
def half(top):
    w, h = map(int, re.findall(r"\d+", sh("wm size").split()[-1])); sh(f"input tap {w // 2} {h * (22 if top else 78) // 100}"); time.sleep(1)


sh("settings put system accelerometer_rotation 0; settings put global hide_error_dialogs 1"); adb("logcat", "-c")
adb("install", "-r", f"android-test/apk/{app}.apk"); open_app()
ok(app, "opens", wait("Tap to start")); time.sleep(1); shot(f"{app}-a-open"); print(texts())
ok(app, "screen may sleep before the start", not awake())
half(True); ok(app, "Black starts White's clock", wait("Pause", 6)); one = clocks(); time.sleep(4); two = clocks(); print(one, two)
shot(f"{app}-b-running"); ok(app, "the time runs down", one != two); ok(app, "the screen stays on", awake())
half(False); ok(app, "a press passes the turn", any("Moves 1" in t for t in texts())); shot(f"{app}-c-black")
back(); ok(app, "Back pauses instead of leaving", front(pkg) and wait("Resume", 5)); ok(app, "the screen may sleep when paused", not awake())
tap("Resume"); time.sleep(1); sh("input keyevent 3"); time.sleep(3); open_app(); ok(app, "leaving pauses the game", wait("app was left", 8)); shot(f"{app}-d-left")
sh(f"am force-stop {pkg}"); open_app(); ok(app, "the game is kept after closing", wait("Moves 1", 10))
ok(app, "opens the settings", tap("New game")); time.sleep(1); shot(f"{app}-e-settings")
tap("3 min"); time.sleep(0.5)
def scroll(): sh("input swipe 500 1500 500 500 500"); time.sleep(1.2)
scroll(); shot(f"{app}-f-settings"); ok(app, "picks Delay", tap("Delay", exact=True)); time.sleep(1); shot(f"{app}-g-delay")
for _ in range(3): scroll()
shot(f"{app}-h-end"); ok(app, "changes to Tamil", tap("English", exact=True) and wait("தமிழ்", 5) and tap("தமிழ்", exact=True)); time.sleep(2)
for _ in range(3): scroll()
shot(f"{app}-i-tamil"); ok(app, "sets the clock", tap("கடிகாரத்தை அமை")); time.sleep(1); shot(f"{app}-j-tamil"); ok(app, "3 minutes on both", clocks().count("3:00") == 2)
turn(True); shot(f"{app}-k-sideways"); ok(app, "survives turning", front(pkg))
sh("input tap 1900 400"); time.sleep(3); shot(f"{app}-l-sideways-running"); back(); turn(False)
tap("புதிய ஆட்டம்"); time.sleep(1)
for _ in range(4): scroll()
ok(app, "the privacy link opens the browser", tap("தனியுரிமை")); time.sleep(6); ok(app, "outside the app", not front(pkg)); shot(f"{app}-m-privacy")
finish()
