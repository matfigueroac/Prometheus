"""Derive the navigation beside each cited passage from the research map."""
import argparse
from html import escape, unescape
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parents[1]
NAV = re.compile(r'\n<!-- trail stop -->.*?<!-- /trail stop -->', re.S)


def build(check):
    pages = {p.name: p.read_text(encoding="utf-8") for p in ROOT.glob("*.html")}
    updated = {name: NAV.sub("", markup) for name, markup in pages.items()}
    atlas = pages["x-files.html"]
    routes = re.findall(r'<article id="(trail-[\w-]+)" class="atlas-route"([^>]*>.*?)</article>', atlas, re.S)
    if not routes or len(routes) != atlas.count('class="atlas-route"'):
        raise SystemExit("Check the evidence trail identifiers in x-files.html")
    seen = set()
    for route, block in routes:
        title = re.search(r'<h3 [^>]*>([^<]+)</h3>', block)[1]
        stops = re.findall(r'<li><a href="([^"]+)"><small>[^<]+</small><strong>([^<]+)</strong><em>([^<]+)</em>', block)
        if len(stops) != 3 or block.count("<li>") != len(stops):
            raise SystemExit(f"{route}: expected three linked questions")
        for index, (href, label, question) in enumerate(stops):
            if href in seen:
                raise SystemExit(f"Duplicate trail stop {href}")
            seen.add(href)
            name, fragment = href.split("#")
            back = f'<a href="{stops[index - 1][0]}">← Previous</a>' if index else ""
            forward = (f'<a href="{stops[index + 1][0]}">Next step →</a>' if index + 1 < len(stops)
                       else '<a href="x-files.html#evidence-trails">All trails →</a>')
            nav = (f'\n<!-- trail stop --><nav class="trail-stop" aria-label="Evidence trail" '
                   f'data-stop="{escape(unescape(label))}">'
                   f'<a href="x-files.html#{route}">{title}</a><small>Step {index + 1} of {len(stops)}</small>'
                   f'<strong>{question}</strong><div>{back}{forward}</div></nav><!-- /trail stop -->')
            pattern = rf'<h[234] id="{re.escape(fragment)}">[^<]+</h[234]>'
            updated[name], count = re.subn(pattern, lambda m: m[0] + nav, updated[name])
            if count != 1:
                raise SystemExit(f"Expected one heading at {href}")
    for name, content in updated.items():
        if content != pages[name]:
            if check:
                raise SystemExit(f"Run python scripts/build_trails.py to refresh {name}")
            (ROOT / name).write_text(content, encoding="utf-8", newline="\n")
    print(f"Checked {len(seen)} stops on {len(routes)} evidence trails.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true")
    build(parser.parse_args().check)
