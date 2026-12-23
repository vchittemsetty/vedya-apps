"""Opens the game as a new player several times and checks that the ad privacy link is there exactly when Google asks for it."""
import time
from phone import *

PKG = "com.vmcapps.pulimeka"
sh("settings put global hide_error_dialogs 1")
adb("install", "-r", "android-test/apk/puli-meka-pretend.apk")
for i in range(8):
    adb("logcat", "-c"); sh(f"pm clear {PKG}"); start(PKG, "GameActivity"); wait("Who's playing")
    end = time.time() + 40
    while time.time() < end and "Banner loaded" not in adb("logcat", "-d", "-s", "Ads:*"): time.sleep(1)
    time.sleep(2); tap("Cancel", exact=True)
    need = "Privacy link: REQUIRED" in adb("logcat", "-d", "-s", "Ads:*")
    ok("puli-meka", f"new player {i + 1}: link needed {need}, and shown to match", wait("Ad privacy choices", 8) == need)
    print("\n".join(adb("logcat", "-d", "-s", "Ads:*", "UserMessagingPlatform:*", "chromium:*").splitlines()[1:]))
finish()
