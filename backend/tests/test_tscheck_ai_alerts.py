"""Budget transparency with append-only ledger history."""

ROADS_PROJECT_ID = "b9565ba4-de92-41eb-836d-a8c67985ce71"


def test_budget_revision_appends_row_old_row_kept(auth_client, tokens):
    admin = auth_client(tokens["admin"])

    before = admin.get(f"/projects/{ROADS_PROJECT_ID}")
    assert before.status_code == 200, before.text
    before_budgets = before.json().get("budgets", [])
    before_count = len(before_budgets)
    sanctioned_rows_before = [b for b in before_budgets if b["budget_type"] == "sanctioned"]
    assert sanctioned_rows_before, "expected a pre-existing sanctioned row"

    new_amount = 60123456.0
    r = admin.post(f"/projects/{ROADS_PROJECT_ID}/budgets", json={
        "budget_type": "revised", "amount": new_amount, "notes": "TEST_ revision for ledger check"
    })
    assert r.status_code in (200, 201), r.text

    after = admin.get(f"/projects/{ROADS_PROJECT_ID}")
    after_budgets = after.json().get("budgets", [])
    assert len(after_budgets) == before_count + 1, "a new row should be appended, not replacing old rows"

    sanctioned_rows_after = [b for b in after_budgets if b["budget_type"] == "sanctioned"]
    assert len(sanctioned_rows_after) == len(sanctioned_rows_before), "old sanctioned row must still be present"

    revised_rows = [b for b in after_budgets if b["budget_type"] == "revised" and abs(b["amount"] - new_amount) < 0.01]
    assert revised_rows, f"new revised row with amount {new_amount} not found in ledger: {after_budgets}"


def test_public_budgets_page_data_flags_expenditure_unaudited(client):
    """Public GET /projects reports reported_expenditure; the UI labels this as not audited
    (checked by browser check `budgets-page-shows-unaudited-label`); confirm the field is exposed."""
    r = client.get(f"/projects/{ROADS_PROJECT_ID}")
    assert r.status_code == 200, r.text
    body = r.json()
    assert "reported_expenditure" in body, body
