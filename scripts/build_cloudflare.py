"""Stage only the public files tracked by Git for Cloudflare."""
from pathlib import Path
from shutil import copyfile, rmtree
import subprocess

ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / ".wrangler" / "prometheus-site"
METADATA = {"_headers", "search-index.json", "source-manifest.json"}


def main():
    tracked = subprocess.check_output(["git", "ls-files", "-z"], cwd=ROOT)
    public = {
        Path(name) for name in tracked.decode("utf-8").split("\0")
        if name.startswith("assets/") or name in METADATA
        or ("/" not in name and name.endswith(".html"))
    }
    if Path("index.html") not in public:
        raise SystemExit("Missing tracked entry point")
    if OUTPUT.resolve() != OUTPUT:
        raise SystemExit("Deployment directory must not be a symlink")
    if OUTPUT.exists():
        rmtree(OUTPUT)
    for path in sorted(public):
        source = ROOT / path
        if source.is_symlink() or ROOT not in source.resolve().parents:
            raise SystemExit(f"Invalid public asset: {path}")
        target = OUTPUT / path
        target.parent.mkdir(parents=True, exist_ok=True)
        copyfile(source, target)
    print(f"Staged {len(public)} files for Cloudflare")


if __name__ == "__main__":
    main()
