"""Run the actual file import and CSV export for every generated PNG."""
from pathlib import Path
import json
import argparse
import csv
from playwright.sync_api import sync_playwright

parser = argparse.ArgumentParser()
parser.add_argument("directory", type=Path)
parser.add_argument("--channel")
parser.add_argument("--app", type=Path, default=Path("dist/TraceFork.html"))
args = parser.parse_args()
sweep = {0:0, 2:0, 5:0, 10:0, 20:0}
total = missing = swaps = risky = ambiguous = 0
errors = []
with sync_playwright() as pw:
    browser = pw.chromium.launch(channel=args.channel)
    page = browser.new_page(offline=True)
    page.goto(args.app.resolve().as_uri())
    for test in json.loads((args.directory / "truth.json").read_text(encoding="utf8")):
        page.locator("#file").set_input_files(args.directory / test["name"])
        page.locator("#use").click()
        for budget in sweep:
            sweep[budget] += page.evaluate("b=>Fork.audit(runs,edges,{},b*10).width",budget)
        with page.expect_download() as res:
            page.locator("#csv").click()
        with res.value.path().open(encoding="utf8", newline="") as f:
            rows = list(csv.DictReader(f))
        a,b = test["curves"]
        assert len(rows) == len(a)
        for i,row in enumerate(rows):
            total += 1
            if row["status"] == "gap":
                missing += 1
                continue
            assert float(row["x"]) == i
            # Imported PNG calibration increases from bottom to top.
            y = 319 - float(row["a_candidate"])
            other = 319 - float(row["b_candidate"])
            errors.extend([abs(y-a[i]), abs(other-b[i])])
            wrong = (a[i] < b[i]) != (y < other)
            swaps += int(wrong)
            ambiguous += int(row["status"] == "ambiguous")
            risky += int(wrong and row["status"] != "ambiguous")
    browser.close()
print("ambiguous columns by budget", sweep)
print(dict(total=total, gaps=missing, readable=total-missing, swaps=swaps, ambiguous=ambiguous,
           unflagged_swaps=risky, mae_px=round(sum(errors)/len(errors),4), max_px=round(max(errors),4)))
assert total-missing > 0.85*total
assert risky == 0
