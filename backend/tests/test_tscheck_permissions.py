"""Role-based permission enforcement (server-side), per acceptance criterion.

Uses live tokens from /tmp/ct_tokens.json (regenerate via
`cd backend && python scripts_test_users.py`).
"""
import pytest


ROADS_PROJECT_ID = "b9565ba4-de92-41eb-836d-a8c67985ce71"  # MC-ROAD, not official's dept (MC-SAN)


@pytest.fixture
def citizen_complaint(auth_client, tokens):
    """citizen creates a TEST_ complaint it owns; cleanup not required (complaints have no delete endpoint)."""
    c = auth_client(tokens["citizen"])
    payload = {
        "title": "TEST_ permissions probe complaint",
        "description": "TEST_ Garbage has piled up near the market for several days and needs collection.",
        "category": "Garbage/Waste Management",
        "location_name": "TEST_ location",
        "latitude": 30.74,
        "longitude": 76.78,
    }
    r = c.post("/complaints", json=payload)
    assert r.status_code in (200, 201), r.text
    return r.json()


def test_citizen_cannot_edit_other_citizens_complaint(auth_client, tokens, citizen_complaint):
    other = auth_client(tokens["citizen2"])
    r = other.patch(f"/complaints/{citizen_complaint['id']}", json={"title": "TEST_ hijacked title"})
    assert r.status_code == 403, f"expected 403, got {r.status_code}: {r.text}"


def test_citizen_cannot_post_project_budget(auth_client, tokens):
    c = auth_client(tokens["citizen"])
    r = c.post(f"/projects/{ROADS_PROJECT_ID}/budgets", json={"amount": 1000, "budget_type": "revised"})
    assert r.status_code == 403, f"expected 403, got {r.status_code}: {r.text}"


def test_citizen_cannot_create_project(auth_client, tokens):
    c = auth_client(tokens["citizen"])
    r = c.post("/projects", json={
        "name": "TEST_ citizen-created project (should be rejected)",
        "category": "Road/Pothole",
        "location_name": "TEST_",
        "latitude": 30.7,
        "longitude": 76.7,
        "department_id": "8f904db5-567a-40cc-bd27-b136480279ab",
        "sanctioned_budget": 1000,
    })
    assert r.status_code == 403, f"expected 403, got {r.status_code}: {r.text}"


def test_citizen_cannot_promote_self_to_admin(auth_client, tokens):
    c = auth_client(tokens["citizen"])
    me = c.get("/users/me")
    assert me.status_code == 200, me.text
    own_id = me.json()["user_id"]
    r = c.patch(f"/users/{own_id}", json={"role": "admin"})
    assert r.status_code == 403, f"expected 403, got {r.status_code}: {r.text}"


def test_citizen_cannot_list_users(auth_client, tokens):
    c = auth_client(tokens["citizen"])
    r = c.get("/users")
    assert r.status_code == 403, f"expected 403, got {r.status_code}: {r.text}"


def test_official_cannot_act_on_complaint_outside_department(auth_client, tokens):
    """Official is Sanitation (MC-SAN); acting on a complaint not assigned to/in their dept -> 403."""
    official = auth_client(tokens["official"])
    admin = auth_client(tokens["admin"])

    # create + have admin assign a complaint to a non-Sanitation department (Roads) via a Roads project context
    citizen = auth_client(tokens["citizen"])
    payload = {
        "title": "TEST_ pothole outside sanitation dept",
        "description": "TEST_ A large pothole has formed on the main road near sector 22 market.",
        "category": "Road/Pothole",
        "location_name": "TEST_ Sector 22",
        "latitude": 30.733,
        "longitude": 76.7735,
    }
    created = citizen.post("/complaints", json=payload)
    assert created.status_code in (200, 201), created.text
    complaint_id = created.json()["id"]

    # assign to Roads department (not official's MC-SAN)
    roads_dept_id = "8f904db5-567a-40cc-bd27-b136480279ab"
    assign = admin.post(f"/complaints/{complaint_id}/assign", json={"department_id": roads_dept_id})
    assert assign.status_code in (200, 201), assign.text

    r = official.post(f"/complaints/{complaint_id}/status", json={"status": "in_progress"})
    assert r.status_code == 403, f"expected 403, got {r.status_code}: {r.text}"


def test_official_cannot_skip_assigned_to_resolved(auth_client, tokens):
    """Official skipping assigned -> resolved directly (must go through in_progress) -> 403/422."""
    official = auth_client(tokens["official"])
    admin = auth_client(tokens["admin"])
    citizen = auth_client(tokens["citizen"])

    payload = {
        "title": "TEST_ garbage skip-status probe",
        "description": "TEST_ Garbage has not been collected for five days near the market.",
        "category": "Garbage/Waste Management",
        "location_name": "TEST_ Sector 15",
        "latitude": 30.74,
        "longitude": 76.77,
    }
    created = citizen.post("/complaints", json=payload)
    assert created.status_code in (200, 201), created.text
    complaint_id = created.json()["id"]

    san_dept_id = "4628207b-8bc5-433a-942d-456b0228af50"
    assign = admin.post(f"/complaints/{complaint_id}/assign", json={"department_id": san_dept_id})
    assert assign.status_code in (200, 201), assign.text

    r = official.post(f"/complaints/{complaint_id}/status", json={"status": "resolved", "resolution_note": "TEST_ done"})
    assert r.status_code in (403, 422), f"expected 403/422 skipping in_progress, got {r.status_code}: {r.text}"


def test_official_cannot_update_roads_project(auth_client, tokens):
    official = auth_client(tokens["official"])
    r = official.post(f"/projects/{ROADS_PROJECT_ID}/updates", json={"update_text": "TEST_ unauthorized update", "progress": 50})
    assert r.status_code == 403, f"expected 403, got {r.status_code}: {r.text}"


def test_no_token_on_users_me_returns_401(client):
    r = client.get("/users/me")
    assert r.status_code == 401, f"expected 401, got {r.status_code}: {r.text}"
