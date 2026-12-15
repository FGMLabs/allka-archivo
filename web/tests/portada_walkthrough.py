"""
Looks at the top of the home page (Bambu waving from allka's workshop) the way a phone, a phone that asked for less
motion, a phone turned sideways and a computer would see it: the video holds its place from the first paint, starts
on its own without sound, repeats, pauses and plays from its button, and stays still for whoever asked their device for
less motion. It also covers a browser that refuses to start it, a browser that cannot play the WebM, files that cannot
be fetched, and a visitor who pauses it, goes to another page and comes back.

Needs: the site built and running on port 3100 (npm run build && npx next start -p 3100), Python with Playwright and
Google Chrome. It needs no chain and no wallet: what it checks is above the drop.
Run: python3 web/tests/portada_walkthrough.py   (screenshots go to SHOTS, by default /tmp/allka-shots)
"""
import os
import re
import sys
from playwright.sync_api import sync_playwright

SITE = os.environ.get("SITE", "http://127.0.0.1:3100")
SHOTS = os.environ.get("SHOTS", "/tmp/allka-shots")
CHROME = os.environ.get("CHROME", "/usr/bin/google-chrome")
BUDGET = 1_000_000  # bytes: all that Bambu adds to a first visit from a phone
FILES = ("taller-saludo.webm", "taller-saludo.mp4", "taller-saludo.webp")
os.makedirs(SHOTS, exist_ok=True)

failures = []


def check(what, ok, detail=""):
    print(("ok   " if ok else "FAIL ") + what + (f"  [{detail}]" if detail and not ok else ""))
    if not ok:
        failures.append(what)


VIDEO = "document.querySelector('.bambu video')"
BUTTON = "document.querySelector('.bambu-toggle')"


def becomes(page, condition, timeout=8000):
    """Waits for something the page does a moment later; a timeout is a failed check, not a crash."""
    try:
        page.wait_for_function(f"() => {condition}", timeout=timeout)
        return True
    except Exception:
        return False


def label_is(page, text):
    return becomes(page, f"{BUTTON} && {BUTTON}.getAttribute('aria-label') === {text!r}", 3000)


def state(page):
    return page.evaluate(f"""() => {{
        const v = {VIDEO};
        const b = {BUTTON};
        const frame = document.querySelector('.bambu-frame').getBoundingClientRect();
        const drop = document.querySelector('.hero');
        return {{ paused: v.paused, time: v.currentTime, muted: v.muted, loop: v.loop, src: v.currentSrc,
                  poster: v.poster, frameW: frame.width, frameH: frame.height, frameLeft: frame.left, frameTop: frame.top,
                  dropTop: drop ? drop.getBoundingClientRect().top + window.scrollY : null,
                  pageW: document.documentElement.scrollWidth, viewW: window.innerWidth, viewH: window.innerHeight,
                  label: b ? b.getAttribute('aria-label') : null }};
    }}""")


def phone(browser, **extra):
    return browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=3, is_mobile=True,
                               has_touch=True, locale="es-AR", **extra)


def watch(page):
    """Collects the page's errors and what Bambu's files cost."""
    seen = {"errors": [], "bambu": [], "bytes": 0}
    page.on("console", lambda m: m.type == "error" and "/api/rpc" not in m.text and "Failed to load resource" not in m.text
            and seen["errors"].append(m.text))
    page.on("pageerror", lambda e: seen["errors"].append(str(e)))

    def finished(request):
        if "/bambu/" in request.url:
            seen["bambu"].append(request.url)
            try:
                seen["bytes"] += request.sizes()["responseBodySize"]
            except Exception:
                pass
    page.on("requestfinished", finished)
    page.on("requestfailed", lambda r: "/bambu/" in r.url and seen["bambu"].append(r.url))
    return seen


def what_a_file_carries(name, body):
    """Notes a file could carry from the computer it was made on (Blender writes the .blend's full path into every frame).
    Only the parts that are not the picture itself are searched: short words turn up by chance in compressed pictures."""
    if name.endswith(".mp4"):
        kept, i = b"", 0
        while i + 8 <= len(body):
            size, tag = int.from_bytes(body[i:i + 4], "big"), body[i + 4:i + 8]
            if size < 8:
                break
            if tag != b"mdat":
                kept += body[i:i + size]
            i += size
        body = kept
    elif name.endswith(".webm"):
        cluster = body.find(b"\x1f\x43\xb6\x75")
        body = body[:cluster] if cluster > 0 else body
    chunks = []
    if name.endswith(".webp"):
        kept, i = b"", 12
        while i + 8 <= len(body):
            tag, size = body[i:i + 4].decode("latin-1"), int.from_bytes(body[i + 4:i + 8], "little")
            chunks.append(tag)
            if tag not in ("VP8 ", "VP8L"):
                kept += body[i:i + 8 + size]
            i += 8 + size + (size & 1)
        body = kept
    notes = [w.decode() for w in (b"blender", b".blend", b"users\\", b"users/", b"/home/", b"exif", b"xmp")
             if w in body.lower()]
    return notes + [c for c in chunks if c not in ("VP8 ", "VP8L", "VP8X")]


with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=CHROME, headless=True)

    # ---------- a phone ----------
    context = phone(browser)
    page = context.new_page()
    seen = watch(page)
    page.goto(SITE + "/", wait_until="domcontentloaded")
    first = state(page)
    check("the frame is as wide as the phone and keeps the video's 4:5 shape before the file arrives",
          abs(first["frameW"] - 390) < 1 and abs(first["frameW"] / first["frameH"] - 0.8) < 0.01,
          f"{first['frameW']}x{first['frameH']}")
    check("the picture that holds the place is Bambu's", first["poster"].endswith("/bambu/taller-saludo.webp"), first["poster"])
    started = becomes(page, f"!{VIDEO}.paused && {VIDEO}.currentTime > 0.4", 15000)
    playing = state(page)
    check("on a phone the video starts on its own", started, str(playing["time"]))
    check("it plays without sound and repeats", playing["muted"] and playing["loop"])
    check("a phone gets the WebM, from this same site", playing["src"] == SITE + "/bambu/taller-saludo.webm", playing["src"])
    check("nothing below moved when the video arrived", playing["dropTop"] == first["dropTop"],
          f"{first['dropTop']} -> {playing['dropTop']}")
    check("the page is not wider than the phone", playing["pageW"] <= playing["viewW"], f"{playing['pageW']} > {playing['viewW']}")
    check("the button says what it does while playing", label_is(page, "Pausar el video"), playing["label"])
    page.screenshot(path=os.path.join(SHOTS, "portada-celular.png"))
    page.screenshot(path=os.path.join(SHOTS, "portada-celular-entera.png"), full_page=True)

    page.locator(".bambu-toggle").tap()
    check("a tap on the button pauses it, and the button now offers to play",
          becomes(page, f"{VIDEO}.paused", 5000) and label_is(page, "Reproducir el video"))
    held = state(page)["time"]
    page.wait_for_timeout(700)
    check("and it stays paused", abs(state(page)["time"] - held) < 0.01)
    page.locator(".bambu-toggle").tap()
    check("another tap plays it again, and the button offers to pause",
          becomes(page, f"!{VIDEO}.paused", 5000) and label_is(page, "Pausar el video"))

    page.evaluate(f"() => {{ const v = {VIDEO}; v.currentTime = v.duration - 0.4; }}")
    check("at the end it starts over by itself", becomes(page, f"{VIDEO}.currentTime < 1 && !{VIDEO}.paused"))

    check(f"all that Bambu adds to the first visit is light ({seen['bytes'] // 1000} KB)",
          0 < seen["bytes"] < BUDGET, str(seen["bytes"]))
    check("on a phone the MP4 is not downloaded too", not any(u.endswith(".mp4") for u in seen["bambu"]), str(seen["bambu"]))
    check("Bambu's files are asked from no other site", all(u.startswith(SITE) for u in seen["bambu"]), str(seen["bambu"]))
    for name in FILES:
        answer = context.request.get(f"{SITE}/bambu/{name}")
        body = answer.body()
        kind = answer.headers.get("content-type", "")
        check(f"{name} is served as what it is", answer.ok and kind.split(";")[0] in ("video/webm", "video/mp4", "image/webp"),
              f"{answer.status} {kind}")
        notes = what_a_file_carries(name, body)
        check(f"{name} carries no notes from the computer it was made on", not notes, str(notes))

    # English
    page.locator(".lang").first.tap()
    check("in English the line changes", becomes(page, "document.querySelector('.bambu-text').innerText.includes('Born on a canvas')", 5000))
    check("and so does the button", label_is(page, "Pause the video"), state(page)["label"])
    check("no errors in the page", not seen["errors"], str(seen["errors"][:3]))
    context.close()

    # ---------- pause, go to another page, come back ----------
    context = phone(browser)
    page = context.new_page()
    seen = watch(page)
    page.goto(SITE + "/", wait_until="domcontentloaded")
    becomes(page, f"!{VIDEO}.paused && {VIDEO}.currentTime > 0.4", 15000)
    page.locator(".bambu-toggle").tap()
    becomes(page, f"{VIDEO}.paused", 5000)
    page.locator("a.navlink[href='/reventa']").tap()
    page.wait_for_url("**/reventa")
    page.wait_for_timeout(1200)
    check("on another page the home page's video is not playing out of sight", page.evaluate(f"() => {VIDEO}.paused"))
    page.locator("a.logo").tap()
    page.wait_for_url(SITE + "/")
    page.wait_for_timeout(1500)
    check("back on the home page, a video the visitor paused stays paused", page.evaluate(f"() => {VIDEO}.paused"))
    check("and the button still offers to play", label_is(page, "Reproducir el video"))
    page.locator(".bambu-toggle").tap()
    page.locator("a.navlink[href='/reventa']").tap()
    page.wait_for_url("**/reventa")
    page.go_back()
    page.wait_for_url(SITE + "/")
    check("a video the visitor played plays again on the way back", becomes(page, f"!{VIDEO}.paused", 5000))
    check("no errors in the page", not seen["errors"], str(seen["errors"][:3]))
    context.close()

    # ---------- a phone that asked for less motion ----------
    context = phone(browser, reduced_motion="reduce")
    page = context.new_page()
    seen = watch(page)
    page.goto(SITE + "/", wait_until="load")
    page.wait_for_timeout(2500)
    still = state(page)
    check("with less motion asked for, the video waits", still["paused"] and still["time"] == 0, str(still["time"]))
    check("and the button offers to play it", still["label"] == "Reproducir el video", still["label"])
    check("and no video is downloaded until asked for", not any(re.search(r"\.(webm|mp4)$", u) for u in seen["bambu"]),
          str(seen["bambu"]))
    page.screenshot(path=os.path.join(SHOTS, "portada-celular-quieto.png"))
    page.locator(".bambu-toggle").tap()
    check("a tap plays it anyway", becomes(page, f"!{VIDEO}.paused && {VIDEO}.currentTime > 0.2", 10000))
    context.close()

    # ---------- a browser that refuses to start a video on its own (an iPhone saving battery, for one) ----------
    context = phone(browser)
    context.add_init_script("""(() => {
        const real = HTMLMediaElement.prototype.play;
        HTMLMediaElement.prototype.play = function () {
            if (!navigator.userActivation.isActive) return Promise.reject(new DOMException('refused', 'NotAllowedError'));
            return real.call(this);
        };
    })();""")
    page = context.new_page()
    seen = watch(page)
    page.goto(SITE + "/", wait_until="load")
    page.wait_for_timeout(2000)
    refused = state(page)
    check("when the browser refuses, the picture stays and the button offers to play",
          refused["paused"] and refused["label"] == "Reproducir el video", f"{refused['paused']} {refused['label']}")
    page.locator(".bambu-toggle").tap()
    check("and a tap plays it", becomes(page, f"!{VIDEO}.paused && {VIDEO}.currentTime > 0.2", 10000))
    check("no errors in the page", not seen["errors"], str(seen["errors"][:3]))
    context.close()

    # ---------- a browser that cannot play the WebM ----------
    context = phone(browser)
    page = context.new_page()
    page.route("**/bambu/*.webm", lambda route: route.abort())
    page.goto(SITE + "/", wait_until="domcontentloaded")
    check("without the WebM, the MP4 plays", becomes(page, f"!{VIDEO}.paused && {VIDEO}.currentTime > 0.4", 15000)
          and state(page)["src"].endswith("/bambu/taller-saludo.mp4"), state(page)["src"])
    context.close()

    # ---------- neither file can be fetched ----------
    context = phone(browser)
    page = context.new_page()
    seen = watch(page)
    page.route(re.compile(r".*/bambu/.*\.(webm|mp4)$"), lambda route: route.fulfill(status=404, body="no"))
    page.goto(SITE + "/", wait_until="load")
    check("when no file can be fetched, the button that would do nothing goes away",
          becomes(page, f"!{BUTTON}", 8000))
    check("and the picture stays", state(page)["poster"].endswith("/bambu/taller-saludo.webp"))
    check("no errors in the page", not seen["errors"], str(seen["errors"][:3]))
    context.close()

    # ---------- small and sideways phones ----------
    for width, height, name in ((320, 568, "a small phone"), (844, 390, "a phone turned sideways")):
        context = browser.new_context(viewport={"width": width, "height": height}, device_scale_factor=2, is_mobile=True,
                                      has_touch=True, locale="es-AR")
        page = context.new_page()
        page.goto(SITE + "/", wait_until="domcontentloaded")
        s = state(page)
        check(f"on {name} ({width}x{height}) the frame keeps its shape and is not wider than the screen",
              abs(s["frameW"] / s["frameH"] - 0.8) < 0.01 and s["pageW"] <= s["viewW"], f"{s['frameW']}x{s['frameH']}")
        check(f"on {name} the whole frame fits on the screen", s["frameH"] <= s["viewH"] or s["frameW"] <= 240.5,
              f"{s['frameH']} > {s['viewH']}")
        page.screenshot(path=os.path.join(SHOTS, f"portada-{width}x{height}.png"))
        context.close()

    # ---------- a computer ----------
    context = browser.new_context(viewport={"width": 1280, "height": 800}, locale="es-AR")
    page = context.new_page()
    page.goto(SITE + "/", wait_until="domcontentloaded")
    check("on a computer it starts on its own too", becomes(page, f"!{VIDEO}.paused && {VIDEO}.currentTime > 0.4", 15000))
    wide = state(page)
    text = page.evaluate("() => { const r = document.querySelector('.bambu-text').getBoundingClientRect(); return [r.left, r.right, r.width]; }")
    check("on a computer the video takes half of the page, with the words beside it",
          abs(wide["frameW"] - 540) < 2 and abs(wide["frameW"] / wide["frameH"] - 0.8) < 0.01 and text[1] <= wide["frameLeft"] + 1,
          f"frame {wide['frameW']}x{wide['frameH']} at {wide['frameLeft']}, text {text}")
    check("the page is not wider than the window", wide["pageW"] <= wide["viewW"])
    store = page.locator(".bambu-store")
    check("beside Bambu, a button leads to his store", store.is_visible() and store.get_attribute("href") == "/tienda")
    store.click()
    check("and it opens the store", becomes(page, "location.pathname === '/tienda' && !!document.querySelector('.tienda-scene')", 8000))
    page.screenshot(path=os.path.join(SHOTS, "portada-compu.png"))
    context.close()

    # ---------- no JavaScript ----------
    context = phone(browser, java_script_enabled=False)
    page = context.new_page()
    asked = []
    page.on("request", lambda r: "/bambu/" in r.url and asked.append(r.url))
    page.goto(SITE + "/", wait_until="load")
    page.wait_for_timeout(1500)
    check("without JavaScript the picture shows, no video is downloaded and there is no dead button",
          page.locator(".bambu-toggle").count() == 0 and not any(re.search(r"\.(webm|mp4)$", u) for u in asked)
          and any(u.endswith(".webp") for u in asked), str(asked))
    context.close()
    browser.close()

print()
if failures:
    print(f"{len(failures)} FAILED:", *failures, sep="\n  ")
    sys.exit(1)
print("all good; screenshots in", SHOTS)
