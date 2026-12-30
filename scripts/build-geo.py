"""Builds the search lookups in public/geo from GeoNames dumps (CC BY 4.0, geonames.org). Run by hand; output is committed.

  python3 scripts/build-geo.py <dir with GB.txt (export/dump/GB.zip) and zip/GB.txt (export/zip/GB.zip)>

  outcodes.json  {"S1": [53.38, -1.47], ...}   postcode district -> mean position of its GeoNames rows
  places.json    [["York", 53.958, -1.083], ...] populated places in England and Wales with a known population
                 (or an administrative seat), largest first, so the first match on a name is the biggest place
"""
import csv, json, sys
from collections import defaultdict
from pathlib import Path

src = Path(sys.argv[1]); out = Path(__file__).resolve().parents[1] / "public" / "geo"; out.mkdir(parents=True, exist_ok=True)
oc = defaultdict(list)
for r in csv.reader(open(src / "zip" / "GB.txt", encoding="utf8"), delimiter="\t", quoting=csv.QUOTE_NONE):
    if r[9] and r[10]:
        oc[r[1].upper()].append((float(r[9]), float(r[10])))
O = {k: [round(sum(a for a, _ in v) / len(v), 3), round(sum(b for _, b in v) / len(v), 3)] for k, v in sorted(oc.items())}
json.dump(O, open(out / "outcodes.json", "w"), separators=(",", ":"))
P = []
for r in csv.reader(open(src / "GB.txt", encoding="utf8"), delimiter="\t", quoting=csv.QUOTE_NONE):
    if r[6] == "P" and r[10] in ("ENG", "WLS") and r[7] != "PPLX" and (int(r[14] or 0) > 0 or r[7].startswith("PPLA")):
        P.append((int(r[14] or 0), r[1], round(float(r[4]), 3), round(float(r[5]), 3)))
P.sort(key=lambda x: (-x[0], x[1]))
json.dump([[n, a, b] for _, n, a, b in P], open(out / "places.json", "w"), ensure_ascii=False, separators=(",", ":"))
print(len(O), "postcode districts,", len(P), "places")
