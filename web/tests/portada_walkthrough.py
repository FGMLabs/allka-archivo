"""
Looks at the top of the home page (Bambu waving from allka's workshop) the way a phone, a phone that asked for less
motion, and a computer would see it: the video holds its place from the first paint, starts on its own without
sound, repeats, pauses and plays from its button, and stays still for whoever asked their device for less motion.

Needs: the site built and running on port 3100 (npm run build && npx next start -p 3100), Python with Playwright and
Google Chrome. It needs no chain and no wallet: what it checks is above the drop.
Run: python3 web/tests/portada_walkthrough.py   (screenshots go to SHOTS, by default /tmp/allka-shots)
"""
import os
import sys
from playwright.sync_api import sync_playwright

SITE = os.environ.get("SITE", "http://127.0.0.1:3100")
SHOTS = os.environ.get("SHOTS", "/tmp/allka-shots")
CHROME = os.environ.get("CHROME", "/usr/bin/google-chrome")
HEAVIEST = 3_500_000  # bytes: a phone on mobile data should not wait for more than this
os.makedirs(SHOTS, exist_ok=True)

failures = []


def check(what, ok, detail=""):
    print(("ok   " if ok else "FAIL ") + what + (f"  [{detail}]" if detail and not ok else ""))
    if not ok:
        failures.append(what)


VIDEO = "document.querySelector('.bambu video')"
LABEL = "document.querySelector('.bambu-toggle').getAttribute('aria-label')"


def label_becomes(page, text):
    """The button's words follow the video a moment later (the browser tells the page after it pauses or plays)."""
    try:
        page.wait_for_function(f"() => {LABEL} === {text!r}", timeout=3000)
        return True
    except Exception:
        return False


def state(page):
    return page.evaluate(f"""() => {{
        const v = {VIDEO};
        const frame = document.querySelector('.bambu-frame').getBoundingClientRect();
        const drop = document.querySelector('.hero');
        return {{ paused: v.paused, time: v.currentTime, muted: v.muted, loop: v.loop, src: v.currentSrc, ready: v.readyState,
                  poster: v.poster, frameW: frame.width, frameH: frame.height, frameLeft: frame.left,
                  dropTop: drop ? drop.getBoundingClientRect().top + window.scrollY : null,
                  pageW: document.documentElement.scrollWidth, viewW: window.innerWidth,
                  label: document.querySelector('.bambu-toggle').getAttribute('aria-label') }};
    }}""")


with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=CHROME, headless=True)

    # ---------- a phone ----------
    context = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=3, is_mobile=True,
                                  has_touch=True, locale="es-AR")
    page = context.new_page()
    asked = []
    page.on("request", lambda r: asked.append(r.url))
    errors = []
    page.on("console", lambda m: m.type == "error" and "/api/rpc" not in m.text and "Failed to load resource" not in m.text
            and errors.append(m.text))
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto(SITE + "/", wait_until="domcontentloaded")
    first = state(page)
    check("the frame is as wide as the phone and keeps the video's 4:5 shape before the file arrives",
          abs(first["frameW"] - 390) < 1 and abs(first["frameW"] / first["frameH"] - 0.8) < 0.01,
          f"{first['frameW']}x{first['frameH']}")
    check("the picture that holds the place is Bambu's", first["poster"].endswith("/bambu/taller-saludo.jpg"), first["poster"])
    page.wait_for_function(f"() => !{VIDEO}.paused && {VIDEO}.currentTime > 0.4", timeout=15000)
    playing = state(page)
    check("on a phone the video starts on its own", not playing["paused"] and playing["time"] > 0.4)
    check("it plays without sound and repeats", playing["muted"] and playing["loop"])
    check("the video comes from this same site", playing["src"].startswith(SITE + "/bambu/taller-saludo."), playing["src"])
    check("nothing below moved when the video arrived", playing["dropTop"] == first["dropTop"],
          f"{first['dropTop']} -> {playing['dropTop']}")
    check("the page is not wider than the phone", playing["pageW"] <= playing["viewW"], f"{playing['pageW']} > {playing['viewW']}")
    check("the button says what it does while playing", label_becomes(page, "Pausar el video"), playing["label"])
    page.screenshot(path=os.path.join(SHOTS, "portada-celular.png"))
    page.screenshot(path=os.path.join(SHOTS, "portada-celular-entera.png"), full_page=True)

    page.locator(".bambu-toggle").tap()
    page.wait_for_function(f"() => {VIDEO}.paused", timeout=5000)
    check("a tap on the button pauses it, and the button now offers to play", label_becomes(page, "Reproducir el video"))
    held = state(page)["time"]
    page.wait_for_timeout(700)
    check("and it stays paused", abs(state(page)["time"] - held) < 0.01)
    page.locator(".bambu-toggle").tap()
    page.wait_for_function(f"() => !{VIDEO}.paused", timeout=5000)
    check("another tap plays it again, and the button offers to pause", label_becomes(page, "Pausar el video"))

    # it repeats: jump near the end and wait for the clock to start over
    page.evaluate(f"() => {{ const v = {VIDEO}; v.currentTime = v.duration - 0.4; }}")
    page.wait_for_function(f"() => {VIDEO}.currentTime < 1 && !{VIDEO}.paused", timeout=8000)
    check("at the end it starts over by itself", True)

    for name in ("taller-saludo.webm", "taller-saludo.mp4", "taller-saludo.jpg"):
        answer = context.request.get(f"{SITE}/bambu/{name}")
        body = answer.body()
        size = len(body)
        kind = answer.headers.get("content-type", "")
        check(f"{name} is served and is light enough ({size // 1000} KB)", answer.ok and size < HEAVIEST and
              (kind.startswith("video/") or kind.startswith("image/")), f"{answer.status} {kind} {size}")
        # Blender writes the .blend's full path (with the computer's user name) into every frame it saves.
        notes = [w for w in (b"Blender:", b".blend", b"Users\\", b"/home/") if w in body]
        check(f"{name} carries no notes from the computer it was made on", not notes, str(notes))
    outside = [u for u in asked if "bambu" in u and not u.startswith(SITE)]
    check("Bambu's files are asked from no other site", not outside, str(outside))

    # English
    page.locator(".lang").first.tap()
    page.wait_for_function("() => document.querySelector('.bambu-text').innerText.includes('Born on a canvas')", timeout=5000)
    check("in English the line and the button change too", state(page)["label"] in ("Pause the video", "Play the video"))
    check("no errors in the page", not errors, str(errors[:3]))
    context.close()

    # ---------- a phone that asked for less motion ----------
    context = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=3, is_mobile=True,
                                  has_touch=True, locale="es-AR", reduced_motion="reduce")
    page = context.new_page()
    page.goto(SITE + "/", wait_until="load")
    page.wait_for_timeout(2500)
    still = state(page)
    check("with less motion asked for, the video waits", still["paused"] and still["time"] == 0, str(still["time"]))
    check("and the button offers to play it", still["label"] == "Reproducir el video", still["label"])
    page.screenshot(path=os.path.join(SHOTS, "portada-celular-quieto.png"))
    page.locator(".bambu-toggle").tap()
    page.wait_for_function(f"() => !{VIDEO}.paused && {VIDEO}.currentTime > 0.2", timeout=10000)
    check("a tap plays it anyway", True)
    context.close()

    # ---------- a computer ----------
    context = browser.new_context(viewport={"width": 1280, "height": 800}, locale="es-AR")
    page = context.new_page()
    page.goto(SITE + "/", wait_until="domcontentloaded")
    page.wait_for_function(f"() => !{VIDEO}.paused && {VIDEO}.currentTime > 0.4", timeout=15000)
    wide = state(page)
    text = page.evaluate("() => { const r = document.querySelector('.bambu-text').getBoundingClientRect(); return [r.left, r.right, r.width]; }")
    check("on a computer the video takes half of the page, with the words beside it",
          abs(wide["frameW"] - 540) < 2 and abs(wide["frameW"] / wide["frameH"] - 0.8) < 0.01 and text[1] <= wide["frameLeft"] + 1,
          f"frame {wide['frameW']}x{wide['frameH']} at {wide['frameLeft']}, text {text}")
    check("the page is not wider than the window", wide["pageW"] <= wide["viewW"])
    page.screenshot(path=os.path.join(SHOTS, "portada-compu.png"))
    context.close()
    browser.close()

print()
if failures:
    print(f"{len(failures)} FAILED:", *failures, sep="\n  ")
    sys.exit(1)
print("all good; screenshots in", SHOTS)
