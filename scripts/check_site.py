"""Run the static-site checks required before publishing Prometheus."""
from pathlib import Path
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[1]


def main():
    for name, markers in {
        "index.html": (
            "<title>X Files Wiki</title>",
            'id="search"',
            'id="search-input"',
            'id="topic-hubs"',
            "featured-investigation-grid",
            "source-contract-panel",
            "assets/styles.css",
            "assets/app.js",
        ),
        "search.html": ("assets/search.js", "assets/search-engine.js"),
    }.items():
        html = (ROOT / name).read_text(encoding="utf-8")
        missing = [marker for marker in markers if marker not in html]
        if missing:
            raise SystemExit(f"{name}: missing {', '.join(missing)}")

    commands = (
        (sys.executable, "scripts/build_trails.py", "--check"),
        (sys.executable, "scripts/build_evidence.py", "--check"),
        (sys.executable, "scripts/build_search.py", "--check"),
        ("node", "--test", "scripts/search.test.cjs"),
        (sys.executable, "scripts/build_connections.py", "--check"),
        (sys.executable, "scripts/check_links.py"),
    )
    for command in commands:
        subprocess.run(command, cwd=ROOT, check=True)


if __name__ == "__main__":
    main()
