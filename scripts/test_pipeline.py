"""Small synthetic fixtures for the workbook reader and the release gate."""

import math
import tempfile
import unittest
from pathlib import Path

from openpyxl import Workbook

from build_binary import position, reconcile, sha, verify_inputs
from parse_thetis import COMMON, MODERN, number, read_sheet


def sheet(year, partial=False):
    """Put the verifier before both names and the company before the ship."""
    labels = {"verifier": COMMON["verifier"]}
    if year >= 2024:
        labels.update(MODERN)
    labels.update(COMMON)
    labels.update(hours="Time spent at sea [hours]", kg_per_nm=(
        ("Annual average " if year < 2024 else "") + "CO₂ emissions per distance [kg CO₂ / n mile]"
    ))
    tab = Workbook().active
    tab.title = str(year)
    tab.append(["Company" if k == "company_id" else "Ship" if k == "imo" else None for k in labels])
    tab.append([None] * len(labels))
    tab.append([label.split(" / ", 1)[1] if label.startswith(("Ship / ", "Company / ")) else label
                for label in labels.values()])
    values = dict(imo="9436252", name="SHIP", verifier="VERIFIER", company_id="1020304",
                  company="COMPANY", period=f"{year} (1/1 - 5/9)" if partial else year,
                  type="Bulk carrier", registry=None, co2=3, ets=5, kg_per_nm="Division by zero!")
    tab.append([values.get(k) for k in labels])
    return tab


class PipelineTest(unittest.TestCase):
    def test_grouped_headers_and_missing_values(self):
        old = read_sheet(sheet(2023), 2023, False)[0]
        self.assertIsNone(old["company"])
        self.assertIsNone(old["company_id"])
        self.assertIsNone(old["ets"])
        self.assertEqual(old["verifier"], "VERIFIER")
        new = read_sheet(sheet(2025), 2025, False)[0]
        self.assertEqual((new["imo"], new["name"]), ("9436252", "SHIP"))
        self.assertEqual((new["company_id"], new["company"]), ("1020304", "COMPANY"))
        self.assertEqual(new["verifier"], "VERIFIER")
        self.assertIsNone(new["kg_per_nm"])
        self.assertEqual(new["issues"], ["ets_above_co2"])
        self.assertEqual(new["ets"], 5)
        self.assertTrue(all(math.isnan(n) for n in position(new["imo"], new["registry_iso"], 1)))
        self.assertEqual(number(0), 0)
        with self.assertRaises(ValueError):
            number("nan")

    def test_ambiguous_or_missing_columns_and_wrong_year_fail(self):
        tab = sheet(2025)
        tab.cell(3, tab.max_column + 1, "Verifier Name")
        with self.assertRaisesRegex(ValueError, "found 2"):
            read_sheet(tab, 2025, False)
        tab = sheet(2025)
        tab.cell(1, 2, "Unrecognized group")
        with self.assertRaisesRegex(ValueError, "Company"):
            read_sheet(tab, 2025, False)
        with self.assertRaisesRegex(ValueError, "period"):
            read_sheet(sheet(2024), 2025, False)

    def test_partials_never_enter_totals_and_full_ids_must_be_unique(self):
        tab = sheet(2025)
        full = read_sheet(tab, 2025, False)
        tab.append([cell.value for cell in tab[4]])
        with self.assertRaisesRegex(ValueError, "Duplicate"):
            read_sheet(tab, 2025, False)
        tab = sheet(2025, True)
        tab.append([cell.value for cell in tab[4]])
        partials = read_sheet(tab, 2025, True)
        full.append({"imo": "9272931", "co2": 0.0})
        source = dict(file="fixture", full=2, positive=1, partial_reports=2, full_sums_t={"co2": 3})
        self.assertEqual(reconcile(source, full, partials), full[:1])
        source["full_sums_t"]["co2"] = 9
        with self.assertRaisesRegex(ValueError, "sum mismatch"):
            reconcile(source, full, partials)

    def test_unreviewed_workbooks_are_rejected(self):
        with tempfile.TemporaryDirectory() as tmp:
            raw = Path(tmp)
            name = "2025-v116-19122026-EU MRV Publication of information.xlsx"
            source = {"2025": {"file": name, "sha256": sha(b"original")}}
            (raw / name).write_bytes(b"original")
            verify_inputs(source, raw)
            (raw / name).write_bytes(b"different")
            with self.assertRaisesRegex(ValueError, "checksum"):
                verify_inputs(source, raw)
            (raw / "duplicate.xlsx").touch()
            with self.assertRaisesRegex(ValueError, "filenames"):
                verify_inputs(source, raw)


if __name__ == "__main__":
    unittest.main()
