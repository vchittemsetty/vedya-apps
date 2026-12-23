"""Drives each app on an Android emulator through adb and saves screenshots to out/."""
import re, subprocess, sys, time
from pathlib import Path
import xml.etree.ElementTree as ET

OUT = Path("out"); OUT.mkdir(exist_ok=True)
APPS = {"sudoku": "sudoku", "kids-math": "kidsmath", "code-breaker": "codebreaker", "hangman": "hangman", "all-in-one-math": "allinonemath"}
fails = []


def adb(*a, raw=False):
    r = subprocess.run(["adb", *a], capture_output=True, timeout=90)
    return r.stdout if raw else r.stdout.decode(errors="ignore")


def sh(cmd): return adb("shell", cmd)


def nodes():
    for _ in range(6):
        sh("uiautomator dump /sdcard/u.xml")
        x = adb("exec-out", "cat", "/sdcard/u.xml")
        try:
            return [(n.get("text") or n.get("content-desc") or "", n.get("bounds"), n.get("package")) for n in ET.fromstring(x).iter("node")]
        except ET.ParseError:
            time.sleep(1)
    return []


def texts(): return [t for t, _, _ in nodes() if t]


def wait(text, secs=40):
    end = time.time() + secs
    while time.time() < end:
        if any(text in t for t in texts()): return True
        time.sleep(1)
    return False


def tap(text, exact=False, last=False):
    hit = [b for t, b, _ in nodes() if (t == text if exact else text in t)]
    if not hit: return False
    x1, y1, x2, y2 = map(int, re.findall(r"\d+", hit[-1 if last else 0]))
    sh(f"input tap {(x1 + x2) // 2} {(y1 + y2) // 2}"); time.sleep(1.2)
    return True


def shot(name): (OUT / f"{name}.png").write_bytes(adb("exec-out", "screencap", "-p", raw=True))


def ok(app, what, good):
    print(("PASS" if good else "FAIL"), app, "-", what, flush=True)
    if not good: fails.append(f"{app}: {what}"); shot(f"{app}-FAIL-{len(fails)}")


def front(pkg): return pkg in sh("dumpsys activity activities | grep -E 'ResumedActivity'")
def start(pkg): sh(f"am start -W -n {pkg}/com.vmcapps.shell.MainActivity")
def back(): sh("input keyevent 4"); time.sleep(1.5)


FIRST = {"sudoku": "VMC Sudoku", "kids-math": "What do you want", "code-breaker": "Guess the hidden", "hangman": "wrong guesses left", "all-in-one-math": "Set up practice"}
sh("settings put system accelerometer_rotation 0; settings put global hide_error_dialogs 1")
adb("logcat", "-c")
for app, last in APPS.items():
    pkg = "com.vmcapps." + last
    adb("install", "-r", f"android-test/apk/{app}.apk")
    start(pkg)
    ok(app, "opens and draws", wait(FIRST[app])); time.sleep(1); shot(f"{app}-1-open")

    if app == "sudoku":
        before = sorted(t for t in texts() if t.startswith("Row "))
        ok(app, "board has 81 cells", len(before) == 81)
        tap("Hint"); after = sorted(t for t in texts() if t.startswith("Row "))
        ok(app, "hint fills a cell", before != after)
        time.sleep(1); sh(f"am force-stop {pkg}"); start(pkg); wait(FIRST[app])
        ok(app, "game kept after closing", sorted(t for t in texts() if t.startswith("Row ")) == after)
    if app == "kids-math":
        tap("Addition"); ok(app, "levels show", wait("Sums up to 10", 8))
        tap("Easy"); ok(app, "question shows", wait("1 / 10", 8)); tap("Show me"); shot(f"{app}-2-question")
        back(); ok(app, "Back goes to levels", wait("Sums up to 10", 8))
        back(); ok(app, "Back goes to menu", wait(FIRST[app], 8))
    if app == "code-breaker":
        for c in ("Red", "Red", "Blue", "Green"): tap(c, exact=True, last=True)
        tap("Check", exact=True); ok(app, "guess is scored", wait("8 more tries", 8)); shot(f"{app}-2-guess")
    if app == "hangman":
        for l in "EARS": tap(f"Letter {l}", exact=True)
        left = [x for x in texts() if "wrong guess" in x]
        shot(f"{app}-2-letters")
        word = [x for x in texts() if "blank" in x or (len(x) > 4 and " " in x and x.replace(" ", "").isalpha() and max(map(len, x.split())) == 1)]
        ok(app, f"letters count {left} {word}", bool(left) and ("6 wrong" not in left[0] or any(c in " ".join(word).lower().replace("blank", "") for c in "ears")))
    if app == "all-in-one-math":
        tap("Start", exact=True); ok(app, "practice starts", wait("Problem 1 of 20", 8))
        tap("7", exact=True); tap("Check", exact=True); time.sleep(3)
        ok(app, "answer accepted", wait("Problem 2 of 20", 8))
        r = [b for t, b, _ in nodes() if t == "" and b][:1]
        sh("input tap 350 560"); time.sleep(2); shot(f"{app}-2-keyboard"); sh("input keyevent 111")

    sh("cmd uimode night yes"); time.sleep(3); shot(f"{app}-3-dark"); ok(app, "survives dark mode", front(pkg)); sh("cmd uimode night no"); time.sleep(2)
    before = sorted(x for x in texts() if x.startswith("Row "))
    sh("settings put system user_rotation 1; cmd window user-rotation lock 1; cmd window set-user-rotation lock 1; wm user-rotation lock 1"); time.sleep(4)
    im = adb("exec-out", "screencap", "-p", raw=True); w, h = int.from_bytes(im[16:20], "big"), int.from_bytes(im[20:24], "big")
    ok(app, f"screen turned sideways {w}x{h}", w > h); shot(f"{app}-4-landscape"); ok(app, "survives rotation", front(pkg)); sh("settings put system user_rotation 0; cmd window user-rotation lock 0; cmd window set-user-rotation lock 0; wm user-rotation lock 0"); time.sleep(3)
    ok(app, "content still there after turning back", bool(texts()) and sorted(x for x in texts() if x.startswith("Row ")) == before)
    if app == "kids-math" or app == "hangman":
        for _ in range(3): back()
        ok(app, "Back leaves the app", not front(pkg))
    sh(f"am force-stop {pkg}")
log = adb("logcat", "-d")
(OUT / "logcat.txt").write_text(log)
crash = [l for l in log.splitlines() if ("ANR in com.vmcapps" in l) or ("Process: com.vmcapps" in l)]
ok("all", "no crashes or freezes " + "; ".join(crash)[:300], not crash)
print("\n".join(l for l in log.splitlines() if "chromium" in l and "CONSOLE" in l)[:2000])
sys.exit(bool(fails))
