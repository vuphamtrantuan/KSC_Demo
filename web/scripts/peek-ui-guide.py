import re
from pathlib import Path

p = Path(r"c:\Users\vupha\OneDrive\Desktop\KSC_Demo\UI_Guide") / "Màn Toàn hệ thống – Ban điều hành.html"
text = p.read_text(encoding="utf-8", errors="ignore")
# Unescape unicode escapes in embedded HTML string
parts = re.findall(r"\\u([0-9a-fA-F]{4})", text)
decoded_bits = []
# Extract text content-ish tokens around Vietnamese keywords
keywords = [
    "Toàn hệ thống",
    "Phòng",
    "Nhân viên",
    "LIKE",
    "SHARE",
    "COMMENT",
    "POST",
    "Pilot",
    "Xuất",
    "đối soát",
    "Đối soát",
    "Facebook",
    "TikTok",
    "Quy định",
    "Minh chứng",
    "Ban điều hành",
    "Trưởng phòng",
]
for kw in keywords:
    for m in re.finditer(re.escape(kw), text):
        start = max(0, m.start() - 80)
        end = min(len(text), m.end() + 120)
        snippet = text[start:end]
        snippet = snippet.replace("\\n", " ").replace('\\"', '"').replace("<\\/", "</")
        decoded_bits.append(snippet)

# Also decode a sample of \\uXXXX sequences near keywords in decoded form
def unescape(s: str) -> str:
    return re.sub(r"\\u([0-9a-fA-F]{4})", lambda m: chr(int(m.group(1), 16)), s)

print("=== snippets ===")
seen = set()
for s in decoded_bits:
    s2 = unescape(s)
    s2 = re.sub(r"\s+", " ", s2)
    if s2 in seen:
        continue
    seen.add(s2)
    print(s2[:220])
    print("---")
