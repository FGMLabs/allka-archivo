"""
Walks through Bambu's store, at the top of the home page, the way a phone and a computer see it: the workshop starts
with Bambu in the middle, the dots can be tapped, the rack opens allka's garments and each one in detail with its link to
the store, the dress form leads to the Archivo's pieces, Bambu says hello, and the sheet closes with its button, the
Escape key and a tap outside it. Also: the old address /tienda leads home, and the workshop's picture carries no notes
from the computer it was made on.

Needs: the site built and running on port 3200 (npm run build && npx next start -p 3200), Python with Playwright and
Google Chrome. No wallet and no chain. The store's image server is answered here with square stand-in pictures, so the
check does not depend on reaching it and still sees how real photos are laid out.
Run: python3 web/tests/tienda_walkthrough.py   (screenshots go to SHOTS, by default /tmp/allka-shots)
"""
import os
import re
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
    return page.evaluate("() => !!document.querySelector('.tienda-sheet')?.open")


def square(size):
    return (f"<svg xmlns='http://www.w3.org/2000/svg' width='{size}' height='{size}'>"
            f"<rect width='{size}' height='{size}' fill='#777'/></svg>")


def phone(browser, width=390, height=844):
    context = browser.new_context(viewport={"width": width, "height": height}, device_scale_factor=2, is_mobile=True,
                                  has_touch=True, locale="es-AR")
    # The store's photos: square, 480 or 1024 pixels, as its image server keeps them.
    context.route("https://acdn-us.mitiendanube.com/**", lambda route: route.fulfill(
        status=200, content_type="image/svg+xml", body=square(480 if "-480-0." in route.request.url else 1024)))
    return context


def watch(page):
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("console", lambda m: m.type == "error" and "Failed to load resource" not in m.text and errors.append(m.text))
    return errors


def gallery_ok(page):
    """Every photo of a garment is square, whole, no wider than the sheet and no taller than half the screen."""
    return page.evaluate("""() => {
        const box = document.querySelector('.tienda-gallery').getBoundingClientRect();
        return [...document.querySelectorAll('.tienda-gallery img')].map(img => {
            const r = img.getBoundingClientRect();
            return { w: Math.round(r.width), h: Math.round(r.height), boxW: Math.round(box.width), view: innerHeight,
                     loaded: img.naturalWidth > 0 };
        });
    }""")


with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=CHROME, headless=True)

    # ---------- a phone ----------
    context = phone(browser)
    page = context.new_page()
    errors = watch(page)
    page.goto(SITE + "/", wait_until="load")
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
    first_name = cards.first.locator(".small").inner_text()
    page.evaluate("() => document.querySelector('.tienda-sheet-body').scrollTop = 9999")
    cards.nth(3).tap()
    page.wait_for_timeout(300)
    check("a garment further down opens at the top of the sheet",
          page.evaluate("() => document.querySelector('.tienda-sheet-body').scrollTop") == 0)
    check("and the focus goes to the arrow back", page.evaluate("() => document.activeElement?.getAttribute('aria-label')") == "Volver al perchero")
    page.locator(".tienda-sheet-head .tienda-icon").first.tap()
    page.wait_for_timeout(200)
    check("the arrow goes back to the rack, with the focus on that garment",
          page.locator(".tienda-card").count() == 5 and page.evaluate(
              "() => document.activeElement === document.querySelectorAll('.tienda-card')[3]"))
    cards.first.tap()
    page.wait_for_timeout(500)
    buy = page.locator(".tienda-sheet a.btn")
    href = buy.get_attribute("href") or ""
    check("a garment opens in detail, with its link to the store",
          page.locator("#tienda-sheet-title").inner_text() == first_name
          and href.startswith("https://allka.com.ar/productos/") and "utm_medium=tienda" in href, href)
    check("the store opens in another tab, without access to this page",
          buy.get_attribute("target") == "_blank" and "noopener" in (buy.get_attribute("rel") or ""))
    check("the price in pesos is there too", bool(re.search(r"\$ [\d.]+ en allka\.com\.ar", page.locator(".tienda-pesos").inner_text())),
          page.locator(".tienda-pesos").inner_text())
    shots = gallery_ok(page)
    check("its photos are whole and square, and fit the sheet",
          shots and all(g["loaded"] and abs(g["w"] - g["h"]) <= 1 and g["w"] <= g["boxW"] and g["h"] <= g["view"] * 0.55 for g in shots),
          str(shots[:3]))
    page.screenshot(path=os.path.join(SHOTS, "tienda-prenda.png"))
    page.locator(".tienda-sheet-head .tienda-icon").first.tap()
    page.keyboard.press("Escape")
    page.wait_for_timeout(200)
    check("Escape closes the sheet", not is_open(page))

    page.locator(".tienda-spot").nth(0).tap()
    page.wait_for_timeout(300)
    link = page.locator(".tienda-sheet a.btn")
    check("the dress form leads to the Archivo's pieces", is_open(page) and link.get_attribute("href") == "/#piezas")
    top = page.evaluate("() => document.querySelector('.tienda-sheet').getBoundingClientRect().top")
    page.mouse.click(195, max(5, top - 30))  # the dark area above the sheet
    page.wait_for_timeout(200)
    check("a tap outside the sheet closes it", not is_open(page))
    page.locator(".tienda-spot").nth(0).tap()
    page.locator(".tienda-sheet-head .tienda-icon").last.tap()
    page.wait_for_timeout(200)
    check("the ✕ closes it", not is_open(page))

    page.locator(".lang").first.tap()
    check("in English", page.locator("#tienda-title").inner_text().upper() == "BAMBU'S STORE")
    page.locator(".tienda-spot").nth(2).tap()
    page.locator(".tienda-card").first.tap()
    check("in English the pesos say ARS", page.locator(".tienda-pesos").inner_text().startswith("ARS "))
    page.keyboard.press("Escape")
    check("no errors in the page", not errors, str(errors[:3]))
    context.close()

    # ---------- leaving the home page with the sheet open, and coming back ----------
    context = phone(browser)
    page = context.new_page()
    errors = watch(page)
    page.goto(SITE + "/reventa", wait_until="load")
    page.locator("a.logo").tap()
    page.wait_for_url(SITE + "/")
    page.locator(".tienda-spot").nth(2).tap()
    page.wait_for_timeout(300)
    page.go_back()
    page.wait_for_url("**/reventa")
    page.wait_for_timeout(500)
    check("going back with the sheet open leaves no sheet open behind",
          page.evaluate("() => !document.querySelector('dialog[open]')"))
    page.go_forward()
    page.wait_for_url(SITE + "/")
    page.wait_for_timeout(300)
    check("and the store comes back with its sheet closed", not is_open(page))
    check("no errors in the page", not errors, str(errors[:3]))

    answer = context.request.get(SITE + "/tienda", max_redirects=0)
    check("the old address /tienda leads to the home page",
          answer.status in (307, 308) and answer.headers.get("location") in ("/", SITE + "/"), f"{answer.status} {answer.headers.get('location')}")
    body = context.request.get(SITE + "/tienda/taller.webp").body()
    chunks, i = [], 12
    while i + 8 <= len(body):
        size = int.from_bytes(body[i + 4:i + 8], "little")
        chunks.append(body[i:i + 4].decode("latin-1"))
        i += 8 + size + (size & 1)
    check("the workshop's picture is only a picture (no EXIF, XMP or colour notes)",
          body[:4] == b"RIFF" and chunks and all(c in ("VP8 ", "VP8L", "VP8X") for c in chunks), str(chunks))
    context.close()

    # ---------- a small phone and a phone turned sideways ----------
    for width, height in ((320, 568), (844, 390)):
        context = phone(browser, width, height)
        page = context.new_page()
        page.goto(SITE + "/", wait_until="load")
        page.wait_for_timeout(400)
        hint = page.evaluate("() => { const r = document.querySelector('.tienda-hint').getBoundingClientRect(); return [r.left, r.right]; }")
        check(f"at {width}x{height} the hint fits on the screen", hint[0] >= 0 and hint[1] <= width, str(hint))
        check(f"at {width}x{height} the page is not wider than the screen", page.evaluate("() => document.documentElement.scrollWidth") <= width)
        page.locator(".tienda-spot").nth(2).tap()
        page.locator(".tienda-card").first.tap()
        page.wait_for_timeout(400)
        shots = gallery_ok(page)
        check(f"at {width}x{height} a garment's photos are whole and square, and fit",
              shots and all(g["loaded"] and abs(g["w"] - g["h"]) <= 1 and g["w"] <= g["boxW"] and g["h"] <= g["view"] * 0.55 for g in shots),
              str(shots[:2]))
        page.screenshot(path=os.path.join(SHOTS, f"tienda-prenda-{width}x{height}.png"))
        context.close()

    # ---------- a computer ----------
    context = browser.new_context(viewport={"width": 1280, "height": 800}, locale="es-AR")
    page = context.new_page()
    page.goto(SITE + "/", wait_until="load")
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
