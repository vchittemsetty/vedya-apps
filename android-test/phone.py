"""Taps, reads and photographs an app on an Android emulator through adb. Used by run.py and ads.py."""
import re, subprocess, sys, time
from pathlib import Path
import xml.etree.ElementTree as ET

OUT = Path("out"); OUT.mkdir(exist_ok=True)
fails = []


def adb(*a, raw=False):
    try:
        r = subprocess.run(["adb", *a], capture_output=True, timeout=90)
    except subprocess.TimeoutExpired:
        print("SLOW adb", *a, flush=True)
        return b"" if raw else ""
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


SMALLEST = [60]  # in pixels; a tablet draws text with fewer pixels, so amazon.py lowers it


def on_screen(bounds):  # a web page also lists what is scrolled out of view, with little height
    x1, y1, x2, y2 = map(int, re.findall(r"-?\d+", bounds))
    return y2 - y1 > SMALLEST[0] and x2 - x1 > min(30, 2 * SMALLEST[0])


def tap(text, exact=False, last=False):
    hit = [b for t, b, _ in nodes() if (t == text if exact else text in t) and on_screen(b)]
    if not hit: return False
    x1, y1, x2, y2 = map(int, re.findall(r"\d+", hit[-1 if last else 0]))
    sh(f"input tap {(x1 + x2) // 2} {(y1 + y2) // 2}"); time.sleep(1.2)
    return True


def shot(name): (OUT / f"{name}.png").write_bytes(adb("exec-out", "screencap", "-p", raw=True))


def ok(app, what, good):
    print(("PASS" if good else "FAIL"), app, "-", what, flush=True)
    if not good: fails.append(f"{app}: {what}"); shot(f"{app}-FAIL-{len(fails)}")


def front(pkg): return pkg in sh("dumpsys activity activities | grep -E 'ResumedActivity'")
def start(pkg, screen="MainActivity"): sh(f"am start -W -n {pkg}/com.vmcapps.shell.{screen}")
def back(): sh("input keyevent 4"); time.sleep(1.5)


def turn(sideways):
    n = int(sideways)
    sh(f"settings put system user_rotation {n}; cmd window user-rotation lock {n}; cmd window set-user-rotation lock {n}; wm user-rotation lock {n}"); time.sleep(4)


def finish():
    log = adb("logcat", "-d")
    (OUT / "logcat.txt").write_text(log)
    crash = [l for l in log.splitlines() if ("ANR in com.vmcapps" in l) or ("Process: com.vmcapps" in l)]
    ok("all", "no crashes or freezes " + "; ".join(crash)[:300], not crash)
    print("\n".join(l for l in log.splitlines() if "chromium" in l and "CONSOLE" in l)[:2000])
    sys.exit(bool(fails))
