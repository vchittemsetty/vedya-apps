"""Finds out why an app doesn't open: keeps the device log running from before the start."""
import subprocess, sys, time
app = sys.argv[1]; pkg = "com.vmcapps.paramapada"
def adb(*a, t=60):
    try: return subprocess.run(["adb", *a], capture_output=True, timeout=t).stdout.decode(errors="ignore")
    except subprocess.TimeoutExpired: return f"TIMEOUT {a}\n"
print(adb("shell", "free -m; settings put global hide_error_dialogs 1"))
f = open("log.txt", "w"); p = subprocess.Popen(["adb", "logcat", "-v", "time"], stdout=f)
print(adb("install", "-r", f"android-test/apk/{app}-pretend.apk", t=120))
t0 = time.time(); print(adb("shell", f"am start -W -n {pkg}/com.vmcapps.shell.GameActivity"))
for i in range(6):
    time.sleep(8)
    a = time.time(); print(f"== {a - t0:.0f}s", adb("shell", f"dumpsys activity activities | grep ResumedActivity | head -1; top -b -n 1 -m 5 | tail -5; free -m | sed -n 2p", t=40), f"took {time.time() - a:.0f}s", flush=True)
print("QEMU", subprocess.run("pgrep -a qemu | cut -c1-80; adb devices; sudo dmesg | tail -8", shell=True, capture_output=True).stdout.decode())
p.kill(); f.close()
import re
L = [l.strip()[:230] for l in open("log.txt", errors="ignore")]
i = next((k for k, l in enumerate(L) if "START u0" in l and pkg in l), 0)
print("LINES", len(L), "from", i)
K = re.compile(r"vmcapps|lowmem|lmkd|died|ANR|chromium|FATAL|DEBUG|crash|Watchdog|gralloc|OutOf|E/")
print("\n".join([l for l in L[i:] if K.search(l)][:20]))
