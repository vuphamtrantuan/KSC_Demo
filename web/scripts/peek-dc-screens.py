import re
from pathlib import Path

guide = Path(r"c:\Users\vupha\OneDrive\Desktop\KSC_Demo\UI_Guide")
out = Path(r"c:\Users\vupha\OneDrive\Desktop\KSC_Demo\web\scripts\ui-screens-summary.txt")
lines = []

def unescape(s: str) -> str:
    s = s.replace("\\n", "\n").replace('\\"', '"').replace("<\\/", "</")
    return re.sub(r"\\u([0-9a-fA-F]{4})", lambda m: chr(int(m.group(1), 16)), s)

for f in sorted(guide.glob("*.dc.html")):
    raw = f.read_text(encoding="utf-8", errors="ignore")
    text = unescape(raw)
    lines.append(f"\n===== {f.name} =====")
    # title
    m = re.search(r"<title>([^<]+)</title>", text)
    lines.append(f"title: {m.group(1) if m else '?'}")
    # visible text-ish Vietnamese + key labels
    # grab between class="wrap" and end of body-ish
    idx = text.find('class="wrap"')
    if idx < 0:
        idx = text.find("class='wrap'")
    chunk = text[idx : idx + 15000] if idx >= 0 else text[:8000]
    # remove style/script
    chunk = re.sub(r"<style[\s\S]*?</style>", " ", chunk)
    chunk = re.sub(r"<script[\s\S]*?</script>", " ", chunk)
    chunk = re.sub(r"<sc-raw-[a-z]+[^>]*>", "", chunk)
    chunk = re.sub(r"</sc-raw-[a-z]+>", "", chunk)
    # extract text nodes roughly
    texts = re.findall(r">([^<>{]{2,120})<", chunk)
    cleaned = []
    for t in texts:
        t = re.sub(r"\s+", " ", t).strip()
        if not t or t in cleaned:
            continue
        if len(t) < 2:
            continue
        cleaned.append(t)
    lines.append("TEXT: " + " | ".join(cleaned[:80]))

    # nav-like items if any
    nav = re.findall(r"(Giám sát|KPI|Nhân viên|Phòng|Toàn hệ thống|Chứng cứ|Minh chứng|Duyệt|Nhập|Quy định|Nhật ký|Chất lượng|Vai trò|sidebar|nav|menu)", chunk, re.I)
    lines.append("KEYWORDS: " + ", ".join(dict.fromkeys(nav)))

out.write_text("\n".join(lines), encoding="utf-8")
print("wrote", out, "lines", len(lines))
