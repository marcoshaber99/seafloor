"""Read annual and partial MRV reports. Keep worksheet identity and source row numbers."""

import calendar
import math
import re
import unicodedata
from contextlib import closing

import openpyxl

from vessel_fields import SHIP_TYPES
from geo_lookup import normalize_flag


COMMON = {
    "imo": "Ship / IMO Number",
    "name": "Ship / Name",
    "type": "Ship type",
    "period": "Reporting Period",
    "technical": "Technical efficiency",
    "registry": "Port of Registry",
    "verifier": "Verifier Name",
    "fuel": "Total fuel consumption [m tonnes]",
    "co2": "Total CO₂ emissions [m tonnes]",
    "between": "CO₂ emissions from all voyages between ports under a MS jurisdiction [m tonnes]",
    "departing": "CO₂ emissions from all voyages which departed from ports under a MS jurisdiction [m tonnes]",
    "arriving": "CO₂ emissions from all voyages to ports under a MS jurisdiction [m tonnes]",
    "at_berth": "CO₂ emissions which occurred within ports under a MS jurisdiction at berth [m tonnes]",
}
MODERN = {
    "company_id": "Company / IMO Number",
    "company": "Company / Name",
    "within_ports": "CO₂ emissions which occurred within ports under a MS jurisdiction [m tonnes]",
    "ets": "CO2 emissions to be reported under Directive 2003/87/EC [m tonnes]",
    "ch4": "Total CH₄ emissions [m tonnes]",
    "n2o": "Total N₂O emissions [m tonnes]",
    "co2e": "Total CO₂eq emissions [m tonnes]",
}
METRICS = ("co2", "ets", "fuel", "hours", "kg_per_nm", "between", "departing", "arriving",
           "at_berth", "within_ports", "ch4", "n2o", "co2e")


def clean(value):
    return " ".join(unicodedata.normalize("NFKC", str(value or "")).split()).casefold()


def columns(rows, year):
    groups, _, labels = (next(rows) for _ in range(3))
    fields = {}
    group = ""
    for i, (heading, label) in enumerate(zip(groups, labels, strict=True)):
        group = clean(heading) or group
        key = clean(label)
        if key in ("name", "imo number"):
            key = f"{group} / {key}"
        fields.setdefault(key, []).append(i)
    required = COMMON.copy()
    if year >= 2024:
        required.update(MODERN)
    required["hours"] = ("Total " if year < 2020 else "") + ("time spent at sea [hours]")
    prefix = "Annual average " if year < 2024 else ""
    required["kg_per_nm"] = prefix + "CO₂ emissions per distance [kg CO₂ / n mile]"
    indices = {}
    for key, label in required.items():
        matches = fields.get(clean(label), [])
        if len(matches) != 1:
            raise ValueError(f"{year} expected one '{label}', found {len(matches)}")
        indices[key] = matches[0]
    return indices


def number(value):
    if value in (None, "", "N/A", "Division by zero!"):
        return None
    n = float(value)
    if not math.isfinite(n):
        raise ValueError(f"Non-finite measurement {value!r}")
    return n


def text(value):
    return None if value is None else str(value).strip() or None


def identifier(value):
    return re.sub(r"\.0+$", "", text(value) or "") or None


def read_row(row, fields, year, partial, line):
    def get(key):
        return row[fields[key]] if key in fields else None

    imo = identifier(get("imo"))
    if not imo or not re.fullmatch(r"[0-9]{7}", imo) or (
        sum(int(d) * (7-i) for i, d in enumerate(imo[:6])) % 10 != int(imo[-1])
    ):
        raise ValueError(f"Invalid ship IMO {imo!r}")
    period = identifier(get("period"))
    if not (period and (period.startswith(f"{year} (") if partial else period == str(year))):
        raise ValueError(f"Unexpected reporting period {period!r}")
    name, kind = text(get("name")), text(get("type"))
    if not name or kind not in SHIP_TYPES:
        raise ValueError(f"Unexpected ship {name!r} or type {kind!r}")
    metrics = {k: number(get(k)) for k in METRICS}
    if metrics["co2"] is None or metrics["co2"] < 0:
        raise ValueError(f"Invalid total CO₂ for {imo}")
    issues = []
    if (metrics["hours"] or 0) > (8784 if calendar.isleap(year) else 8760):
        issues.append("excess_hours")
    if (metrics["ets"] or 0) > metrics["co2"] + 1:
        issues.append("ets_above_co2")
    registry = text(get("registry"))
    return {
        "row": line, "period": period, "imo": imo, "name": name, "type": kind,
        "registry": registry, "registry_iso": normalize_flag(registry)["iso"],
        "company_id": identifier(get("company_id")), "company": text(get("company")),
        "verifier": text(get("verifier")), "technical": text(get("technical")),
        **metrics, "issues": issues,
    }


def read_sheet(sheet, year, partial):
    rows = sheet.iter_rows(values_only=True)
    fields = columns(rows, year)
    reports = []
    seen = set()
    for line, row in enumerate(rows, 4):
        if not any(row):
            continue
        try:
            report = read_row(row, fields, year, partial, line)
            if not partial and report["imo"] in seen:
                raise ValueError(f"Duplicate annual IMO {report['imo']}")
            seen.add(report["imo"])
            reports.append(report)
        except (ValueError, TypeError) as exc:
            raise ValueError(f"{sheet.title} row {line} — {exc}") from exc
    return reports


def parse(path, year):
    with closing(openpyxl.load_workbook(path, read_only=True, data_only=True, keep_links=False)) as book:
        full = f"{year} Full ERs" if year >= 2024 else str(year)
        partial = f"{year} Partial ERs"
        expected = {full, partial} if year >= 2024 else {full}
        if set(book.sheetnames) != expected:
            raise ValueError(f"{path.name} unexpected worksheets {book.sheetnames}")
        return (read_sheet(book[full], year, False),
                read_sheet(book[partial], year, True) if partial in expected else [])
