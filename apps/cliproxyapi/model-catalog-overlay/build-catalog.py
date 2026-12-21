"""Build CPA's general model catalog: the official catalog plus overlay.json.

CPA replaces its whole catalog with a custom source, so the overlay is merged
into a fresh copy of the official catalog instead of shipping a frozen copy.
Entries whose ID the official catalog already has are skipped, so upstream
definitions win once CPA catches up. Any failure exits 0 without writing the
file: CPA then keeps its embedded catalog, and the pod still starts.
"""

import json
import os
import sys
import urllib.request

# The official sources CPA itself uses (internal/registry/model_updater.go).
SOURCES = (
    "https://raw.githubusercontent.com/router-for-me/models/refs/heads/main/models.json",
    "https://models.router-for.me/models.json",
)
OVERLAY = "/overlay/overlay.json"
OUTPUT = "/catalog/models.json"
# CPA rejects catalogs larger than 8 MiB.
MAX_BYTES = 8 << 20


def fetch_official():
    for url in SOURCES:
        try:
            with urllib.request.urlopen(url, timeout=20) as response:
                data = response.read(MAX_BYTES + 1)
            if len(data) > MAX_BYTES:
                raise ValueError("catalog exceeds 8 MiB")
            catalog = json.loads(data)
            if not isinstance(catalog, dict) or not isinstance(catalog.get("claude"), list):
                raise ValueError("unexpected catalog shape")
            return catalog
        except Exception as error:  # noqa: BLE001 - try the next source
            print(f"catalog source {url} failed: {error}", file=sys.stderr)
    return None


def main():
    with open(OVERLAY, encoding="utf-8") as file:
        overlay = json.load(file)
    catalog = fetch_official()
    if catalog is None:
        print("no official catalog available; CPA keeps its embedded catalog", file=sys.stderr)
        return

    for section, models in overlay.items():
        existing = catalog.setdefault(section, [])
        known = {model.get("id") for model in existing}
        for model in models:
            if model["id"] in known:
                print(f"{section}/{model['id']} is in the official catalog; remove it from the overlay")
            else:
                existing.append(model)
                print(f"added {section}/{model['id']}")

    temporary = OUTPUT + ".tmp"
    with open(temporary, "w", encoding="utf-8") as file:
        json.dump(catalog, file)
    os.replace(temporary, OUTPUT)


if __name__ == "__main__":
    main()
