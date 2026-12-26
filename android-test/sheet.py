import base64, io
from pathlib import Path
from PIL import Image
fs = sorted(Path("out").glob("*.png")); W, H = 432, 432
s = Image.new("RGB", (W * 4, H * -(-len(fs) // 4)), "#888")
for i, f in enumerate(fs):
    try: im = Image.open(f).convert("RGB")
    except Exception: continue
    im.thumbnail((W - 4, H - 4)); s.paste(im, (i % 4 * W, i // 4 * H)); print("SHEET", i, f.name)
b = io.BytesIO(); s.save(b, "JPEG", quality=70)
d = base64.b64encode(b.getvalue()).decode()
for i in range(0, len(d), 4000): print("B64:" + d[i:i + 4000])
