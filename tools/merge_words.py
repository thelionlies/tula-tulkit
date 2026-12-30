#!/usr/bin/env python3
"""Add scraped tuldik forms to site/words.json. Run from the project folder: python tools/merge_words.py

The order of words.json matters: common words come first, and the first form of a spelling is its default reading.
So what is already there keeps its place, a new reading goes right after the known ones, and new words go at the end.
"""
import json, re, unicodedata
from pathlib import Path

WORDS, DATA = Path("site/words.json"), Path("diksiyonaryo-data")
nfd = lambda s: unicodedata.normalize("NFD", s)
bare = lambda s: re.sub("[\u0300-\u036f'’‘\\-]", "", nfd(s.lower()))
MARK = re.compile("[\u0300\u0301\u0302]")


def bigkas(w):
    v = re.findall("[aeiou]([\u0300-\u0302]?)", nfd(w.lower()))
    return {"\u0300": "malumi", "\u0302": "maragsa", "\u0301": "mabilis"}.get(v[-1] if v else "", "malumay")


words, added, skipped = {}, 0, 0
for w in json.loads(WORDS.read_text("utf-8")):
    words.setdefault(bare(w), {}).setdefault(bigkas(w), w)
before = sum(map(len, words.values()))
for name in ("kwf.json", "diksiyonaryo-ph.json"):
    path = DATA / name
    if not path.exists():
        print("not found, skipped:", path)
        continue
    for e in json.loads(path.read_text("utf-8")):
        # derived forms look like "kaaníbin: Pandiwa"
        for w in [e["word"], *(d.split(":")[0] for d in e.get("derived", []))]:
            w = unicodedata.normalize("NFC", re.sub("[•·]", "", w).strip(" ,!?."))
            if not MARK.search(nfd(w)) or not re.fullmatch(r"[^\W\d_]+(?:-[^\W\d_]+)*", w):
                skipped += 1
                continue
            words.setdefault(bare(w), {}).setdefault(bigkas(w), w)
out = [w for forms in words.values() for w in forms.values()]
WORDS.write_text("[\n" + ",\n".join(json.dumps(w, ensure_ascii=False) for w in out) + "\n]\n", "utf-8")
print(f"{before} forms before, {len(out)} now. Skipped {skipped} phrases, affixes and words without tuldik.")
