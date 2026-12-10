import re
from pathlib import Path

p = Path(r"c:\Users\vupha\OneDrive\Desktop\KSC_Demo\UI_Guide") / "Màn Toàn hệ thống – Ban điều hành.html"
text = p.read_text(encoding="utf-8", errors="ignore")
text = text.replace("\\n", "\n").replace('\\"', '"').replace("<\\/", "</")
text = re.sub(r"\\u([0-9a-fA-F]{4})", lambda m: chr(int(m.group(1), 16)), text)

# Find page label and major structure chunks
for label in re.findall(r'data-label="([^"]+)"', text):
    print("PAGE:", label)

# Extract body-like content around class="top" through note
idx = text.find('class="top"')
print("top idx", idx)
if idx > 0:
    chunk = text[idx : idx + 12000]
    # strip tags lightly for structure
    chunk = re.sub(r"<sc-raw-[a-z]+>", "", chunk)
    chunk = re.sub(r"</sc-raw-[a-z]+>", "", chunk)
    Path(r"c:\Users\vupha\OneDrive\Desktop\KSC_Demo\web\scripts\ui-structure.html").write_text(
        chunk, encoding="utf-8"
    )
    print("wrote structure", len(chunk))

# list class names used
classes = sorted(set(re.findall(r'class="([^"]+)"', text[idx:idx+20000] if idx>0 else text[:20000])))
print("classes sample:", classes[:80])
