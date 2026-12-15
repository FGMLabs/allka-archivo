"""
Walks through the test of the virtual store (/tienda) the way a phone and a computer see it: the workshop starts with
Bambu in the middle, the dots can be tapped, the rack opens allka's garments and each one in detail with its link to the
store, the dress form leads to the Archivo's pieces, Bambu says hello, and the sheet closes with its button, the Escape
key and a tap outside it.

Needs: the site built and running on port 3200 (npm run build && npx next start -p 3200), Python with Playwright and
Google Chrome. No wallet and no chain. The store's photos come from its image server; if this machine cannot reach it,
they are left blank and nothing here depends on them.
Run: python3 web/tests/tienda_walkthrough.py   (screenshots go to SHOTS, by default /tmp/allka-shots)
"""
import os
import sys
from playwright.sync_api import sync_playwright

SITE = os.environ.get("SITE", "http://127.0.0.1:3200")
SHOTS = os.environ.get("SHOTS", "/tmp/allka-shots")
CHROME = os.environ.get("CHROME", "/usr/bin/google-chrome")
os.makedirs(SHOTS, exist_ok=True)
failures = []


def check(what, ok, detail=""):
    print(("ok   " if ok else "FAIL ") + what + (f"  [{detail}]" if detail and not ok else ""))
    if not ok:
        failures.append(what)


def is_open(page):
    return page.evaluate("() => document.querySelector('.tienda-sheet').open")


with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=CHROME, headless=True)

    # ---------- a phone ----------
    context = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True,
                                  has_touch=True, locale="es-AR")
    page = context.new_page()
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto(SITE + "/tienda", wait_until="load")
    page.wait_for_timeout(500)
    start = page.evaluate("""() => {
        const box = document.querySelector('.tienda-scroll');
        const bambu = [...document.querySelectorAll('.tienda-spot')][1].getBoundingClientRect();
        return { wider: box.scrollWidth > box.clientWidth, bambu: bambu.x + bambu.width / 2, view: box.clientWidth,
                 pageW: document.documentElement.scrollWidth, robots: document.querySelector('meta[name=robots]')?.content };
    }""")
    check("on a phone the workshop is wider than the screen and starts with Bambu in the middle",
          start["wider"] and abs(start["bambu"] - start["view"] / 2) < 30, str(start))
    check("the page itself is not wider than the phone", start["pageW"] <= 390, str(start["pageW"]))
    check("the test is kept out of search engines", "noindex" in (start["robots"] or ""), str(start["robots"]))
    check("a hint says to swipe and tap", page.locator(".tienda-hint").inner_text().startswith("Deslizá"))
    sizes = page.evaluate("() => [...document.querySelectorAll('.tienda-spot')].map(b => [b.offsetWidth, b.offsetHeight])")
    check("every dot is big enough for a finger (44 px)", all(w >= 44 and h >= 44 for w, h in sizes), str(sizes))
    page.screenshot(path=os.path.join(SHOTS, "tienda-celular.png"))

    page.locator(".tienda-spot").nth(1).tap()
    check("a tap on Bambu shows his hello", page.locator(".tienda-bubble").count() == 1)
    check("and the hint goes away", page.locator(".tienda-hint").count() == 0)
    page.locator(".tienda-spot").nth(1).tap()
    check("another tap hides it", page.locator(".tienda-bubble").count() == 0)

    page.locator(".tienda-spot").nth(2).tap()
    page.wait_for_timeout(300)
    cards = page.locator(".tienda-card")
    check("the rack opens allka's garments", is_open(page) and cards.count() == 5, str(cards.count()))
    check("each garment shows its price in dollars", all("US$" in cards.nth(i).inner_text() for i in range(cards.count())))
    page.screenshot(path=os.path.join(SHOTS, "tienda-perchero.png"))
    cards.first.tap()
    buy = page.locator(".tienda-sheet a.btn")
    href = buy.get_attribute("href") or ""
    check("a garment opens in detail, with its link to the store",
          page.locator("#tienda-sheet-title").inner_text() == 'REMERA "BRB"'
          and href.startswith("https://allka.com.ar/productos/") and "utm_medium=tienda" in href, href)
    check("the store opens in another tab, without access to this page",
          buy.get_attribute("target") == "_blank" and "noopener" in (buy.get_attribute("rel") or ""))
    check("the price in pesos is there too", "$ 38.200" in page.locator(".tienda-sheet-body").inner_text())
    page.screenshot(path=os.path.join(SHOTS, "tienda-prenda.png"))
    page.locator(".tienda-sheet-head .tienda-icon").first.tap()
    check("the arrow goes back to the rack", page.locator(".tienda-card").count() == 5)
    page.keyboard.press("Escape")
    page.wait_for_timeout(200)
    check("Escape closes the sheet", not is_open(page))

    page.locator(".tienda-spot").nth(0).tap()
    page.wait_for_timeout(300)
    link = page.locator(".tienda-sheet a.btn")
    check("the dress form leads to the Archivo's pieces", is_open(page) and link.get_attribute("href") == "/#piezas")
    page.mouse.click(195, 140)  # the dark area above the sheet
    page.wait_for_timeout(200)
    check("a tap outside the sheet closes it", not is_open(page))
    page.locator(".tienda-spot").nth(0).tap()
    page.locator(".tienda-sheet-head .tienda-icon").last.tap()
    page.wait_for_timeout(200)
    check("the ✕ closes it", not is_open(page))

    page.locator(".lang").first.tap()
    check("in English", page.locator("#tienda-title").inner_text().upper() == "BAMBU'S STORE")
    check("no errors in the page", not errors, str(errors[:3]))
    context.close()

    # ---------- a computer ----------
    context = browser.new_context(viewport={"width": 1280, "height": 800}, locale="es-AR")
    page = context.new_page()
    page.goto(SITE + "/tienda", wait_until="load")
    page.wait_for_timeout(500)
    wide = page.evaluate("() => { const b = document.querySelector('.tienda-scroll'); return [b.scrollWidth, b.clientWidth]; }")
    check("on a computer the whole workshop fits", wide[0] <= wide[1], str(wide))
    check("and the hint only says to tap", page.locator(".tienda-hint").inner_text().startswith("Tocá"))
    page.screenshot(path=os.path.join(SHOTS, "tienda-compu.png"))
    context.close()
    browser.close()

print()
if failures:
    print(f"{len(failures)} FAILED:", *failures, sep="\n  ")
    sys.exit(1)
print("all good; screenshots in", SHOTS)
