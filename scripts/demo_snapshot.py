#!/usr/bin/env python3
"""Write frontend/src/demo/snapshot.json — a one-way copy of the demo project
(universes/universe_395edc76/projects/project_1dba5371) for /demo.

Stdlib only. Token: FIREBASE_ACCESS_TOKEN env var, else `gcloud auth print-access-token`.
Exit 0 whether or not the file changed; the workflow commits only on diff.
"""
import datetime
import json
import os
import subprocess
import sys
import urllib.request

PROJECT = "arc-studio-box"
UNIVERSE = "universe_395edc76"
PID = "project_1dba5371"
BASE = f"https://firestore.googleapis.com/v1/projects/{PROJECT}/databases/(default)/documents/"
OUT = os.path.join(os.path.dirname(__file__), "..", "frontend", "src", "demo", "snapshot.json")

KEEP_PROJECT_FIELDS = [
    "title", "logline", "synopsis", "genre", "vibe", "mode", "persona", "registration",
    "bible_content", "source_material", "beat_sheet", "beat_sheet_data", "characters",
    "poster_url", "teaser_url", "created_at", "insights", "format", "status",
]
KEEP_SHARE_FIELDS = [
    "hash", "recipient", "project_title", "project_id", "universe_id",
    "created_at", "expires_at", "allow_download", "is_revoked", "view_count", "unique_devices",
]


def token():
    t = os.environ.get("FIREBASE_ACCESS_TOKEN")
    if t:
        return t.strip()
    cred_file = os.environ.get("FIREBASE_SERVICE_ACCOUNT_FILE")
    if cred_file:
        # Workflow path: mint a token from the service-account key (needs google-auth; see demo-snapshot.yml).
        from google.auth.transport.requests import Request
        from google.oauth2 import service_account
        creds = service_account.Credentials.from_service_account_file(
            cred_file, scopes=["https://www.googleapis.com/auth/datastore"])
        creds.refresh(Request())
        return creds.token
    return subprocess.check_output(["gcloud", "auth", "print-access-token"]).decode().strip()


def get(url, tok):
    req = urllib.request.Request(url, headers={"Authorization": "Bearer " + tok, "x-goog-user-project": PROJECT})
    with urllib.request.urlopen(req) as r:
        return json.load(r)


def convert(v):
    if "stringValue" in v:
        return v["stringValue"]
    if "integerValue" in v:
        return int(v["integerValue"])
    if "doubleValue" in v:
        return v["doubleValue"]
    if "booleanValue" in v:
        return v["booleanValue"]
    if "timestampValue" in v:
        return v["timestampValue"]
    if "nullValue" in v:
        return None
    if "mapValue" in v:
        return {k: convert(x) for k, x in v["mapValue"].get("fields", {}).items()}
    if "arrayValue" in v:
        return [convert(x) for x in v["arrayValue"].get("values", [])]
    return None


def fields(doc):
    return {k: convert(v) for k, v in doc.get("fields", {}).items()}


def main():
    tok = token()
    proj = get(BASE + f"universes/{UNIVERSE}/projects/{PID}", tok)
    project = {k: v for k, v in fields(proj).items() if k in KEEP_PROJECT_FIELDS}
    project["id"] = PID

    script = get(BASE + f"universes/{UNIVERSE}/projects/{PID}/script/content", tok)
    blocks = fields(script).get("blocks", [])

    snaps_raw = get(BASE + f"universes/{UNIVERSE}/projects/{PID}/snapshots?pageSize=50", tok)
    snapshots = []
    for d in snaps_raw.get("documents", []):
        f = fields(d)
        snapshots.append({"id": d["name"].rsplit("/", 1)[-1], "name": f.get("name"), "created_at": f.get("created_at")})
    snapshots.sort(key=lambda s: s.get("created_at") or "", reverse=True)

    # share_links with project_id == PID (fetch all, filter here — collection is tiny)
    all_shares = get(BASE + "share_links?pageSize=300", tok)
    shares = []
    ip_map = {}
    for d in all_shares.get("documents", []):
        f = fields(d)
        if f.get("project_id") != PID:
            continue
        share = {k: f[k] for k in KEEP_SHARE_FIELDS if k in f}
        ev = get(BASE + f"share_links/{share['hash']}/events?pageSize=300", tok)
        # Reader IPs are personal data: swap each for a stable pseudonym (analytics only counts unique ones).
        events = []
        for e in ev.get("documents", []):
            ef = fields(e)
            if ef.get("ip"):
                ef["ip"] = ip_map.setdefault(ef["ip"], f"reader-{len(ip_map) + 1}")
            ef.pop("email", None)
            events.append(ef)
        share["events"] = events
        shares.append(share)
    shares.sort(key=lambda s: s.get("created_at") or "", reverse=True)

    out = {
        "snapshot_at": datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "project": project,
        "blocks": blocks,
        "snapshots": snapshots,
        "shares": shares,
    }
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    with open(OUT, "w") as f:
        json.dump(out, f, indent=1, sort_keys=True)
        f.write("\n")
    print(f"snapshot: {len(blocks)} blocks, {len(snapshots)} snapshots, {len(shares)} shares -> {os.path.relpath(OUT)}")


if __name__ == "__main__":
    sys.exit(main())
