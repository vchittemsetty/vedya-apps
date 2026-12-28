"""Runs another test here on a screen the size of a Fire HD 10. Give the test file, then its app names."""
import runpy, sys
import phone
phone.SMALLEST[0] = 20
phone.sh("settings put system accelerometer_rotation 0; wm size 1200x1920; wm density 240")
sys.argv = sys.argv[1:]
runpy.run_path("android-test/" + sys.argv[0], run_name="__main__")
