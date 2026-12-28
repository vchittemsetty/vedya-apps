"""Tests the apps without ads and saves screenshots to out/. Name apps to test only those."""
import sys, time
from phone import *

APPS = {"sudoku": "sudoku", "kids-math": "kidsmath", "code-breaker": "codebreaker", "hangman": "hangman", "all-in-one-math": "allinonemath"}
FIRST = {"sudoku": "VMC Sudoku", "kids-math": "What do you want", "code-breaker": "Guess the hidden", "hangman": "wrong guesses left", "all-in-one-math": "Set up practice"}
sh("settings put system accelerometer_rotation 0; settings put global hide_error_dialogs 1")
adb("logcat", "-c")
for app, last in APPS.items():
    if sys.argv[1:] and app not in sys.argv[1:]: continue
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
    if app in ("kids-math", "all-in-one-math"):
        sh(f"am force-stop {pkg}"); start(pkg); wait(FIRST[app])
        ok(app, "the privacy link shows", tap("rivacy policy")); time.sleep(6); shot(f"{app}-5-privacy"); ok(app, "and opens the browser", not front(pkg))
        start(pkg); wait(FIRST[app])
    if app == "kids-math" or app == "hangman":
        for _ in range(3): back()
        ok(app, "Back leaves the app", not front(pkg))
    sh(f"am force-stop {pkg}")
finish()
