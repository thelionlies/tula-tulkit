#!/usr/bin/env python3
"""Write site/sounds.json: how the dictionaries say the words they respell by sound, such as computer, kompyúter.
Run from the project folder: python tools/merge_sounds.py

Each line is the word and its sounds, the first one the default: "ballet baléy báley". A "." stands for the word as it
is spelled, with the bigkas in words.json: "base . beys" is the Filipino báse first, then the English base.
"dph" holds the words of diksiyonaryo.ph, "kwf" the ones found only in KWF, and "clusters" the Tagalog words divided like ka-pre,
and "short" the single letters and shortened words (etc, Jr), which are left out of the lists of rhymes. Phrases are left out, since only the
last word of a line rhymes. A "!" or "?" after a word is dropped.
"""
import json, re, unicodedata
from collections import Counter
from pathlib import Path

DATA, OUT = Path("diksiyonaryo-data"), Path("site/sounds.json")
# spelled like a rare Filipino word, but far better known as English
ENGLISH = set("""also basil bow but data day human iris mule nut page pi pilot suit sunday tutor wail way""".split())
# Filipino words that the rule below misses: 'nay and the sigh hay
MORE = set("hay nay".split())
# scraped wrong or not a sound of the word (kayo, keyów is KO, the knockout)
SKIP = set("""kayo dagum gabog iisa langawen maliban matakwil palakpakan ropeng wen sus ti v y ng ññ sabot
mek tol kkb ksp ra se te""".split())
# sounds to put first: the dictionaries list Hesús, but give Jesus only its English sound, and spell out AIDS first
FIRST = {"jesus": "hesús", "aids": "eyds"}
# read letter by letter even if a word is spelled the same; the other ones (At, La, Mo, NATO) are left out
LETTERS = set("id vat vip i u".split())
# shortened words and titles, left out of the lists of rhymes together with single letters; names, units and symbols (DNA, kg, Fe) stay
SHORT = set("""avoir ca cd cv Dr ed Esq etc gng inc Jr Kgg lc Lt mf mfd Mme mp mtg nh nt nu ob Oct pl pp Pvt qtr sgd sgt
sm St Thurs tn ty""".split())
NAME = dict(a="e+y", b="bi+", c="si+", d="di+", e="i+", f="e+f", g="dyi+", h="eyts", i="a+y", j="dyey", k="key", l="e+l",
            m="e+m", n="e+n", o="ow?", p="pi+", q="kyu", r="a+r", s="e+s", t="ti+", u="yu", v="vi+", w="d[ao]b[ao]lyu",
            x="eks", y="way", z="zi+")
nfc = lambda s: unicodedata.normalize("NFC", s)
# the same as bare() in site/index.html: ñ stays a letter of its own
bare = lambda s: re.sub("[\u0300-\u036f'’‘\\-]", "", unicodedata.normalize("NFD", s.lower()).replace("n\u0303", "ñ"))


# names of languages that were scraped as if they were sounds
LANGUAGES = set("bikol hiligaynon ilokano kapampangan pangasinan sebwano waray".split())


def sounds(p):
    out = []
    for s in re.split(r"[,;/]| o ", p):
        s = nfc(re.sub(r"[•·\-\s()\"]", "", s).lower())
        if re.fullmatch("[a-zñ]*[aeiou][a-zñ]*", bare(s)) and bare(s) not in LANGUAGES and s not in out:
            out.append(s)
    return out


data = {part: json.loads((DATA / name).read_text("utf-8")) for part, name in (("dph", "diksiyonaryo-ph.json"), ("kwf", "kwf.json"))}
listed = {bare(w) for w in json.loads(Path("site/words.json").read_text("utf-8"))}


def filipino():
    """The spellings that are Filipino words, whatever English word is spelled the same. A word counts when diksiyonaryo.ph
    gives it an entry that is Tagalog or borrowed from a language other than English, or when both dictionaries list it.
    Affixes, names of letters, calls such as He!, and old or regional words found in only one dictionary do not count."""
    sure, some = set(), {"dph": set(), "kwf": set()}
    for part, entries in data.items():
        for e in entries:
            origin, sense = e.get("etymology", ""), str((e["senses"] or [""])[0])
            if e.get("pronunciation") or origin.startswith("Ing") or "Ingles" in origin or re.search(r"tawag (at bigkas )?sa |titik|Ika-", sense):
                continue
            for w in re.split("[,/]", e["word"]):
                w = nfc(w.strip(" ?."))
                if w and not re.match("[-–]", w) and not re.search("[-–]$", w):
                    some[part].add(bare(w.strip("!")))
                    if part == "dph" and not w.endswith("!") and (not origin or re.search("Tag|Esp|Tsi", origin)):
                        sure.add(bare(w))
    return (sure | some["dph"] & some["kwf"]) - ENGLISH | MORE, some["dph"]


FILIPINO, own = filipino()
# every entry, affixes and names of letters included: what is spelled like these is not read letter by letter
spelled = {bare(w.strip(" ?!.-–")) for d in data.values() for e in d if not e.get("pronunciation") for w in re.split("[,/]", e["word"])}


def row(k, w, heard):
    if k in SKIP:
        return None
    if 1 < len(k) < 6 and k not in LETTERS and re.search("[aeiou]", k) and (k in spelled or k in listed or k in FILIPINO):
        heard = [s for s in heard if not re.fullmatch("".join(NAME.get(c, c) for c in k), bare(s))]
    heard = [s for s in heard if not (len(s) < 2 and s == k)]
    heard = [FIRST[k], *heard] if k in FIRST else heard
    out = []
    for s in heard:  # a sound that is only the word with its tuldik belongs to the word list, when it is there
        for x in (".", s) if bare(s) == k and k in listed else (s,):
            if x not in out:
                out.append(x)
    if k in FILIPINO:
        out = ["."] + [s for s in out if s != "."]
    elif k in listed and k in own and "." not in out:
        out.append(".")  # a rarer word spelled the same, such as té-am
    return None if all(s == "." or bare(s) == k and k in listed for s in out) else " ".join([w, *out])


seen, out = set(), {}
for part, entries in data.items():
    found = {}
    for e in entries:
        w = nfc(re.sub("[•·]", "", e["word"]).strip(" ,!?.¡¿"))
        if e.get("pronunciation") and re.fullmatch(r"[^\W\d_]+(?:['’\-][^\W\d_]+)*", w) and bare(w) not in seen:
            kept = found.setdefault(bare(w), [w])
            kept += [s for s in sounds(e["pronunciation"]) if s not in kept[1:]]
    seen |= set(found)
    out[part] = [r for k, x in found.items() if (r := row(k, x[0], x[1:]))]


def clusters():
    """Tagalog words whose two consonants stay together in one syllable, as in ka-pre, against the usual ab-lay.
    KWF decides where the dictionaries differ; a "*" marks the ones that diksiyonaryo.ph splits, for the links to it."""
    say = {"dph": {}, "kwf": {}}
    for part, entries in data.items():
        for e in entries:
            s = bare(e["syllables"].replace("·", "•"))
            found = re.findall("[aeiou](•?)[pbtdkgf](•?)[rl](?=[aeiou])", s)
            if found and not e.get("pronunciation") and " " not in s:
                say[part].setdefault(s.replace("•", ""), any(a for a, _ in found))
    both = {**say["dph"], **say["kwf"]}
    return sorted(w + ("*" if say["dph"].get(w) is False else "") for w, together in both.items() if together)


out["short"] = sorted(w for p in ("dph", "kwf") for w in (r.split()[0] for r in out[p]) if len(w) < 2 or w in SHORT)
out["clusters"] = clusters()
OUT.write_text(json.dumps(out, ensure_ascii=False, indent=0) + "\n", "utf-8", newline="\n")
print(len(out["dph"]), "words from diksiyonaryo.ph,", len(out["kwf"]), "only in KWF.")

# a last look: words that the dictionaries use in their own Filipino definitions but that now have an English sound
used = Counter(w for d in data.values() for e in d for w in re.findall(r"[^\W\d_]+", re.sub(r"\([^)]*\)", "", str(e["senses"]))) if w.islower())
print("Check that these are English:", ", ".join(sorted(r.split()[0] for p in (out["dph"], out["kwf"]) for r in p if " . " not in r and not r.endswith(" .") and used[r.split()[0].lower()] > 24)))
