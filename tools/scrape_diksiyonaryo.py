#!/usr/bin/env python3
"""Save two Filipino dictionaries as JSON, one file per letter plus one combined file each.

    pip install requests beautifulsoup4
    python scrape_diksiyonaryo.py            both sites
    python scrape_diksiyonaryo.py kwf        KWF Diksiyonaryo only
    python scrape_diksiyonaryo.py dph        diksiyonaryo.ph (UP) only
    python scrape_diksiyonaryo.py kwf --letters K --pages 2     quick test

Each entry has its definitions, bigkas (from the tuldik; empty if there is none), source and link.
Every page is saved in raw/ first (or in the folder given with --raw), so stop it any time (Ctrl+C) and run it again to carry on.
It uses only the A-Z lists, which both sites' robots.txt allow, one page at a time.
For personal use: the definitions belong to the dictionaries.
"""
import argparse, json, re, sys, time, unicodedata
from pathlib import Path
from urllib.parse import quote, urljoin
import requests
from bs4 import BeautifulSoup

OUT = Path("diksiyonaryo-data")
RAW = OUT / "raw"
LETTERS = "A B C D E F G H I J K L M N Ñ Ng O P Q R S T U V W X Y Z".split()
WEB = requests.Session()
WEB.headers["User-Agent"] = "Mozilla/5.0 (personal dictionary backup; one request at a time)"
last = {}


def get(site, name, url, delay):
    """Return a page, from disk if it was already saved."""
    path = RAW / site / (name + ".html")
    if path.exists():
        return path.read_text("utf-8")
    for attempt in range(4):
        time.sleep(max(0, last.get(site, 0) + delay - time.time()))
        try:
            r = WEB.get(url, timeout=60)
        except requests.RequestException as e:
            r, why = None, str(e)
        last[site] = time.time()
        if r is not None:
            if r.status_code in (401, 403, 429):
                sys.exit(f"{site} refused the request ({r.status_code}). Stopping. Try again later.")
            if r.ok:
                r.encoding = "utf-8"
                path.parent.mkdir(parents=True, exist_ok=True)
                path.write_text(r.text, "utf-8")
                return r.text
            why = f"HTTP {r.status_code}"
        print(f"  {why}, trying again")
        time.sleep(30 * (attempt + 1))
    sys.exit(f"Could not load {url}. Run the script again to carry on from here.")


def text(el):
    return re.sub(r"\s+", " ", el.get_text(" ", strip=True)).replace(" ,", ",").strip() if el else ""


def plain(w):
    return re.sub("[•·]", "", w).strip()


def bigkas(w):
    """malumay, mabilis, malumi or maragsa, read from the tuldik of the last word; empty when it has none"""
    w = unicodedata.normalize("NFD", w.lower().strip(" !?.,()")).split(" ")[-1]
    v = re.findall("[aeiou]([\u0300-\u0302]?)", w)
    if not v:
        return ""
    if v[-1]:
        return {"\u0300": "malumi", "\u0302": "maragsa", "\u0301": "mabilis"}[v[-1]]
    return "malumay" if len(v) > 1 and v[-2] == "\u0301" else ""


# ---------- KWF: 40 entries a page, ?letter=K&page=2
def kwf_entries(soup, url):
    for card in soup.select("div.feature-new"):
        h, body = card.find("h4"), card.select_one(".card-body")
        if not h or not body:
            continue
        e = {"word": plain(text(h)), "syllables": text(h), "bigkas": bigkas(plain(text(h))), "pos": "", "senses": [], "derived": []}
        labels = []
        for block in body.find_all("div", recursive=False):
            for li in block.find_all("li"):
                e["derived"].append(text(li).lstrip("• ").strip())
            ps = block.find_all("p")
            for p in ps:
                sense = {}
                ex = [text(s) for s in p.find_all("span", style=re.compile("italic")) if text(s)]
                see = [text(a) for a in p.select("a.xref")]
                for s in p.find_all("span"):
                    if s.parent is not None:
                        s.extract()
                sense["definition"] = re.sub(r"^\d+\.\s*", "", text(p))
                if ex:
                    sense["examples"] = ex
                if see:
                    sense["see"] = see
                e["senses"].append(sense)
            if not ps and not block.find("li") and text(block):
                labels.append(text(block))
        e["pos"] = labels[0] if labels else ""
        if len(labels) > 1:  # a word without tuldik is followed by how it is said, any other by its root
            if e["bigkas"] or not bigkas(plain(labels[1])):
                e["root"] = labels[1]
            else:
                e["pronunciation"], e["bigkas"] = labels[1], bigkas(plain(labels[1]))
        if len(labels) > 2:
            e["etymology"] = labels[2]
        if len(labels) > 3:
            e["notes"] = labels[3:]
        e["source"], e["url"] = "KWF Diksiyonaryo ng Wikang Filipino", url
        yield e


def kwf(letter, limit):
    page, pages, out = 1, 1, []
    while page <= pages and (not limit or page <= limit):
        url = f"https://kwfdiksiyonaryo.ph/?letter={quote(letter)}&page={page}"
        soup = BeautifulSoup(get("kwf", f"{letter}-{page:04}", url, 5), "html.parser")
        m = re.search(r"sa\s+([\d,]+)\s+lahok", soup.get_text(" "))
        total = int(m[1].replace(",", "")) if m else 0
        pages = max(1, -(-total // 40))
        found = list(kwf_entries(soup, url))
        if total and not found:
            sys.exit(f"KWF {letter} page {page} has no entries. The site's layout may have changed.")
        out += found
        print(f"KWF {letter} {page}/{pages}  {len(out)} of {total}", flush=True)
        page += 1
    return out


# ---------- diksiyonaryo.ph (UP): follow the page numbers in the list
def dph_entries(soup):
    for a in soup.find_all("article"):
        name = a.find(itemprop="name")
        if not name:
            continue
        link, said = name.find("a", href=True), text(name.find(itemprop="alternateName")).strip("()")
        head = text(link) or text(name)
        e = {"word": plain(head), "syllables": head, "bigkas": bigkas(plain(head)) or bigkas(plain(said)), "pos": text(a.find(itemprop="termCode")), "senses": []}
        if said:
            e["pronunciation"] = said
        origin = text(a.select_one('header [aria-label="Etymology"]'))
        if origin:
            e["etymology"] = origin.strip("[] ")
        header = a.find("header")
        meta = [text(s) for s in header.select("aside > *")] if header else []
        meta = [m for m in meta if m and m not in ("|", e["pos"], origin)]
        if meta:
            e["notes"] = meta
        for li in a.select("ol > li"):
            sense = {"definition": " ".join(text(d) for d in li.find_all(itemprop="description")) or text(li)}
            full = re.sub(r"^\d+\s*:\s*", "", text(li)).lstrip(": ")
            if full != sense["definition"]:
                sense["full"] = full
            e["senses"].append(sense)
        if not e["senses"]:
            e["text"] = text(a)
        e["source"], e["url"] = "UP Diksiyonaryong Filipino, diksiyonaryo.ph", urljoin("https://diksiyonaryo.ph/", link["href"]) if link else ""
        yield e


def dph(letter, limit):
    todo, seen, out = [1], set(), []
    while todo and (not limit or len(seen) < limit):
        n = todo.pop(0)
        if n in seen:
            continue
        seen.add(n)
        url = f"https://diksiyonaryo.ph/list/{quote(letter)}?page={n}"
        soup = BeautifulSoup(get("diksiyonaryo-ph", f"{letter}-{n:05}", url, 2), "html.parser")
        out += dph_entries(soup)
        more = {int(m[1]) for a in soup.find_all("a", href=True) if (m := re.search(r"[?&]page=(\d+)", a["href"]))}
        todo = sorted((set(todo) | more) - seen)
        print(f"diksiyonaryo.ph {letter} page {n}  {len(out)} entries, {len(todo)} known pages left", flush=True)
    return out


def save(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data, ensure_ascii=False, indent=1), "utf-8")


def main():
    global RAW
    ap = argparse.ArgumentParser()
    ap.add_argument("site", nargs="?", choices=["kwf", "dph", "both"], default="both")
    ap.add_argument("--letters", nargs="+", default=LETTERS)
    ap.add_argument("--pages", type=int, default=0, help="pages per letter, for a quick test")
    ap.add_argument("--raw", type=Path, default=RAW, help="where to keep the saved pages")
    a = ap.parse_args()
    RAW = a.raw
    for key, folder, fn in [("kwf", "kwf", kwf), ("dph", "diksiyonaryo-ph", dph)]:
        if a.site not in (key, "both"):
            continue
        for letter in a.letters:
            save(OUT / folder / f"{letter}.json", fn(letter, a.pages))
        everything = [e for l in LETTERS if (p := OUT / folder / f"{l}.json").exists() for e in json.loads(p.read_text("utf-8"))]
        save(OUT / f"{folder}.json", everything)
        print(f"Done: {len(everything)} entries in {OUT / folder}.json")


if __name__ == "__main__":
    main()
