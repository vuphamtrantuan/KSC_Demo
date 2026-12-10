import re
from pathlib import Path

p = Path(r"c:\Users\vupha\OneDrive\Desktop\KSC_Demo\UI_Guide") / "Màn Toàn hệ thống – Ban điều hành.html"
text = p.read_text(encoding="utf-8", errors="ignore")
text = text.replace("\\n", "\n").replace('\\"', '"').replace("<\\/", "</")
text = re.sub(r"\\u([0-9a-fA-F]{4})", lambda m: chr(int(m.group(1), 16)), text)
# grab style blocks mentioning .wrap or .recon
for m in re.finditer(r"<style>([\s\S]{200,20000})</style>", text):
    css = m.group(1)
    if ".recon" in css or ".filters" in css or ".kpis" in css:
        Path(r"c:\Users\vupha\OneDrive\Desktop\KSC_Demo\web\scripts\ui-guide-extracted.css").write_text(
            css[:15000], encoding="utf-8"
        )
        print("wrote css", len(css))
        break
else:
    # search for .recon { pattern in file
    idx = text.find(".recon{")
    print("idx", idx)
    if idx > 0:
        Path(r"c:\Users\vupha\OneDrive\Desktop\KSC_Demo\web\scripts\ui-guide-extracted.css").write_text(
            text[idx : idx + 8000], encoding="utf-8"
        )
