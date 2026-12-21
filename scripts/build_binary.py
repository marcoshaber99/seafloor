"""Build the eight-year Seafloor release. See docs/data.md for the format and scope."""

import argparse
import gzip
import hashlib
import json
import math
import re
import struct
import tempfile
from collections import Counter
from datetime import datetime
from pathlib import Path

from vessel_fields import SHIP_TYPES, SHIP_TYPE_TO_ID, imo_jitter
from geo_lookup import CENTROIDS, FLAG_STATE_MAP
from parse_thetis import METRICS, parse

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "data"
PUBLIC = ROOT / "public" / "data"
MAGIC = 0x53464C52
VERSION = 3
STRIDE = 2 + len(METRICS) + 2
ROW = struct.Struct(f"<{STRIDE}d")
HEADER = struct.Struct("<6I8x")
REGISTRIES = {v["iso"]: v["country"] for v in FLAG_STATE_MAP.values()} | {"XX": "Unmapped"}
ISOS = sorted(REGISTRIES)
META = ("imo", "name", "registry", "company_id", "company", "verifier", "technical", "row", "issues")


def encode(value):
    return json.dumps(value, ensure_ascii=False, allow_nan=False, separators=(",", ":")).encode()


def sha(data):
    return hashlib.sha256(data).hexdigest()


def verify_inputs(sources, raw):
    expected = {entry["file"] for entry in sources.values()}
    diff = expected ^ {file.name for file in raw.glob("*.xlsx")}
    if diff:
        raise ValueError(f"Check workbook filenames against data/sources.json — {sorted(diff)}")
    for year, entry in sources.items():
        name = entry["file"]
        if not re.fullmatch(rf"{year}-v[0-9]+-[0-9]{{8}}-EU MRV Publication of information.xlsx", name):
            raise ValueError(f"Unexpected publication name {name}")
        if sha((raw / name).read_bytes()) != entry["sha256"]:
            raise ValueError(f"{name} checksum differs from data/sources.json")


def reconcile(source, full, partial):
    positive = sorted((v for v in full if v["co2"] > 0), key=lambda v: v["imo"])
    for key, rows in (("positive", positive), ("full", full), ("partial_reports", partial)):
        if len(rows) != source[key]:
            raise ValueError(f"{source['file']} {key} count mismatch, got {len(rows)}")
    for key, expected in source["full_sums_t"].items():
        if any(v[key] is None for v in full):
            raise ValueError(f"Missing required {key}")
        total = math.fsum(v[key] for v in full)
        if abs(total - expected) > 0.00001:
            raise ValueError(f"{source['file']} {key} sum mismatch, got {total}")
    return positive


def position(imo, iso, count):
    if iso == "XX":
        return math.nan, math.nan
    lat, lng = CENTROIDS[iso]
    dx, dy = imo_jitter(imo)
    radius = min(math.sqrt(count) / 5, 8)
    return max(-90, min(90, lat + radius * dx)), (lng + radius * dy + 180) % 360 - 180


def publish_year(out, year, entry, vessels, previous):
    _, version, date, _ = entry["file"].split("-", 3)
    revision = int(version[1:])
    counts = Counter(v["registry_iso"] for v in vessels)
    body = bytearray(HEADER.pack(MAGIC, VERSION, len(vessels), STRIDE, year, revision))
    rows = []
    for v in vessels:
        iso = v["registry_iso"]
        values = [math.nan if v[k] is None else v[k] for k in METRICS]
        body.extend(ROW.pack(*position(v["imo"], iso, counts[iso]), *values,
                             SHIP_TYPE_TO_ID[v["type"]], ISOS.index(iso)))
        rows.append([v[k] for k in META])
    index = encode({"version": VERSION, "year": year, "revision": revision, "rows": rows})
    # Keep workbook numbers as doubles. The browser decompresses once per loaded year.
    body = gzip.compress(body, compresslevel=6, mtime=0)
    binary_hash, index_hash = sha(body), sha(index)
    base = f"{year}-{binary_hash[:10]}{index_hash[:10]}"
    (out / f"{base}.bin").write_bytes(body)
    (out / f"{base}.json").write_bytes(index)
    co2 = {v["imo"]: v["co2"] for v in vessels}
    shared = previous.keys() & co2.keys()
    summary = {
        "year": year, "revision": revision, "generated": datetime.strptime(date, "%d%m%Y").date().isoformat(),
        "sourceHash": entry["sha256"], "base": base, "binaryHash": binary_hash, "indexHash": index_hash,
        "full": entry["full"], "partial": entry["partial_reports"], "count": len(vessels),
        "unmapped": counts["XX"], "co2": math.fsum(co2.values()),
        "unmappedCo2": math.fsum(v["co2"] for v in vessels if v["registry_iso"] == "XX"),
        "hasCompany": year >= 2024, "hasEts": year >= 2024,
        "matched": {"count": len(shared), "prior": math.fsum(previous[i] for i in shared),
                    "current": math.fsum(co2[i] for i in shared)} if shared else None,
    }
    return summary, co2


def breakdown(vessels, key, categories):
    grouped = {k: [] for k in categories}
    for v in vessels:
        grouped[v[key]].append(v["co2"])
    return [[len(values), round(math.fsum(values), 5)] for values in grouped.values()]


def write_history(out, histories):
    # A lookup downloads just one bucket. Keep reported zeroes and leave absent years out.
    buckets = [{} for _ in range(32)]
    for imo, entries in sorted(histories.items()):
        if any(entry[1] > 0 for entry in entries):
            buckets[int(imo) % len(buckets)][imo] = entries
    files = []
    for bucket in buckets:
        content = encode(bucket)
        digest = sha(content)
        (out / f"history-{digest[:16]}.json").write_bytes(content)
        files.append(digest)
    return {"ships": sum(map(len, buckets)), "hashes": files}


def build(stage):
    lock = json.loads((DATA / "sources.json").read_text())
    raw = DATA / "raw"
    verify_inputs(lock["years"], raw)
    out, local = stage / "public", stage / "processed"
    out.mkdir()
    local.mkdir()
    years, previous, histories = [], {}, {}
    for year, entry in sorted(lock["years"].items()):
        print(f"Reading {entry['file']}", flush=True)
        full, partial = parse(raw / entry["file"], int(year))
        vessels = reconcile(entry, full, partial)
        for label, rows in (("full", full), ("partial", partial)):
            if rows:
                with (local / f"{year}-{label}.jsonl").open("wb") as file:
                    for row in rows:
                        file.write(encode(row) + b"\n")
        annual, previous = publish_year(out, int(year), entry, vessels, previous)
        annual["byType"] = breakdown(vessels, "type", SHIP_TYPES)
        annual["byRegistry"] = breakdown(vessels, "registry_iso", ISOS)
        for ship in full:
            histories.setdefault(ship["imo"], []).append([
                int(year), ship["co2"], ship["row"], ship["name"], ship["registry_iso"],
            ])
        years.append(annual)
        print(f"  {len(vessels):,} positive, {annual['unmapped']:,} unmapped, {annual['co2']:,.5f} t CO₂")
    manifest = {
        "version": VERSION, "source": lock["source"], "years": years,
        "shipTypes": SHIP_TYPES, "registries": [{"iso": i, "country": REGISTRIES[i]} for i in ISOS],
        "history": write_history(out, histories),
        "binary": "gzip-float64-le", "fields": ["lat", "lng", *METRICS, "type", "registry"], "metadata": META,
    }
    (out / "manifest.json").write_bytes(encode(manifest) + b"\n")


def install(stage, check):
    out, local = stage / "public", stage / "processed"
    if check:
        for path in out.iterdir():
            if path.read_bytes() != (PUBLIC / path.name).read_bytes():
                raise ValueError(f"Release differs at {path.name}")
        print("Rebuilt public files match byte for byte.")
        return
    PUBLIC.mkdir(exist_ok=True)
    (DATA / "processed").mkdir(exist_ok=True)
    manifest = PUBLIC / "manifest.json"
    old = json.loads(manifest.read_text()) if manifest.exists() else {}
    # Write immutable payloads first. Readers switch on the final manifest rename.
    for path in out.iterdir():
        if path.name != manifest.name:
            path.replace(PUBLIC / path.name)
    for path in local.iterdir():
        path.replace(DATA / "processed" / path.name)
    (out / manifest.name).replace(manifest)
    installed = json.loads(manifest.read_text())
    current = {row["base"] for row in installed["years"]}
    for digest in old.get("history", {}).get("hashes", []):
        if re.fullmatch(r"[a-f0-9]{64}", digest):
            file = PUBLIC / f"history-{digest[:16]}.json"
            if digest not in installed["history"]["hashes"]:
                file.unlink(missing_ok=True)
    for row in old.get("years", []):
        if row["base"] not in current and re.fullmatch(r"\d{4}-[a-f0-9]{20}", row["base"]):
            for ext in (".bin", ".json"):
                (PUBLIC / (row["base"] + ext)).unlink(missing_ok=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true", help="Rebuild and compare without installing")
    args = parser.parse_args()
    with tempfile.TemporaryDirectory(dir=DATA, prefix=".stage-") as tmp:
        build(Path(tmp))
        install(Path(tmp), args.check)
