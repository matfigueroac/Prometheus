"""Build reciprocal dossier links from citations in article text and evidence trails."""
import argparse
from html import escape
from html.parser import HTMLParser
from pathlib import Path
import re
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parents[1]
PANEL = re.compile(r'<!-- dossier connections -->.*?<!-- /dossier connections -->', re.S)


class Dossier(HTMLParser):
    def __init__(self, markup):
        super().__init__()
        self.title = ""
        self.in_title = False
        self.section_depth = 0
        self.section_id = ""
        self.references = {}
        # Navigation between trail stops is not an editorial citation.
        self.feed(re.sub(r'<!-- trail stop -->.*?<!-- /trail stop -->', '', markup, flags=re.S))
        self.close()

    def handle_starttag(self, tag, attributes):
        attrs = dict(attributes)
        if tag == "h1":
            self.in_title = True
        if tag == "section":
            if self.section_depth or {"note-body", "evidence-atlas"}.intersection(attrs.get("class", "").split()):
                self.section_depth += 1
        if not self.section_depth:
            return
        if tag in ("h2", "h3", "h4") and attrs.get("id"):
            self.section_id = attrs["id"]
        if tag == "a" and attrs.get("href"):
            url = urlsplit(attrs["href"])
            if not url.scheme and not url.netloc and url.path.endswith(".html"):
                self.references.setdefault(url.path, (attrs["href"], self.section_id))

    def handle_data(self, data):
        if self.in_title:
            self.title += data

    def handle_endtag(self, tag):
        if tag == "h1":
            self.in_title = False
        if tag == "section" and self.section_depth:
            self.section_depth -= 1
            if not self.section_depth:
                self.section_id = ""


def link_group(label, links):
    if not links:
        return ""
    items = "".join(f'<li><a href="{escape(url)}">{escape(title)}</a></li>' for title, url in links)
    return f'<h3>{label} ({len(links)})</h3><ul>{items}</ul>'


def build(check):
    pages = {}
    for path in sorted(ROOT.glob("*.html")):
        markup = path.read_text(encoding="utf-8")
        if '<article class="dossier-page">' in markup:
            pages[path.name] = (Dossier(markup), markup)

    for name, (page, markup) in pages.items():
        outgoing = [(pages[target][0].title, url) for target, (url, _) in page.references.items()
                    if target in pages and target != name]
        incoming = []
        for source, (other, _) in pages.items():
            if source != name and name in other.references:
                section = other.references[name][1]
                incoming.append((other.title, source + ("#" + section if section else "")))
        groups = link_group("Cited here", outgoing) + link_group("Cited by", sorted(incoming))
        panel = ('<!-- dossier connections -->\n'
                 '<details class="dossier-sources" id="dossier-connections">\n'
                 '  <summary>Dossier connections</summary>\n'
                 f'  <div class="dossier-source-content">{groups}</div>\n'
                 '</details>\n<!-- /dossier connections -->')
        updated, count = PANEL.subn(lambda _: panel, markup)
        if count != 1:
            raise SystemExit(f"{name}: expected one dossier connections placeholder")
        if updated != markup:
            if check:
                raise SystemExit(f"Run python scripts/build_connections.py to refresh {name}")
            (ROOT / name).write_text(updated, encoding="utf-8", newline="\n")
    print(f"Checked dossier connections across {len(pages)} articles.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true")
    build(parser.parse_args().check)
