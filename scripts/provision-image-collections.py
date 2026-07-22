#!/usr/bin/env python3
"""
provision-image-collections.py — create the 4 NEW image-feature collections in
PocketBase (Plan 005, feature "prompts de imagem"). ISOLATED: only creates new
collections; never touches existing (video) collections.

Collections: image_specs, image_gestures, image_slots, image_prompts.
Idempotent: skips any collection that already exists (safe to re-run on prod).

Why python + run-on-host: Cloudflare blocks external write API (1010), so this
must run ON the host against the container's internal IP (same reality as
scripts/import-outfits.py). contabo/druska have python3 but not always node.

Rules mirror the app's existing owned-collection pattern (copied verbatim from
generated_prompts): active-user + admin-bypass, owner-scoped, no owner reassign
on update.

Usage (on the host, superuser creds in env):
  set -a; . ~/.pf-pb-superuser-staging; python3 /tmp/provision-image-collections.py
  # or explicit:
  PB_URL=http://10.0.2.13:8080 PB_SUPERUSER_EMAIL=... PB_SUPERUSER_PASSWORD=... \
      python3 provision-image-collections.py [--dry-run]
"""
import json, os, sys, urllib.request, urllib.error

# Two rule patterns, matching the app's live conventions:
#  - CATALOG (shared): any active user reads, only admin writes. VERBATIM from
#    outfits/scenarios. Used for image_specs/image_gestures/image_slots so Alex's
#    funcionários can READ the catalog (owner field kept but not used for scoping,
#    exactly like outfits/speeches).
#  - OWNED (per-user queue): VERBATIM from generated_prompts. Used for image_prompts.
CATALOG_RULES = {
    "listRule":   '@request.auth.active = true',
    "viewRule":   '@request.auth.active = true',
    "createRule": '@request.auth.active = true && @request.auth.role = "admin"',
    "updateRule": '@request.auth.active = true && @request.auth.role = "admin"',
    "deleteRule": '@request.auth.active = true && @request.auth.role = "admin"',
}
OWNED_RULES = {
    "listRule":   '@request.auth.active = true && (@request.auth.role = "admin" || owner = @request.auth.id)',
    "viewRule":   '@request.auth.active = true && (@request.auth.role = "admin" || owner = @request.auth.id)',
    "createRule": '@request.auth.active = true && @request.body.owner = @request.auth.id',
    "updateRule": '@request.auth.active = true && (@request.auth.role = "admin" || owner = @request.auth.id) && @request.body.owner:isset = false',
    "deleteRule": '@request.auth.active = true && (@request.auth.role = "admin" || owner = @request.auth.id)',
}


def txt(name):
    return {"name": name, "type": "text", "required": False, "hidden": False,
            "system": False, "presentable": False, "autogeneratePattern": ""}


def sel(name, values):
    return {"name": name, "type": "select", "required": False, "maxSelect": 1,
            "values": values, "hidden": False, "system": False, "presentable": False}


def js(name):
    return {"name": name, "type": "json", "required": False, "maxSize": 0,
            "hidden": False, "system": False, "presentable": False}


def date(name):
    return {"name": name, "type": "date", "required": False, "hidden": False,
            "system": False, "presentable": False}


def owner(users_id, required):
    return {"name": "owner", "type": "relation", "required": required,
            "collectionId": users_id, "maxSelect": 1, "minSelect": 0,
            "cascadeDelete": False, "hidden": False, "system": False, "presentable": False}


def collections(users_id):
    return [
        # CATALOG (shared-read / admin-write) — owner kept but optional, like outfits/speeches.
        {"name": "image_specs", "type": "base", **CATALOG_RULES, "fields": [
            txt("name"), txt("style_text"), txt("negative_text"), txt("aspect_ratio"),
            sel("status", ["active", "inactive"]), owner(users_id, False)]},
        {"name": "image_gestures", "type": "base", **CATALOG_RULES, "fields": [
            txt("name"), txt("gesture_text"),
            sel("status", ["active", "inactive"]), owner(users_id, False)]},
        {"name": "image_slots", "type": "base", **CATALOG_RULES, "fields": [
            txt("horario"), txt("label"), sel("image_kind", ["photo", "quote"]),
            txt("formality"), js("emotion_categories"), js("intensities"),
            sel("status", ["active", "inactive"]), owner(users_id, False)]},
        # OWNED (per-user queue) — owner required, like generated_prompts.
        {"name": "image_prompts", "type": "base", **OWNED_RULES, "fields": [
            txt("code"), txt("title"), txt("page_id"), txt("persona_code"),
            sel("image_kind", ["photo", "quote"]), txt("prompt"), txt("caption"),
            txt("gesture_id"), txt("outfit_id"), txt("scenario_id"), txt("spec_id"),
            date("production_date"), sel("status", ["generated", "posted", "rejected"]),
            owner(users_id, True)]},
    ]


def call(base, path, token=None, data=None, method=None):
    h = {}
    body = None
    if token:
        h["Authorization"] = token
    if data is not None:
        h["Content-Type"] = "application/json"
        body = json.dumps(data).encode()
    req = urllib.request.Request(base.rstrip("/") + path, data=body, headers=h,
                                 method=method or ("POST" if body else "GET"))
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.load(r)


def exists(base, token, name):
    try:
        call(base, f"/api/collections/{name}", token=token)
        return True
    except urllib.error.HTTPError as e:
        if e.code == 404:
            return False
        raise


def main():
    dry = "--dry-run" in sys.argv
    base = os.environ["PB_URL"]
    email = os.environ["PB_SUPERUSER_EMAIL"]
    pw = os.environ["PB_SUPERUSER_PASSWORD"]

    tok = call(base, "/api/collections/_superusers/auth-with-password",
               data={"identity": email, "password": pw})["token"]
    users_id = call(base, "/api/collections/users", token=tok)["id"]
    print(f"auth ok · users collectionId={users_id} · target={base}")

    created, skipped = [], []
    for col in collections(users_id):
        name = col["name"]
        if exists(base, tok, name):
            skipped.append(name)
            print(f"  = {name} already exists — skip")
            continue
        if dry:
            created.append(name)
            print(f"  + {name} WOULD create ({len(col['fields'])} fields)")
            continue
        rec = call(base, "/api/collections", token=tok, data=col)
        created.append(name)
        print(f"  + {name} created (id={rec['id']}, {len(rec['fields'])} fields)")

    print(f"\nDONE created={created} skipped={skipped}")
    # verify all 4 now present
    missing = [c["name"] for c in collections(users_id)
               if not (dry and c["name"] in created) and not exists(base, tok, c["name"])]
    if missing and not dry:
        sys.exit(f"VERIFY FAILED — missing: {missing}")
    print("VERIFY OK — all 4 image_* collections present" if not dry else "DRY RUN — no changes")


if __name__ == "__main__":
    main()
