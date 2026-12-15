from pathlib import Path
import argparse
import json
from playwright.sync_api import sync_playwright

parser = argparse.ArgumentParser()
parser.add_argument("path", type=Path, nargs="?", default=Path("dist/TraceFork.html"))
parser.add_argument("--channel")
parser.add_argument("--screens", type=Path)
args = parser.parse_args()
with sync_playwright() as pw:
    browser = pw.chromium.launch(channel=args.channel)
    page = browser.new_page(offline=True, viewport={"width": 1400, "height": 950})
    page.set_default_timeout(7000)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("request", lambda req: errors.append(req.url) if req.url.startswith("http") else None)
    page.goto(args.path.resolve().as_uri())
    loc = page.locator
    for width in (1400, 1024, 820, 320, 390):
        page.set_viewport_size({"width":width, "height":844})
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), width
        if args.screens and width in (1400,390):
            args.screens.mkdir(exist_ok=True, parents=True)
            img = "preview.png" if width == 1400 else "mobile.png"
            page.screenshot(path=args.screens / img, full_page=True)
    import csv
    import base64
    page.set_viewport_size({"width":1280,"height":900})
    assert int(loc("#readable").inner_text()) + int(loc("#gaps").inner_text()) == 1024
    assert int(loc("#uncertain").inner_text()) > 0
    loc("#focus").click()
    worst = page.evaluate("report.next.worst")
    loc("#bottom").click()
    assert loc("#bottom").get_attribute("aria-pressed") == "true"
    assert int(loc("#uncertain").inner_text()) <= worst
    loc("#clear").click()
    loc("#raw").click()
    assert loc("#raw").get_attribute("aria-pressed") == "true"
    loc("#trace").click()
    loc("#budget").fill("0")
    assert loc("#tol").inner_text() == "0.0"
    loc("#demo").click()
    loc("#x0").fill("60")
    assert loc("#csv").is_disabled()
    loc("#x0").fill("-5")
    with page.expect_download() as res:
        loc("#csv").click()
    with res.value.path().open(encoding="utf8",newline="") as stream:
        rows = list(csv.DictReader(stream))
    assert len(rows)==1024 and rows[0]["x"]=="-5" and rows[-1]["x"]=="60"
    assert rows[345]["status"]=="gap" and not rows[345]["a_candidate"]
    assert all(r["a_alternative"]==r["b_candidate"] for r in rows if r["status"]=="ambiguous")
    with page.expect_download() as res:
        loc("#report").click()
    report=json.loads(res.value.path().read_text(encoding="utf8"))
    assert report["axes"]["x0"] == -5
    png = base64.b64decode(page.evaluate('document.querySelector("#source").toDataURL().split(",")[1]'))
    loc("#file").set_input_files({"name":"input.png","mimeType":"image/png","buffer":png})
    loc("#cropArea").wait_for()
    rect=loc("#cropArea").bounding_box()
    page.mouse.move(rect["x"]+20, rect["y"]+5)
    page.mouse.down()
    page.mouse.move(rect["x"]+rect["width"]-20, rect["y"]+rect["height"]-5, steps=3)
    page.mouse.up()
    loc("#use").click()
    assert loc("#name").inner_text() == "input.png"
    assert page.evaluate("900 < w && w < 1024 && h < 380")
    assert loc("#csv").is_enabled()
    loc("#file").set_input_files({"name":"bad.png","mimeType":"image/png","buffer":b"nothing"})
    page.wait_for_function('document.querySelector("#notice").textContent.includes("PNG")')
    assert not errors, errors
    browser.close()
    print("PASS offline desktop, mobile, interactions and exports")
