"""Render curated, claim-level evidence notes. Keep the original heading URLs intact."""
import argparse
from hashlib import sha256
from html import escape
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parents[1]
TYPES = {
    "confirmed": ("Confirmed", "A record or observation supports this specific detail. Other claims need their own evidence.",
                  "M12 2 21 6v6c0 5-5 8-9 10-4-2-9-5-9-10V6Z M8 12l3 3 5-6"),
    "hypothesis": ("Hypothesis", "A proposed explanation or interpretation. Look for what could support it or rule it out.",
                   "M12 2 22 12 12 22 2 12Z M10 10a2 2 0 1 1 3 1.7c-.8.4-1 .8-1 1.3 M12 16h.01"),
    "testimony": ("Testimony", "What someone says they saw, experienced or learned. A recording preserves their words.",
                  "M3 5h18v12H9l-5 4v-4H3Z M7 9h10 M7 13h6"),
    "fiction": ("Fiction", "A character, setting or event within a creative work. Dates may follow the story’s timeline.",
                "M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14"),
}

# One scoped example per applicable type. Choose a heading near its supporting material.
NOTES = {
    "aaro-uap-workshop-2025.html": [
        ("confirmed", "what-does-it-represent",
         "The workshop took place in August 2025. The February 2026 date on the cover records clearance for release."),
        ("testimony", "why-does-it-matter-even-if-it-s-blocked",
         "A witness can describe how a light appeared to move. Identifying its source takes further evidence."),
        ("hypothesis", "next-improvement-criterion",
         "Two matching accounts may share a source. Check whether either observer had already seen the other report."),
    ],
    "ancient-civilizations-and-theories.html": [
        ("hypothesis", "core-hypothesis-clusters",
         "The idea that an earlier civilization passed knowledge to later societies needs a dated chain of contact."),
        ("testimony", "matthew-lacroix-synthesis-node",
         "LaCroix describes how he connects the sites. Each proposed connection needs its own archaeological record."),
    ],
    "ancient-civilizations-research-map.html": [
        ("confirmed", "core-research-axes",
         "The Younger Dryas cooling interval appears in climate records. Those records alone cannot identify a trigger."),
        ("hypothesis", "priority-research-backlog",
         "A shared catastrophe could explain similar stories only if their dates and locations also fit."),
    ],
    "ancient-ocean-on-mars-evidence-vs-open-debate.html": [
        ("confirmed", "summary",
         "The topographic survey measures a broad band of flatter terrain in the northern lowlands."),
        ("hypothesis", "the-strong-idea-of-the-paper",
         "The proposed ocean depends on interpreting that band as the remains of a continental shelf."),
    ],
    "ancient-water-on-mars-and-climate-loss.html": [
        ("confirmed", "what-the-sources-actually-contain",
         "Curiosity measured carbonates at Gale crater. MAVEN observed particles escaping the atmosphere."),
        ("hypothesis", "climate-loss-mechanisms-that-matter-here",
         "How much each escape process contributed to long-term drying depends on models of the earlier atmosphere."),
    ],
    "backrooms-kane-pixels-sun-alchemy.html": [
        ("fiction", "symbolic-mapping-to-kane-pixels-backrooms",
         "The characters and the spaces they enter belong to Kane Pixels’ fictional setting."),
        ("hypothesis", "reddit-source-2-clavis-artis-and-the-sun-headed-alchemist",
         "The alchemical reading comes from viewers. A visual resemblance alone cannot establish the filmmaker’s intent."),
    ],
    "backrooms-kane-pixels-timeline.html": [
        ("confirmed", "summary",
         "The upload dates establish which film viewers could see first."),
        ("fiction", "main-timeline",
         "The dates below belong to the story. Async and the Threshold are elements of the series."),
    ],
    "backrooms-liminal-spaces-deep-dive.html": [
        ("fiction", "the-backrooms-as-a-canonical-case",
         "The impossible corridors are part of a constructed horror setting."),
        ("hypothesis", "why-do-they-feel-bad",
         "Missing social cues may explain why a familiar space feels unsettling. Different viewers can respond differently."),
    ],
    "cia-mars-exploration-1984.html": [
        ("confirmed", "what-does-it-actually-contain",
         "The session record preserves the date, the prompts and the exchange between two speakers."),
        ("testimony", "coordinates-and-associated-perceptions",
         "The descriptions of structures and figures come from the participant’s impressions."),
        ("hypothesis", "critical-reading",
         "A claim about ancient inhabitants would require independent physical evidence from Mars."),
    ],
    "cia-readingroom-record-1693729.html": [
        ("confirmed", "actual-status",
         "Only the print address and its numeric key are documented here. The underlying document remains unidentified."),
    ],
    "cia-readingroom-record-273505.html": [
        ("confirmed", "what-do-we-know",
         "The scan carries a title, date and release code that can be compared across copies."),
        ("hypothesis", "what-we-don-t-know-yet",
         "The proposed match between the short print number and the memo still needs a catalog record."),
    ],
    "cydonia-martian-mystery-region.html": [
        ("confirmed", "useful-metadata",
         "The image mosaic fixes the location and scale of the terrain around the mesa."),
        ("hypothesis", "critical-reading",
         "The sculpture claim predicts features that should persist when the lighting and viewing angle change."),
    ],
    "derinkuyu-kaymakli-underground-cities.html": [
        ("confirmed", "why-they-matter",
         "UNESCO lists Kaymaklı and Derinkuyu as separate components of the protected area."),
        ("hypothesis", "lacroix-x-files-interpretation",
         "A shelter could serve many purposes. Dating its construction is essential to connect it to a particular catastrophe."),
    ],
    "diary-of-a-ceo-graham-hancock-archaeology-warning-antarctica-lost-civilization-doac.html": [
        ("testimony", "chapter-map",
         "These time codes locate Hancock’s remarks in the interview. They let you check his wording."),
        ("hypothesis", "core-hypothesis-cluster",
         "An ancient map would need a secure date and a reliable match to the coastline before it could support the proposed chronology."),
    ],
    "diary-of-a-ceo-index.html": [
        ("testimony", "episodes-ingested",
         "This index points to Hancock’s account. Open the episode to trace a claim to its speaker."),
    ],
    "face-on-mars-official-image-reanalysis.html": [
        ("confirmed", "what-the-official-reanalysis-shows",
         "The Viking and Mars Global Surveyor frames show the same landform under different conditions."),
        ("hypothesis", "critical-reading",
         "If the face were deliberately carved, its key features should remain identifiable across views."),
    ],
    "gondola-wish.html": [
        ("confirmed", "useful-metadata",
         "The released memo identifies the project and dates the assessment to November 1978."),
        ("hypothesis", "memo-structure",
         "The authors assumed that remote viewing might pose a security risk. The memo itself provides no controlled test of that ability."),
    ],
    "house-of-leaves-labyrinth-uncanny-architecture.html": [
        ("confirmed", "summary",
         "The publisher’s catalog identifies the edition used for page references."),
        ("fiction", "narrative-architecture",
         "The film, its commentators and the changing house are layers of the novel."),
        ("hypothesis", "suppositions-major-interpretive-theories",
         "Reading the house as an expression of grief or fear is an interpretation to test against passages in the novel."),
    ],
    "how-the-cia-spent-millions-on-psychic-spies-project-stargate-documentary-1.html": [
        ("testimony", "dialogue-claims-core-of-the-episode",
         "The documentary recounts how participants entered the program. Check each memory against a dated record."),
        ("hypothesis", "what-it-doesn-t-prove",
         "A claim that remote viewing worked reliably would need results from controlled trials, including failures."),
    ],
    "how-the-cia-spent-millions-on-psychic-spies-project-stargate-documentary-2.html": [
        ("testimony", "dialogue-core-claims",
         "Participants describe recruitment and testing from their own perspectives."),
        ("hypothesis", "what-doesn-t-solve",
         "Reported successes might reflect how a match was scored. The original targets and scoring rules would help test that explanation."),
    ],
    "how-the-cia-spent-millions-on-psychic-spies-project-stargate-documentary-3.html": [
        ("confirmed", "what-does-it-actually-contain",
         "A dated transcript exists for the session that the episode revisits."),
        ("testimony", "dialogue-core-claims",
         "The interview gives the participant’s recollection of the session."),
        ("hypothesis", "what-it-doesn-t-prove",
         "The proposed civilization on Mars would need independent archaeological evidence."),
    ],
    "lake-van-urartu-and-old-holy-land-thesis.html": [
        ("confirmed", "baseline",
         "The museum dates the Urartian medallion to the eighth or seventh century BCE."),
        ("hypothesis", "key-hypothesis-reuse-layer-vs-origin-layer",
         "Later reuse could conceal an earlier structure. A sealed, datable layer would help establish that sequence."),
    ],
    "latest-ufo-sightings-watch.html": [
        ("confirmed", "snapshot-inicial",
         "The archive records which headlines appeared in the initial snapshot. Their publication is the fact being tracked."),
        ("testimony", "new-entries-detected",
         "The site relays accounts from other people. Follow the attribution before counting any report as an independent sighting."),
    ],
    "lex-fridman-podcast-annie-jacobsen-nuclear-war-cia-kgb-aliens-area-51-roswell-secrecy-lex-fridman-420.html": [
        ("testimony", "x-files-extraction",
         "Jacobsen describes what she learned while reporting on Area 51. The interview preserves her account."),
        ("hypothesis", "critical-reading",
         "Secrecy may help explain how a story spreads. Establishing what happened requires evidence specific to the incident."),
    ],
    "lex-fridman-podcast-garry-nolan-ufos-and-aliens-lex-fridman-262.html": [
        ("testimony", "timestamp-extraction-46-48-segment",
         "This passage records Nolan’s discussion of how people project human motives onto unfamiliar actors."),
        ("hypothesis", "x-files-reading",
         "The proposed motives are analogies. The discussion offers no observation that distinguishes among them."),
    ],
    "lex-fridman-podcast-graham-hancock-lost-civilization-ice-age-ancient-human-history-lex-fridman-449.html": [
        ("testimony", "user-linked-timestamp-sahara-amazon-and-drowned-shelves",
         "Hancock explains where he would search and why he thinks those places have been overlooked."),
        ("hypothesis", "core-hypothesis",
         "A submerged coastline could preserve settlements. Their age, extent and connections remain separate questions."),
    ],
    "lex-fridman-podcast-index.html": [
        ("testimony", "episodes-ingested",
         "Each link leads to a named guest’s account. Use the chapter times to check the original context."),
    ],
    "mars-canals-schiaparelli-lowell-and-the-interpretive-error.html": [
        ("confirmed", "useful-historical-sequence",
         "Surviving maps document the lines that observers drew and the names they used."),
        ("hypothesis", "what-is-not-proven",
         "Interpreting those lines as engineered waterways adds a claim about their origin."),
    ],
    "mars-x-files-anomalies-vs-official-readings.html": [
        ("confirmed", "summary",
         "The paired images let you compare the same terrain at different resolutions."),
        ("hypothesis", "operating-chart-claim-vs-official-reading",
         "An artificial origin is one proposed explanation for a shape. Look for features that natural erosion would struggle to produce."),
    ],
    "mars-x-files-map.html": [
        ("confirmed", "1-strong",
         "Orbital images and rover measurements document landforms and minerals associated with past water."),
        ("hypothesis", "2-debated",
         "The proposed northern ocean depends on how researchers interpret the topography."),
        ("testimony", "3-speculative",
         "The session transcript preserves a participant’s descriptions of Mars."),
    ],
    "matthew-lacroix.html": [
        ("testimony", "claims-from-the-jesse-michels-interview",
         "These claims come from LaCroix’s account of his research and travels."),
        ("hypothesis", "main-thesis-cluster",
         "The proposed common tradition needs evidence of contact between the communities involved."),
    ],
    "mesopotamian-flood-texts-and-noah-lineage.html": [
        ("confirmed", "why-this-matters",
         "The surviving text describes a flood. The translation also marks where the tablet is incomplete."),
        ("testimony", "lacroix-s-use-of-the-material",
         "LaCroix gives his own account of how the stories may be related."),
        ("hypothesis", "speculative-reading",
         "A common historical disaster is one possible explanation for parallels between stories. Independent dates would help test it."),
    ],
    "sacred-geometry-and-recurring-symbol-systems.html": [
        ("confirmed", "purpose",
         "Museum records describe two specific objects, their materials and their estimated dates."),
        ("hypothesis", "evidence-filters",
         "A shared symbol could reflect contact, independent invention or a later reinterpretation. Context helps distinguish them."),
    ],
    "something-big-happened-in-12000-bc-matthew-lacroix.html": [
        ("testimony", "executive-take",
         "The interview captures how LaCroix connects his observations across several sites."),
        ("hypothesis", "core-thesis",
         "A common source for distant traditions would require a chronology and a plausible route of transmission."),
    ],
    "stargate-documentary-trilogy-index.html": [
        ("confirmed", "layer-1-verifiable-history",
         "Dated records document the program’s existence and the questions its staff investigated."),
        ("testimony", "layer-2-testimonial-defense-of-the-program",
         "Participants describe their experiences and offer judgments about the program’s usefulness."),
        ("hypothesis", "layer-3-extraordinary-claims",
         "The claim that information could be obtained at a distance requires a test that rules out ordinary cues."),
    ],
    "uap-nuclear-sites-peer-reviewed-validation.html": [
        ("confirmed", "published-vs-preprint",
         "The publication records distinguish the reviewed article from the preprint. Their claims have different review histories."),
        ("hypothesis", "comparative-critical-evaluation",
         "A causal link between tests and photographic marks would need to rule out observing schedules and other explanations."),
    ],
    "uncanny-liminal-research-map.html": [
        ("hypothesis", "emotional-mechanics",
         "The mismatch between familiar architecture and missing activity may contribute to unease."),
        ("fiction", "relationship-with-existing-wiki-nodes",
         "The Backrooms and House of Leaves use impossible spaces as storytelling devices."),
    ],
    "x-files-dossier-method.html": [
        ("confirmed", "dossier-fields",
         "The Cydonia example starts with a feature that readers can locate in the original images."),
        ("hypothesis", "publishing-rule",
         "A proposed origin for the feature should include a prediction that another observation could test."),
    ],
    "x-files.html": [
        ("confirmed", "operating-rule",
         "The Mars images and the session transcript are both records. They document different things."),
        ("testimony", "cia-stargate-remote-viewing",
         "Session transcripts preserve what participants said they perceived."),
        ("hypothesis", "ancient-civilizations-alternative-archaeology",
         "Proposed links between distant cultures need dates and evidence of contact."),
        ("fiction", "uncanny-liminal",
         "The Backrooms and House of Leaves explore impossible spaces through storytelling."),
    ],
    "younger-dryas-catastrophe-and-civilization-memory.html": [
        ("confirmed", "baseline",
         "Greenland ice cores preserve evidence of abrupt cooling in the North Atlantic region."),
        ("hypothesis", "distinguish-three-different-claims",
         "A proposed impact and a proposed disruption of civilization each need evidence beyond the temperature record."),
        ("testimony", "lacroix-s-use-of-the-younger-dryas",
         "LaCroix explains how he fits this interval into his own chronology."),
    ],
}

BLOCK = re.compile(r'\n<!-- evidence -->.*?<!-- /evidence -->', re.S)
STYLE = re.compile(r'\n  <link rel="stylesheet" href="assets/evidence\.css\?v=[a-f0-9]+">')


def label(kind):
    title, _, path = TYPES[kind]
    return (f'<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" '
            f'stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">'
            f'<path d="{path}"/></svg>{title}')


def block(markup):
    return f'\n<!-- evidence -->{markup}<!-- /evidence -->'


def guide(notes):
    links = ''.join(
        f'<a class="evidence-link" data-evidence="{kind}" href="#evidence-{kind}" '
        f'aria-label="{TYPES[kind][0]} · jump to annotated passage">{label(kind)}</a>'
        for kind, _, _ in notes
    )
    key = ''.join(
        f'<div data-evidence="{kind}"><dt>{label(kind)}</dt><dd>{escape(description)}</dd></div>'
        for kind, (_, description, _) in TYPES.items()
    )
    return block(f'<nav class="evidence-guide" id="evidence-guide" aria-label="Evidence in this dossier" tabindex="-1">'
                 f'{links}<details><summary>Evidence key</summary><dl>{key}</dl></details></nav>')


def render(name, markup, version):
    notes = NOTES[name]
    if not notes or len({row[0] for row in notes}) != len(notes):
        raise ValueError(f"{name}: expected distinct evidence types")
    page = STYLE.sub("", BLOCK.sub("", markup))
    css = f'\n  <link rel="stylesheet" href="assets/evidence.css?v={version}">'
    page = page.replace('\n</head>', css + '\n</head>', 1)
    stats = r'<div class="note-stats dossier-stats">.*?</div>'
    page, count = re.subn(stats, lambda m: m[0] + guide(notes), page, flags=re.S)
    if count != 1 or css not in page:
        raise ValueError(f"{name}: check the dossier template")
    for kind, anchor, claim in notes:
        if not claim.strip():
            raise ValueError(f"{name}: empty evidence note")
        # Trail navigation must stay adjacent to its heading for :target + .trail-stop.
        heading = rf'<h[234] id="{re.escape(anchor)}">[^<]+</h[234]>(?:\n<!-- trail stop -->.*?<!-- /trail stop -->)?'
        note = block(f'<div class="evidence-note" role="note" id="evidence-{kind}" data-evidence="{kind}" tabindex="-1">'
                     f'<div class="evidence-caption">{label(kind)}'
                     f'<a href="#evidence-guide" aria-label="Back to evidence key">↑</a></div>'
                     f'{escape(claim)}</div>')
        page, count = re.subn(heading, lambda m: m[0] + note, page, flags=re.S)
        if count != 1:
            raise ValueError(f"{name}: expected one heading #{anchor}")
    return page


def build(check):
    version = sha256((ROOT / "assets/evidence.css").read_bytes()).hexdigest()[:10]
    pages = {p.name: p.read_text(encoding="utf-8") for p in ROOT.glob("*.html")}
    dossiers = {name for name, page in pages.items() if '<article class="dossier-page">' in page}
    if dossiers != NOTES.keys():
        raise SystemExit(f"Check evidence coverage for {sorted(dossiers ^ NOTES.keys())}")
    rendered = {name: render(name, pages[name], version) for name in sorted(dossiers)}
    for name, markup in rendered.items():
        if markup != pages[name]:
            if check:
                raise SystemExit(f"Run python scripts/build_evidence.py to refresh {name}")
            (ROOT / name).write_text(markup, encoding="utf-8", newline="\n")
    print(f"Checked {sum(map(len, NOTES.values()))} evidence notes across {len(dossiers)} pages.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true")
    build(parser.parse_args().check)
