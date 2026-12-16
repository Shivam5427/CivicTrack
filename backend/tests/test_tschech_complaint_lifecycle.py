"""Explainable AI alerts: delay, budget_anomaly, recurring — each with an explanation."""


def test_ai_alerts_each_type_has_explanation(client):
    r = client.get("/ai/alerts")
    assert r.status_code == 200, r.text
    alerts = r.json()
    items = alerts.get("alerts") if isinstance(alerts, dict) else alerts
    assert isinstance(items, list) and items, f"expected non-empty alert list: {alerts}"

    types_seen = {a.get("type") or a.get("alert_type") for a in items}
    for expected_type in ("delay", "budget_anomaly", "recurring"):
        assert expected_type in types_seen, f"missing alert type {expected_type} in {types_seen}"

    for a in items:
        explanation = a.get("explanation") or a.get("reason")
        assert explanation and isinstance(explanation, str) and len(explanation) > 5, f"alert missing explanation: {a}"
