#!/usr/bin/env python3
"""Headless browser check of the course player's Transcript tab on the dev instance, with the
"Sample - Transcripts" fixture course (dev/make-fixtures.sh):

- "With word timings" (.en.words.json + .en.vtt): the tab shows the word-timed transcript in
  paragraphs, the spoken sentence and word are highlighted and move with playback, clicking a word
  seeks the video, scrolling the transcript stops auto-scroll and "Resume auto-scroll" brings it back;
- "Subtitles only" (.en.vtt): cue-level transcript, no word spans;
- "No transcript": no Transcript tab.

Unlike the other dev scripts it needs Playwright and a Chromium that plays H.264/AAC (a distribution
build; Playwright's own Chromium lacks the codecs):
    uv run --with playwright dev/test-transcript-ui.py [screenshot-dir]
CHROMIUM overrides the browser (default: chromium on PATH). Screenshots go to screenshot-dir
(default: artifacts/transcript-ui)."""
import json, os, pathlib, shutil, sys, time, urllib.parse, urllib.request
import devenv  # loads dev/.env
from playwright.sync_api import sync_playwright

BASE = os.environ["JELLYFIN_URL"]
USER, PASSWORD = os.environ["JELLYFIN_TEST_USER"], os.environ["JELLYFIN_TEST_PASSWORD"]
OUT = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else devenv.DEV.parent / "artifacts" / "transcript-ui")
OUT.mkdir(parents=True, exist_ok=True)
AUTH = 'MediaBrowser Client="Jellyfin Web", Device="transcript-test", DeviceId="transcript-test", Version="1.0"'


def call(method, path, token=None, body=None, **query):
    url = f"{BASE}{path}" + (f"?{urllib.parse.urlencode(query)}" if query else "")
    headers = {"Content-Type": "application/json", "Authorization": AUTH + (f', Token="{token}"' if token else "")}
    req = urllib.request.Request(url, method=method, headers=headers, data=None if body is None else json.dumps(body).encode())
    with urllib.request.urlopen(req) as r:
        data = r.read()
        return json.loads(data) if data else None


auth = call("POST", "/Users/AuthenticateByName", body={"Username": USER, "Pw": PASSWORD})
token, user_id, server_id = auth["AccessToken"], auth["User"]["Id"], auth["ServerId"]
series = call("GET", "/Items", token, recursive="true", includeItemTypes="Series", searchTerm="Transcripts")["Items"]
series_id = next(s["Id"] for s in series if s["Name"] == "Sample - Transcripts")
outline = call("GET", f"/ELearning/Courses/{series_id}/Outline", token)
lectures = {l["Title"]: l for s in outline["Sections"] for l in s["Lectures"]}

results = []
def check(name, ok, detail=""):
    ok = bool(ok)
    results.append(ok)
    print(f"{'PASS' if ok else 'FAIL'}  {name}" + ("" if ok or detail == "" else f"  ({detail})"))

credentials = json.dumps({"Servers": [{"Id": server_id, "AccessToken": token, "UserId": user_id}]})
browser_path = os.environ.get("CHROMIUM") or shutil.which("chromium") or shutil.which("chromium-browser")

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=browser_path, args=["--autoplay-policy=no-user-gesture-required"])

    def open_lecture(title, viewport=None, tab=None):
        context = browser.new_context(viewport=viewport or {"width": 1440, "height": 900})
        context.add_init_script(f"localStorage.setItem('jellyfin_credentials', {json.dumps(credentials)});"
                                + (f"localStorage.setItem('jellylearning-player-tab', '{tab}');" if tab else ""))
        page = context.new_page()
        page.on("console", lambda m: m.type in ("error", "warning") and "Failed to load resource" not in m.text and print(f"      console {m.type}: {m.text}"))
        page.on("response", lambda r: r.status >= 400 and print(f"      HTTP {r.status} {r.url.split('?')[0].replace(BASE, '')}"))
        page.goto(f"{BASE}/ELearning/Web/player.html#{series_id}/{lectures[title]['Id']}")
        page.wait_for_function("() => { const v = document.querySelector('#stage video'); return v && v.readyState >= 2; }", timeout=30000)
        # From the start: an earlier run leaves a resume position for the test user.
        page.evaluate("() => { const v = document.querySelector('#stage video'); v.muted = true; v.currentTime = 0; return v.play(); }")
        return context, page

    def video_time(page):
        return page.evaluate("() => document.querySelector('#stage video').currentTime")

    # 1. Word timings.
    context, page = open_lecture("With word timings")
    tab = page.locator('.tab[data-tab="transcript"]')
    tab.wait_for(state="visible", timeout=15000)
    tab.click()
    page.wait_for_function("() => document.querySelector('#stage video').currentTime > 1.2")
    paragraphs = page.locator(".transcript-paragraph").count()
    words = page.locator(".transcript-word").count()
    check(f"word-timed transcript shown in paragraphs ({paragraphs} paragraphs, {words} words)", paragraphs >= 2 and words > 50)
    check("transcript text is the sidecar's", "Welcome to the transcript fixture." in page.locator(".transcript-scroll").inner_text())
    first_cue = page.locator(".transcript-cue.current").inner_text()
    first_word = page.locator(".transcript-word.current").inner_text() if page.locator(".transcript-word.current").count() else ""
    page.screenshot(path=str(OUT / "1-words-desktop.png"))
    page.wait_for_function("() => document.querySelector('#stage video').currentTime > 4.2")
    later_cue = page.locator(".transcript-cue.current").inner_text()
    later_word = page.locator(".transcript-word.current").inner_text() if page.locator(".transcript-word.current").count() else ""
    check("highlighted sentence moves with playback", first_cue != later_cue and later_cue.startswith("This lecture"), f"{first_cue!r} -> {later_cue!r}")
    check("highlighted word moves with playback", first_word and later_word and first_word != later_word, f"{first_word!r} -> {later_word!r}")

    target = page.locator(".transcript-word", has_text="moment.")
    target.click()
    page.wait_for_timeout(400)
    t = video_time(page)
    check(f"clicking a word seeks to it (moment. -> {t:.2f}s)", 13.5 <= t <= 14.6, t)
    page.wait_for_timeout(300)
    check("clicked word's sentence is highlighted", "moment." in page.locator(".transcript-cue.current").inner_text())
    page.screenshot(path=str(OUT / "2-words-after-seek.png"))

    page.locator(".transcript-scroll").hover()
    page.mouse.wheel(0, -400)
    page.wait_for_timeout(300)
    resume = page.locator(".transcript-resume")
    check("scrolling the transcript stops auto-scroll and offers to resume",
          resume.is_visible() and not page.locator(".transcript-follow input").is_checked())
    page.screenshot(path=str(OUT / "3-words-paused-follow.png"))
    resume.click()
    page.wait_for_timeout(300)
    check("resume button turns auto-scroll back on", not resume.is_visible() and page.locator(".transcript-follow input").is_checked())
    check("page itself did not scroll", page.evaluate("() => window.scrollY") < 400, page.evaluate("() => window.scrollY"))
    context.close()

    # 2. Phone width (the Jellyfin app wraps the web client), transcript tab remembered.
    context, page = open_lecture("With word timings", {"width": 390, "height": 844}, tab="transcript")
    page.locator(".transcript-word").first.wait_for(timeout=15000)
    page.wait_for_function("() => document.querySelector('#stage video').currentTime > 7")
    box = page.locator(".transcript-scroll").bounding_box()
    check("phone width: remembered tab opens the transcript, box fits the screen",
          page.locator("#tab-transcript").is_visible() and box["height"] >= 150 and box["width"] <= 390, box)
    check("phone width: no horizontal overflow", page.evaluate("() => document.documentElement.scrollWidth <= window.innerWidth"))
    check("phone width: page stays at the video (the outline below doesn't scroll it away)", page.evaluate("() => window.scrollY") == 0, page.evaluate("() => window.scrollY"))
    check("phone width: transcript box ends within the screen", box["y"] + box["height"] <= 844 + 1, box)
    page.screenshot(path=str(OUT / "4-words-phone.png"))
    context.close()

    # 3. Subtitles only: cue-level transcript from the WebVTT track.
    context, page = open_lecture("Subtitles only", tab="transcript")
    page.locator(".transcript-cue").first.wait_for(timeout=15000)
    page.wait_for_function("() => document.querySelector('#stage video').currentTime > 3.5")
    cues = page.locator(".transcript-cue").count()
    check(f"subtitles-only lecture shows a cue-level transcript ({cues} cues, no word spans)",
          cues >= 10 and page.locator(".transcript-word").count() == 0 and page.locator(".transcript-paragraph").count() >= 2)
    check("current cue highlighted", page.locator(".transcript-cue.current").count() == 1)
    page.locator(".transcript-cue", has_text="Click any word").first.click()
    page.wait_for_timeout(400)
    t = video_time(page)
    check(f"clicking a cue seeks to it ({t:.2f}s)", 10.0 <= t <= 10.8, t)
    page.screenshot(path=str(OUT / "5-subtitles-only.png"))
    context.close()

    # 4. No transcript: no tab.
    context, page = open_lecture("No transcript", tab="transcript")
    page.wait_for_timeout(3000)
    check("lecture without transcript has no Transcript tab",
          not page.locator('.tab[data-tab="transcript"]').is_visible() and page.locator("#tab-overview").is_visible())
    page.screenshot(path=str(OUT / "6-no-transcript.png"))
    context.close()
    browser.close()

print(f"\nscreenshots in {OUT}")
print(f"{sum(results)}/{len(results)} checks passed")
sys.exit(0 if all(results) else 1)
