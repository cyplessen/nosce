"""Build the GitHub Pages copy of nosce from the artifact's index.html.

Usage: python3 sync.py <artifact index.html> <out dir> <app version>
Adds one hook line to the app's save() and loads config.js + study.js.
Fails loudly if the app's save() no longer looks as expected.
"""
import pathlib, re, sys

src, out, version = pathlib.Path(sys.argv[1]), pathlib.Path(sys.argv[2]), sys.argv[3]
html = src.read_text(encoding="utf-8")

anchor = "function save() {\n"
assert html.count(anchor) == 1, "save() anchor not found exactly once"
hook = ("function save() {\n"
        "    if (window.nosceStudy) { try { window.nosceStudy.onSave(state, results); } catch (e) { /* study layer is optional */ } }\n")
html = html.replace(anchor, hook)

# Site-only changes (the artifact keeps its own wording and defaults).
SITE_PATCHES = [
    # German and light mode by default; the DE/EN and moon buttons still switch.
    ('try { return /^de/i.test(navigator.language || "") ? "de" : "en"; } catch (e) { return "de"; }', 'return "de";'),
    ('return state.theme ? state.theme === "night" : !!(darkMq && darkMq.matches);', 'return state.theme === "night";'),
    # On the site, finished tests are saved (with consent), so the device-only promise is not true here.
    ("Jeder Wert kommt mit seinem wahrscheinlichen Bereich. Nichts verlässt dieses Gerät.",
     "Jeder Wert kommt mit seinem wahrscheinlichen Bereich. Testversion: Mit deiner Zustimmung werden Antworten anonym gespeichert."),
    ("Every score comes with its likely range. Nothing leaves this device.",
     "Every score comes with its likely range. Test version: with your consent, answers are saved anonymously."),
    ('nothingLeaves: "Nichts verlässt dieses Gerät"', 'nothingLeaves: "Anonym, nur mit Zustimmung"'),
    ('nothingLeaves: "Nothing leaves this device"', 'nothingLeaves: "Anonymous, only with consent"'),
    # UX pass (2026-12-17): the trust line on home and the data page.
    ('trustHome: "Deine Antworten bleiben auf diesem Gerät. Kein Konto, kein Server, keine Werbung."',
     'trustHome: "Testversion: Fertige Tests werden nur mit deiner Zustimmung anonym gespeichert. Alles andere bleibt auf diesem Gerät."'),
    ('trustHome: "Your answers stay on this device. No account, no server, no ads."',
     'trustHome: "Test version: finished tests are saved anonymously, only with your consent. Everything else stays on this device."'),
    ('dataLead: "Alles, was du in nosce eingibst, liegt nur in diesem Browser auf diesem Gerät. Es gibt kein Konto und keinen Server. Wenn du die Browserdaten löschst, ist auch nosce leer."',
     'dataLead: "Deine Antworten liegen in diesem Browser. In der Testversion werden fertige Tests nur mit deiner Zustimmung anonym gespeichert; diese Kopie löschst du über „Feedback & Daten“. Hier löschst du alles auf diesem Gerät."'),
    ('dataLead: "Everything you enter in nosce stays in this browser on this device. There is no account and no server. If you clear your browser data, nosce is empty too."',
     'dataLead: "Your answers are kept in this browser. In the test version, finished tests are saved anonymously, only with your consent; delete that copy under \u201cFeedback & data\u201d. Here you delete everything on this device."'),
]
for old, new in SITE_PATCHES:
    assert html.count(old) == 1, f"site patch anchor not found exactly once: {old[:50]}"
    html = html.replace(old, new)

# Keyboard tips are noise on phones (one per intro: regular tests and the item bank).
KEY_HINT = 'nodes.push(el("p", "small", L("keyHint")'
assert html.count(KEY_HINT) >= 1, "keyHint anchor not found"
html = html.replace(KEY_HINT, 'nodes.push(el("p", "small key-hint", L("keyHint")')

# Readability for older testers (Yves, 2026-12-17): larger small text, darker grey (4.5:1+ on linen).
READABLE_CSS = """<style id="site-readable">
:root { --mute: #6B665D; }
body { font-size: 17px; }
.lead { font-size: 18px; }
.small, .eyebrow, .count, .section-label, .ends, .card .m, .card .s, .legend, .facts { font-size: 15px; }
.note h3 { font-size: 14px; }
.note p, .note li, .facet p, .card .d { font-size: 16px; }
.card .w { font-size: 15px; }
.opt { min-height: 54px; font-size: 17px; }
.opt .key { font-size: 13px; }
.pill { font-size: 15px; }
@media (hover: none) { .key-hint { display: none; } }
</style>
"""
assert html.count("</head>") == 1
html = html.replace("</head>", READABLE_CSS + "</head>")

assert html.count("</body>") == 1
import hashlib
def stamp(name):  # changes whenever the app version or the file itself changes, so phones don't keep stale copies
    return version + "-" + hashlib.sha1((out / name).read_bytes()).hexdigest()[:8]
html = html.replace("</body>", f'<script src="config.js?v={stamp("config.js")}"></script>\n<script src="study.js?v={stamp("study.js")}"></script>\n</body>')
html = re.sub(r'<meta name="claude:search"[^>]*>\n?', "", html)

out.mkdir(parents=True, exist_ok=True)
(out / "index.html").write_text(html, encoding="utf-8")
cfg = out / "config.js"
text = cfg.read_text(encoding="utf-8")
text = re.sub(r'appVersion: "[^"]*"', f'appVersion: "{version}"', text)
cfg.write_text(text, encoding="utf-8")
print("built", out / "index.html", "version", version)
