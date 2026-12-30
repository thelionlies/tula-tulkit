#!/usr/bin/env python3
"""Add scraped tuldik forms to site/words.json. Run from the project folder: python tools/merge_words.py

The order of words.json matters: common words come first, and the first form of a spelling is its default reading.
So what is already there keeps its place, a new reading goes right after the known ones, and new words go at the end.

It also writes site/kwf.json: the forms found only in KWF, whose "meaning" links go there instead of diksiyonaryo.ph.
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


def unclear(w):
    """the stress falls before the last two vowels, so the bigkas is only a guess; a known spelling keeps its reading"""
    v = re.findall("[aeiou]([\u0300-\u0302]?)", nfd(w.lower()))
    return len(v) > 2 and not v[-1] and not v[-2]


words, skipped, seen = {}, 0, {"kwf.json": set(), "diksiyonaryo-ph.json": set()}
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
                if name != "kwf.json":
                    seen[name].add((bare(w), e.get("bigkas") or ""))  # listed without tuldik
                continue
            seen[name].add((bare(w), "" if unclear(w) else bigkas(w)))
            if unclear(w) and bare(w) in words:
                continue
            words.setdefault(bare(w), {}).setdefault(bigkas(w), w)
out = [w for forms in words.values() for w in forms.values()]
WORDS.write_text("[\n" + ",\n".join(json.dumps(w, ensure_ascii=False) for w in out) + "\n]\n", "utf-8")
kwf, dph = seen["kwf.json"], seen["diksiyonaryo-ph.json"]
if kwf and dph:
    only = [w for w in out if (k := (bare(w), bigkas(w))) in kwf and k not in dph and (k[0], "") not in dph]
    Path("site/kwf.json").write_text("[\n" + ",\n".join(json.dumps(w, ensure_ascii=False) for w in only) + "\n]\n", "utf-8")
    print(len(only), "forms are only in KWF.")
print(f"{before} forms before, {len(out)} now. Skipped {skipped} phrases, affixes and words without tuldik.")
