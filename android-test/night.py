"""Tests VMC Game Night: scoring with the keyboard, the big screen, the timer, dice, past games and the privacy link."""
import re
from phone import *

app, pkg = "gamenight", "com.vmcapps.gamenight"
open_app = lambda: start(pkg)
awake = lambda: "KEEP_SCREEN_ON" in sh(f"dumpsys window windows | grep -A12 '{pkg}/' | grep -i 'fl='")
def fields(): return [b for l in [sh("uiautomator dump /sdcard/u.xml") and adb("exec-out", "cat", "/sdcard/u.xml")] for b in re.findall(r'class="android.widget.EditText"[^>]*?bounds="([^"]+)"', l)]
def center(b): x1, y1, x2, y2 = map(int, re.findall(r"-?\d+", b)); return (x1 + x2) // 2, (y1 + y2) // 2
def write(i, text):
    f = fields()
    if len(f) <= i: return False
    sh("input tap %d %d" % center(f[i])); time.sleep(2); sh(f"input text {text}"); time.sleep(1); return True
def scroll(): sh("input swipe 500 1500 500 500 500"); time.sleep(1.2)


sh("settings put system accelerometer_rotation 0; settings put global hide_error_dialogs 1"); adb("logcat", "-c")
adb("install", "-r", f"android-test/apk/{app}.apk"); open_app()
ok(app, "opens", wait("New game")); time.sleep(1); shot(f"{app}-a-open")
ok(app, "names a player", write(0, "Maya")); shot(f"{app}-b-keyboard")
if "mInputShown=true" in sh("dumpsys input_method"): back()
ok(app, "is still open", front(pkg))
scroll(); shot(f"{app}-c-setup-end"); ok(app, "starts scoring", tap("Start scoring") and wait("Add round", 10))
ok(app, "opens a round", tap("Add round", exact=True) and wait("Round 1", 10)); shot(f"{app}-d-round")
ok(app, "takes a score", write(0, "12")); shot(f"{app}-e-round-keyboard")
sh("input keyevent 66"); time.sleep(1); sh("input text 7"); time.sleep(1); shot(f"{app}-f-next-player")
if "mInputShown=true" in sh("dumpsys input_method"): back()
ok(app, "saves the round", tap("Save", exact=True) and wait("1st", 10)); shot(f"{app}-g-sheet")
ok(app, "the screen may sleep on the scores", not awake())
ok(app, "opens the big screen", tap("Big screen") and wait("Close", 10)); shot(f"{app}-h-big")
ok(app, "the big screen stays on", awake())
turn(True); shot(f"{app}-i-big-sideways"); ok(app, "Add round shows sideways", tap("Add round", exact=True, last=True) and wait("Round 2", 10)); shot(f"{app}-j-round-sideways")
for _ in range(3):  # the keyboard, the round and the big screen
    seen = texts()
    if "Finish game" in seen and "Close" not in seen: break
    back()
turn(False); ok(app, "Back closes the big screen", front(pkg) and wait("Finish game", 10)); ok(app, "the screen may sleep again", not awake())
ok(app, "opens the timer", tap("Timer", exact=True) and wait("Time per turn", 10)); shot(f"{app}-k-timer")
for _ in range(11): tap("Less time")
ok(app, "starts the timer", tap("Start", exact=True)); ok(app, "the timer keeps the screen on", awake()); shot(f"{app}-l-timer-running")
time.sleep(8); ok(app, "the time runs out", wait("Time's up", 30)); shot(f"{app}-m-time-up"); ok(app, "the screen may sleep after", not awake())
ok(app, "rolls the dice", tap("Dice", exact=True) and tap("Roll", exact=True) and wait("=", 10)); shot(f"{app}-n-dice")
scroll(); ok(app, "flips a coin", tap("Flip a coin") and (wait("Heads", 5) or wait("Tails", 5))); shot(f"{app}-o-coin")
sh("input swipe 500 700 500 1900 400"); time.sleep(1); ok(app, "shuffles the order", tap("Order", exact=True) and tap("Shuffle everyone") and wait("goes first", 10)); shot(f"{app}-p-order")
sh(f"am force-stop {pkg}"); open_app(); ok(app, "the scores are kept after closing", wait("1st")); shot(f"{app}-q-kept")
ok(app, "finishes the game", tap("Finish game") and wait("Maya wins with 12", 10)); shot(f"{app}-r-finish")
ok(app, "keeps it under Past", tap("Save and finish") and wait("Rematch", 10)); time.sleep(3); shot(f"{app}-s-past")
ok(app, "the privacy link shows", tap("Privacy policy")); time.sleep(6)
if front(pkg): tap("Privacy policy"); time.sleep(6); print("needed a second tap")
ok(app, "and opens the browser", not front(pkg)); shot(f"{app}-t-privacy")
finish()
