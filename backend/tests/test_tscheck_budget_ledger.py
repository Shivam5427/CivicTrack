"""Full complaint lifecycle across citizen, admin, official roles."""
import re

import pytest

SAN_DEPT_ID = "4628207b-8bc5-433a-942d-456b0228af50"


def test_full_complaint_lifecycle(auth_client, tokens):
    citizen = auth_client(tokens["citizen"])
    admin = auth_client(tokens["admin"])
    official = auth_client(tokens["official"])

    # 1. citizen creates complaint -> auto complaint_code + AI priority
    created = citizen.post("/complaints", json={
        "title": "TEST_ lifecycle garbage complaint",
        "description": "TEST_ Garbage has not been collected for five days near the market.",
        "category": "Garbage/Waste Management",
        "location_name": "TEST_ Market Road",
        "latitude": 30.74,
        "longitude": 76.78,
    })
    assert created.status_code in (200, 201), created.text
    complaint = created.json()
    complaint_id = complaint["id"]
    assert re.match(r"^CT-\d{4}-[0-9A-Za-z]+$", complaint["complaint_code"]), complaint
    assert complaint.get("priority"), complaint
    assert complaint.get("priority_source") == "ai", complaint
    assert complaint["status"] == "submitted"

    # 2. admin assigns -> status assigned
    assign = admin.post(f"/complaints/{complaint_id}/assign", json={"department_id": SAN_DEPT_ID})
    assert assign.status_code in (200, 201), assign.text
    after_assign = admin.get(f"/complaints/{complaint_id}")
    assert after_assign.status_code == 200
    assert after_assign.json()["status"] == "assigned", after_assign.text
    history_after_assign = len(after_assign.json().get("history", []))

    # 3. official moves assigned -> in_progress
    r1 = official.post(f"/complaints/{complaint_id}/status", json={"status": "in_progress"})
    assert r1.status_code in (200, 201), r1.text
    mid = official.get(f"/complaints/{complaint_id}")
    assert mid.json()["status"] == "in_progress"

    # 4. resolved requires resolution_note else 422
    bad_resolve = official.post(f"/complaints/{complaint_id}/status", json={"status": "resolved"})
    assert bad_resolve.status_code == 422, f"expected 422 without resolution_note, got {bad_resolve.status_code}: {bad_resolve.text}"

    good_resolve = official.post(f"/complaints/{complaint_id}/status", json={
        "status": "resolved", "resolution_note": "TEST_ cleaned up and collected garbage"
    })
    assert good_resolve.status_code in (200, 201), good_resolve.text
    resolved = official.get(f"/complaints/{complaint_id}")
    assert resolved.json()["status"] == "resolved"
    history_after_resolve = len(resolved.json().get("history", []))
    assert history_after_resolve > history_after_assign, "history should grow each step"

    # 5. owner verifies not_resolved -> back to in_progress
    verify = citizen.post(f"/complaints/{complaint_id}/verify", json={"verdict": "not_resolved"})
    assert verify.status_code in (200, 201), verify.text
    final = citizen.get(f"/complaints/{complaint_id}")
    assert final.json()["status"] == "in_progress", final.text
    assert len(final.json().get("history", [])) > history_after_resolve
