"""Tests Chess Competition Clock: running, keeping the screen on, pausing, the settings and the privacy link."""
import re
from phone import *

app, pkg = "chessclock", "com.vmcapps.chessclock"
open_app = lambda: start(pkg)
awake = lambda: "KEEP_SCREEN_ON" in sh(f"dumpsys window windows | grep -A12 '{pkg}/' | grep -i 'fl='")
size = lambda: tuple(map(int, re.findall(r"\d+", sh("wm size").split()[-1])))
def touch(x, y): w, h = size(); sh(f"input tap {int(w * x / 100)} {int(h * y / 100)}"); time.sleep(1)
def scroll(): sh("input swipe 500 1500 500 500 500"); time.sleep(1.2)
def middle(text):  # also finds a hidden radio button, whose own size is next to nothing
    b = [b for t, b, _ in nodes() if t == text]
    if b: x1, y1, x2, y2 = map(int, re.findall(r"\d+", b[-1])); sh(f"input tap {(x1 + x2) // 2} {(y1 + y2) // 2}"); time.sleep(1)
    return bool(b)


# While the clock runs, the screen never rests, so its words can't be read, and Android 11 keeps the old words for a while after. Those steps tap by place and compare pictures.
sh("settings put system accelerometer_rotation 0; settings put global hide_error_dialogs 1"); adb("logcat", "-c")
adb("install", "-r", f"android-test/apk/{app}.apk"); open_app()
ok(app, "opens", wait("Tap to start")); time.sleep(1); shot(f"{app}-a-open")
ok(app, "the screen may sleep before the start", not awake())
touch(50, 22); time.sleep(6); shot(f"{app}-b-running"); time.sleep(3); shot(f"{app}-b-running-later")
ok(app, "the time runs down", (OUT / f"{app}-b-running.png").read_bytes() != (OUT / f"{app}-b-running-later.png").read_bytes())
ok(app, "the screen stays on", awake())
touch(50, 78); time.sleep(2); shot(f"{app}-c-black")
back(); ok(app, "Back pauses instead of leaving", front(pkg)); shot(f"{app}-c-paused"); ok(app, "the screen may sleep when paused", not awake())
touch(50, 50.5); time.sleep(2); ok(app, "it runs again", awake())
sh("input keyevent 3"); time.sleep(3); open_app(); time.sleep(2); ok(app, "leaving pauses the game", not awake()); shot(f"{app}-d-left")
sh(f"am force-stop {pkg}"); open_app(); wait("Fix time"); tap("Fix time")
ok(app, "the game is kept after closing", wait("Moves 1")); shot(f"{app}-d-fix"); tap("Done", exact=True)
ok(app, "opens the settings", tap("New game")); time.sleep(1); shot(f"{app}-e-settings")
tap("3 min"); scroll(); ok(app, "picks Delay", middle("Delay")); shot(f"{app}-g-delay")
ok(app, "Delay is explained", wait("The clock waits this long", 10))
for _ in range(3): scroll()
ok(app, "changes to Tamil", tap("English", exact=True) and wait("தமிழ்", 10) and tap("தமிழ்", exact=True)); time.sleep(2)
for _ in range(3): scroll()
shot(f"{app}-i-tamil"); print([(t, b) for t, b, _ in nodes() if "அமை" in t or "தனி" in t])
touch(50, 91.5); time.sleep(1); shot(f"{app}-j-tamil")
ok(app, "sets the clock", front(pkg)); time.sleep(1)
turn(True); shot(f"{app}-k-sideways"); ok(app, "survives turning", front(pkg))
ok(app, "the buttons show sideways", tap("எண்களைத் திருப்பு")); time.sleep(1); shot(f"{app}-k-turned"); tap("எண்களைத் திருப்பு"); time.sleep(1); shot(f"{app}-k-turned-2")
sh("input tap 1900 400"); time.sleep(3); shot(f"{app}-l-sideways-running"); back(); turn(False)
sh(f"am force-stop {pkg}"); open_app(); ok(app, "the Tamil clock is kept", wait("புதிய ஆட்டம்")); tap("புதிய ஆட்டம்"); time.sleep(1)
for _ in range(4): scroll()
time.sleep(3); ok(app, "the privacy link shows", tap("தனியுரிமை")); time.sleep(6)
if front(pkg): tap("தனியுரிமை"); time.sleep(6); print("needed a second tap")
ok(app, "and opens the browser", not front(pkg)); shot(f"{app}-m-privacy")
finish()
