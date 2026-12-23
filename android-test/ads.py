"""Tests Puli Meka, the first app with ads and one purchase, and saves screenshots to out/.
puli-meka-pretend.apk has a pretend store, puli-meka-testads.apk the real one. Both show Google's test ads."""
import time
from phone import *

PKG = "com.vmcapps.pulimeka"
TAG = "puli-meka"


def banners(): return adb("logcat", "-d", "-s", "Ads:*").count("Banner loaded")


def views():
    for _ in range(6):
        sh("uiautomator dump /sdcard/u.xml")
        try:
            return [(n.get("class"), n.get("bounds")) for n in ET.fromstring(adb("exec-out", "cat", "/sdcard/u.xml")).iter("node")]
        except ET.ParseError:
            time.sleep(1)
    return []


def page_height():
    """Height of the game's own area. It shrinks when a banner is on screen."""
    b = [tuple(map(int, re.findall(r"\d+", b))) for c, b in views() if c == "android.webkit.WebView"]
    return max((y2 - y1 for x1, y1, x2, y2 in b), default=0)


def until(test, secs=60):
    end = time.time() + secs
    while time.time() < end:
        if test(): return True
        time.sleep(2)
    return False


def fresh():
    adb("logcat", "-c"); sh(f"pm clear {PKG}"); start(PKG, "GameActivity")
    good = wait("Who's playing"); time.sleep(6)  # the banner's space opens up in the meantime
    for _ in range(3):
        if not any("Who's playing" in t for t in texts()): break
        tap("Start", exact=True)
    return good


def find(text):
    for _ in range(6):
        if tap(text): return True
        sh("input swipe 100 1000 100 500 300"); time.sleep(1)
    return False


def buy(choice):
    """Opens the purchase box, presses the buy button and picks an answer in the pretend store."""
    if not any("Not now" in t for t in texts()): find("Remove ads")
    time.sleep(1)
    return tap("Remove ads, $2.99", last=True) and wait("Pretend store", 10) and (tap(choice.upper()) or tap(choice))


sh("settings put system accelerometer_rotation 0; settings put global hide_error_dialogs 1")
adb("install", "-r", f"android-test/apk/{TAG}-pretend.apk")
ok(TAG, "opens on the new game box", fresh())
ok(TAG, "test banner loads", until(banners)); time.sleep(3); shot("1-banner")
small = page_height()

turn(True); time.sleep(8); ok(TAG, "no banner on a phone held sideways", banners() == 1); shot("2-landscape")
turn(False); ok(TAG, "banner is back after turning back", until(lambda: banners() >= 2)); time.sleep(3)
ok(TAG, "same room for the game as before", page_height() == small)

for _ in range(4): sh("input swipe 100 1000 100 500 300"); time.sleep(1)  # the link is at the very end
if "Privacy link: REQUIRED" in adb("logcat", "-d", "-s", "Ads:*"):  # Google decides by the test machine's location
    ok(TAG, "ad privacy link opens Google's form", find("Ad privacy choices") and wait("My data preferences", 25)); shot("2-privacy")
else:
    ok(TAG, "no ad privacy link where Google doesn't ask for one", "Ad privacy choices" not in texts())
sh(f"am force-stop {PKG}"); start(PKG, "GameActivity"); wait("goats"); time.sleep(8)

ok(TAG, "cancel a purchase", buy("Cancel")); time.sleep(2); shot("3-cancelled")
ok(TAG, "ads stay after cancelling", page_height() == small)
ok(TAG, "ask for approval", buy("Approve later"))
ok(TAG, "says it is waiting", wait("Waiting for approval", 8)); shot("4-waiting")
ok(TAG, "late approval reaches the page", wait("Ads are off", 40)); time.sleep(1); shot("5-approved")
big = page_height()
ok(TAG, f"banner space is given back {small} to {big}", big > small)
sh(f"am force-stop {PKG}"); adb("logcat", "-c"); start(PKG, "GameActivity"); wait("goats"); time.sleep(12); shot("6-reopened")
ok(TAG, "no privacy link without ads", not any("Ad privacy" in t for t in texts()))
ok(TAG, "no ads after reopening", banners() == 0 and page_height() == big)

fresh(); until(banners); time.sleep(2)
ok(TAG, "pay", buy("Pay")); ok(TAG, "ads go at once", wait("Ads are off", 10) and until(lambda: page_height() == big, 10)); shot("7-paid")

sh("svc wifi disable; svc data disable"); time.sleep(5)
ok(TAG, "opens offline", fresh()); time.sleep(8); shot("8-offline")
ok(TAG, "no banner and no gap offline", banners() == 0 and page_height() == big)
sh("svc wifi enable; svc data enable"); time.sleep(12)
sh("input keyevent 3"); time.sleep(2); start(PKG, "GameActivity")
ok(TAG, "banner comes once online again", until(banners))

adb("install", "-r", f"android-test/apk/{TAG}-testads.apk"); sh(f"am force-stop {PKG}")
ok("play store", "opens", fresh()); ok("play store", "banner loads", until(banners))
find("Remove ads"); time.sleep(1); tap("Remove ads", last=True)
ok("play store", "says so when Google Play can't be reached", wait("reach the store", 20)); shot("9-no-store")
for _ in range(4): back()
ok("play store", "Back leaves the app", not front(PKG))
print("\n".join(l for l in adb("logcat", "-d", "-s", "Ads:*").splitlines()[-10:]))
finish()
