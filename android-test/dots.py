"""What only Dots & Lines has: a new game box that scrolls, letters to type, and lines to tap."""
import re
from phone import *

app, pkg = "dotslines", "com.vmcapps.dotslines"


def fields():
    sh("uiautomator dump /sdcard/u.xml")
    x = ET.fromstring(adb("exec-out", "cat", "/sdcard/u.xml"))
    return [(n.get("text"), n.get("bounds")) for n in x.iter("node") if n.get("class") == "android.widget.EditText"]


def showing(label): return any(label in t and on_screen(b) for t, b, _ in nodes())


sh("settings put system accelerometer_rotation 0; settings put global hide_error_dialogs 1")
adb("install", "-r", f"android-test/apk/{app}-pretend.apk"); start(pkg, "GameActivity")
ok(app, "opens", wait("Start")); time.sleep(12)
ok(app, "Start is in view at first", showing("Start")); shot(f"{app}-a-box")
ok(app, "picks two players", tap("Two, one device", exact=True))
sh("input swipe 500 1100 500 500 400"); time.sleep(1.5); shot(f"{app}-b-box-scrolled")
ok(app, "Start is in view after scrolling", showing("Start"))
found = [f for f in fields() if on_screen(f[1])]
print("letter fields", found)
ok(app, "both letter boxes show", len(found) == 2)
for (_, b), letter in zip(found, "VS"):
    now = [f for f in fields() if on_screen(f[1])]; b = now[found.index((_, b))][1] if len(now) == 2 else b
    x1, y1, x2, y2 = map(int, re.findall(r"\d+", b)); sh(f"input tap {(x1 + x2) // 2} {(y1 + y2) // 2}"); time.sleep(3)
    shot(f"{app}-c-keyboard-{letter}")
    ok(app, f"box {letter} is in view above the keyboard", any(on_screen(b) for _, b in fields())); ok(app, "no ad beside the keyboard", not showing("Test Ad") and not showing("AdMob"))
    sh(f"input text {letter}"); time.sleep(1); shot(f"{app}-d-typed-{letter}")
    back(); time.sleep(1)
ok(app, "the box stays open when the keyboard closes", showing("Start"))
ok(app, "letters are typed", [f[0] for f in fields()] == ["V", "S"]); shot(f"{app}-e-letters")
ok(app, "starts", tap("Start", exact=True)); time.sleep(2)
for label in ["line across, row 1, number 1,", "line across, row 2, number 1,", "line down, row 1, number 1,", "line down, row 1, number 2,"]:
    ok(app, f"draws {label}", tap(label)); time.sleep(0.8)
after = texts(); shot(f"{app}-f-played")
ok(app, "the four lines are drawn", sum(t.startswith("line ") and t.endswith((", Blue", ", Red")) for t in after) == 4)
ok(app, "the closed box gets the letter S", "S" in after)
ok(app, "the last row of dots can be tapped", tap("line across, row 5, number 1,")); shot(f"{app}-f-last-row")
ok(app, "and its line is drawn", "line across, row 5, number 1, Red" in texts())
ok(app, "changes to Tamil", tap("English", exact=True) and tap("தமிழ்", exact=True)); time.sleep(4)
ok(app, "opens the box in Tamil", tap("புதிய ஆட்டம்", exact=True)); time.sleep(1.5); shot(f"{app}-g-tamil-box")
turn(True); time.sleep(6); shot(f"{app}-h-tamil-box-sideways")
sh("input swipe 1100 800 1100 300 400"); time.sleep(1.5); shot(f"{app}-i-tamil-box-scrolled"); back(); time.sleep(2); shot(f"{app}-j-tamil-sideways"); turn(False)
sh(f"pm clear {pkg}")
finish()
