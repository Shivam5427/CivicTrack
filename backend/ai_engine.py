"""AI/ML engine - explainable by design.

Honesty policy (per the brief): the category classifier is TF-IDF +
LogisticRegression trained on a small demo corpus; when its confidence is below
the floor, it falls back to transparent keyword rules and SAYS SO. Every
function returns the reasons/signals used, so every alert can answer
"why was this generated?". Nothing here accuses anyone of fraud - budget flags
are statistical anomalies for human review.
"""

import math
import uuid
from collections import defaultdict
from datetime import date

import numpy as np

try:
    from sklearn.feature_extraction.text import TfidfVectorizer
    from sklearn.linear_model import LogisticRegression

    SKLEARN_AVAILABLE = True
except ImportError:  # pragma: no cover
    SKLEARN_AVAILABLE = False

CATEGORIES = [
    "Road/Pothole",
    "Drainage",
    "Garbage/Waste Management",
    "Streetlight",
    "Water Supply",
    "Public Property Damage",
    "Other",
]

# category -> (department code, default priority when no hazard keywords fire)
CATEGORY_DEPARTMENT = {
    "Road/Pothole": "MC-ROAD",
    "Drainage": "MC-WATER",
    "Garbage/Waste Management": "MC-SAN",
    "Streetlight": "MC-ELEC",
    "Water Supply": "MC-WATER",
    "Public Property Damage": "PWD",
    "Other": None,
}
CATEGORY_DEFAULT_PRIORITY = {
    "Road/Pothole": "medium",
    "Drainage": "high",
    "Garbage/Waste Management": "medium",
    "Streetlight": "medium",
    "Water Supply": "high",
    "Public Property Damage": "medium",
    "Other": "low",
}

CRITICAL_KEYWORDS = [
    "open manhole", "sewage overflow", "sewer overflow", "contaminated water",
    "live wire", "electrocution", "collapsed", "sinkhole", "dengue", "malaria",
    "accident", "injured", "fire", "toxic", "dangerous", "no water for",
    "raw sewage", "health hazard", "unsafe for children",
]
HIGH_KEYWORDS = [
    "waterlogging", "water logged", "blocked drain", "choked drain", "broken streetlight",
    "not collected", "garbage not", "overflowing bin", "leak", "pothole", "unsafe",
    "mosquito", "stink", "flood", "broken pipe", "pipeline burst", "sparking",
    "fallen tree", "damaged footpath", "manhole cover missing",
]

# Small, clearly-labelled demo corpus used to train the TF-IDF + LogisticRegression
# classifier. With more real labelled data, swap this list for a dataset table and
# retrain - the interface stays the same.
TRAINING_DATA = [
    ("huge pothole on the main road near the bus stop two wheelers are skidding", "Road/Pothole"),
    ("road surface caved in after the rain deep crater in the middle of the road", "Road/Pothole"),
    ("entire stretch is full of potholes vehicles are getting damaged daily", "Road/Pothole"),
    ("broken road divider damaged speed breaker missing bitumen resurfacing needed", "Road/Pothole"),
    ("footpath tiles broken pedestrians forced onto the carriageway near the market", "Road/Pothole"),
    ("road digging left unfilled for weeks uneven tar patch near the school", "Road/Pothole"),
    ("drain water overflowing on the street for three days foul smell in the lane", "Drainage"),
    ("choked drain waterlogging every time it rains water enters shops", "Drainage"),
    ("blocked sewer line dirty water backing up into the bathroom", "Drainage"),
    ("storm water drain cover broken open drain unattended near the market road", "Drainage"),
    ("stagnant water accumulated rainwater no slope towards drain mosquito breeding", "Drainage"),
    ("drainage water mixed with drinking water pipeline leaking sewage smell", "Drainage"),
    ("garbage has not been collected for five days near the market", "Garbage/Waste Management"),
    ("overflowing dustbin waste scattered on the road stray cattle spreading trash", "Garbage/Waste Management"),
    ("no door to door waste collection this week stinking garbage heap in the colony", "Garbage/Waste Management"),
    ("construction debris dumped on the roadside nobody is lifting the malba", "Garbage/Waste Management"),
    ("plastic bags and litter around the park dustbin not emptied for days", "Garbage/Waste Management"),
    ("dead animal lying on the street needs immediate carcass lifting", "Garbage/Waste Management"),
    ("streetlight not working for a week entire stretch is dark at night", "Streetlight"),
    ("broken streetlight pole leaning dangerously wires exposed", "Streetlight"),
    ("lights are off in the park after dusk women feel unsafe walking back", "Streetlight"),
    ("half the sodium vapour lights are dead on the main road junction", "Streetlight"),
    ("new led streetlights required this lane has no lighting at all", "Streetlight"),
    ("street light flickering continuously cable sparking near the pole", "Streetlight"),
    ("no water supply for three days in our area tankers not arriving", "Water Supply"),
    ("water pipeline burst main leakage wasting thousands of litres", "Water Supply"),
    ("turbid muddy water coming from the tap not fit for drinking", "Water Supply"),
    ("low water pressure on the top floor since the pipeline repair", "Water Supply"),
    ("contaminated water supply families suffering from stomach infection", "Water Supply"),
    ("public toilet broken door and taps not cleaned for a week", "Public Property Damage"),
    ("bus queue shelter glass panel shattered seats damaged", "Public Property Damage"),
    ("vandalised notice board and broken bench in the community park", "Public Property Damage"),
    ("boundary wall of the government school damaged risk of collapse", "Public Property Damage"),
    ("damaged manhole cover on the footpath open to traffic", "Public Property Damage"),
    ("railings of the pedestrian bridge broken loose panels", "Public Property Damage"),
    ("stray dog menace in our sector several bite cases reported", "Other"),
    ("encroachment on the footpath by vendors blocking pedestrian movement", "Other"),
    ("noise from the generator set after permissible hours", "Other"),
    ("tree branches touching electric lines need pruning", "Other"),
    ("unauthorised parking blocking the emergency lane of the hospital", "Other"),
    ("pothole and garbage near the school gate children at risk", "Road/Pothole"),
]

CONFIDENCE_FLOOR = 0.35


class _Classifier:
    """Lazy, cached TF-IDF (word 1-2 grams) + LogisticRegression over the demo corpus."""

    def __init__(self) -> None:
        self.ready = False
        self.error: str | None = None

    def train(self) -> None:
        if not SKLEARN_AVAILABLE:
            self.error = "scikit-learn not installed - using keyword rules only"
            return
        texts = [t for t, _ in TRAINING_DATA]
        labels = [c for _, c in TRAINING_DATA]
        self.vectorizer = TfidfVectorizer(ngram_range=(1, 2), min_df=1, sublinear_tf=True)
        X = self.vectorizer.fit_transform(texts)
        self.clf = LogisticRegression(max_iter=1000, C=6.0)
        self.clf.fit(X, labels)
        self.ready = True

    def predict(self, text: str) -> dict:
        if not self.ready:
            self.train()
        X = self.vectorizer.transform([text])
        proba = self.clf.predict_proba(X)[0]
        idx = int(np.argmax(proba))
        category = self.clf.classes_[idx]
        confidence = float(proba[idx])
        # Top contributing terms for the predicted class (coef * tf-idf weight) - the explainability payload.
        feature_names = self.vectorizer.get_feature_names_out()
        class_row = list(self.clf.classes_).index(category)
        contributions = self.clf.coef_[class_row]
        row_indices = X.nonzero()[1]
        terms = sorted(
            ((float(contributions[i] * X[0, i]), feature_names[i]) for i in row_indices),
            reverse=True,
        )[:3]
        return {
            "category": category,
            "confidence": round(confidence, 3),
            "top_terms": [t for s, t in terms if s > 0],
        }


_classifier: _Classifier | None = None


def get_classifier() -> _Classifier:
    global _classifier
    if _classifier is None:
        _classifier = _Classifier()
        try:
            _classifier.train()
        except Exception as exc:  # never take the API down for the classifier
            _classifier.ready = False
            _classifier.error = str(exc)
    return _classifier


def suggest_priority(text: str, category: str) -> tuple[str, list[str]]:
    """Transparent rule engine: hazard keywords first, then the category default."""
    t = (text or "").lower()
    crit = [k for k in CRITICAL_KEYWORDS if k in t]
    if crit:
        return "critical", [f"hazard keywords matched: {', '.join(crit)}"]
    high = [k for k in HIGH_KEYWORDS if k in t]
    base = CATEGORY_DEFAULT_PRIORITY.get(category, "medium")
    if high:
        return "high", [
            f"risk keywords matched: {', '.join(high)}",
            f"category baseline ({category}) is {base}; escalated by keywords",
        ]
    return base, [f"no hazard keywords; category default for {category} is {base}"]


def classify_complaint(text: str) -> dict:
    """Category + priority suggestion with a full explanation payload."""
    text = (text or "").strip()
    cl = get_classifier()
    method = "ml_tfidf_logreg"
    matched: list[str] = []
    category = "Other"
    confidence = 0.0
    top_terms: list[str] = []
    fallback_reason = None

    t = text.lower()
    best_cat, best_hits = None, []
    for cat, kws in CATEGORY_KEYWORDS.items():
        hits = [k for k in kws if k in t]
        if len(hits) > len(best_hits):
            best_cat, best_hits = cat, hits
    matched = best_hits

    if cl.ready:
        pred = cl.predict(text)
        category, confidence, top_terms = pred["category"], pred["confidence"], pred["top_terms"]
        if confidence < CONFIDENCE_FLOOR and best_cat:
            method = "keyword_rules_fallback"
            category = best_cat
            fallback_reason = (
                f"model confidence {confidence:.2f} below floor {CONFIDENCE_FLOOR}; "
                f"matched keywords {', '.join(best_hits)}"
            )
        elif confidence < CONFIDENCE_FLOOR:
            method = "keyword_rules_fallback"
            category = "Other"
            fallback_reason = f"model confidence {confidence:.2f} below floor {CONFIDENCE_FLOOR}; no keyword match either"
    elif best_cat:
        method = "keyword_rules"
        category = best_cat
        fallback_reason = "classifier unavailable; keyword rules used"
    else:
        method = "keyword_rules"
        fallback_reason = "classifier unavailable; no keyword match; defaulting to Other"

    priority, reasons = suggest_priority(text, category)
    dept_code = CATEGORY_DEPARTMENT.get(category)
    return {
        "category": category,
        "confidence": confidence,
        "method": method,
        "top_terms": top_terms,
        "matched_keywords": matched,
        "fallback_reason": fallback_reason,
        "suggested_department_code": dept_code,
        "suggested_priority": priority,
        "priority_reasons": reasons,
    }


CATEGORY_KEYWORDS = {
    "Road/Pothole": ["pothole", "road", "crater", "divider", "speed breaker", "footpath", "bitumen", "tar"],
    "Drainage": ["drain", "sewer", "waterlog", "stagnant", "overflow", "manhole", "choke"],
    "Garbage/Waste Management": ["garbage", "waste", "dustbin", "trash", "debris", "malba", "carcass", "litter"],
    "Streetlight": ["streetlight", "street light", "light", "led", "dark", "lamp"],
    "Water Supply": ["water supply", "pipeline", "tap", "tanker", "pressure", "muddy water", "drinking water"],
    "Public Property Damage": ["public property", "toilet", "bus queue shelter", "bench", "vandalis", "boundary wall", "railings", "manhole cover"],
}


def _haversine_m(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    r = 6371000.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.asin(math.sqrt(a))


def detect_delayed_projects(projects: list[dict]) -> list[dict]:
    """Flag projects where elapsed time implies more progress than reported, or the
    deadline has passed. Every alert carries the numbers that triggered it."""
    today = date.today()
    alerts = []
    for p in projects:
        if p.get("status") not in ("approved", "in_progress", "delayed", "in progress"):
            continue
        start, expected = p.get("start_date"), p.get("expected_end_date")
        if not start or not expected:
            continue
        total_days = (expected - start).days
        if total_days <= 0:
            continue
        elapsed = (today - start).days
        expected_progress = max(0.0, min(100.0, elapsed / total_days * 100.0))
        progress = float(p.get("progress") or 0)
        gap = expected_progress - progress
        overdue_days = (today - expected).days
        if overdue_days <= 0 and gap < 20:
            continue
        if overdue_days > 30 or gap >= 45:
            severity = "critical"
        elif overdue_days > 0 or gap >= 30:
            severity = "high"
        else:
            severity = "medium"
        parts = []
        if overdue_days > 0:
            parts.append(f"expected completion date passed {overdue_days} days ago")
        parts.append(
            f"elapsed {max(elapsed, 0)}/{total_days} days implies ~{expected_progress:.0f}% progress "
            f"but reported progress is {progress:.0f}%"
        )
        alerts.append({
            "id": f"delay-{p['id']}",
            "alert_type": "delay",
            "severity": severity,
            "title": f"Possible delay: {p['name']}",
            "description": "Timeline vs reported progress mismatch - needs review.",
            "explanation": "; ".join(parts) + ".",
            "reference_type": "project",
            "reference_id": p["id"],
            "reference_label": p["name"],
        })
    return alerts


def detect_budget_anomalies(projects: list[dict]) -> list[dict]:
    """Statistical flags on expenditure patterns - for human review, never accusations."""
    alerts = []
    utils: list[float] = []
    for p in projects:
        budget = float(p.get("revised_budget") or p.get("sanctioned_budget") or 0)
        spend = float(p.get("reported_expenditure") or 0)
        if budget > 0:
            utils.append(spend / budget)
    mean = float(np.mean(utils)) if utils else 0.0
    std = float(np.std(utils)) if len(utils) > 1 else 0.0

    for p in projects:
        budget = float(p.get("revised_budget") or p.get("sanctioned_budget") or 0)
        sanctioned = float(p.get("sanctioned_budget") or 0)
        revised = p.get("revised_budget")
        spend = float(p.get("reported_expenditure") or 0)
        progress = float(p.get("progress") or 0)
        util = spend / budget if budget > 0 else 0.0
        reasons: list[str] = []
        if budget <= 0 and spend > 0:
            reasons.append("expenditure recorded with no sanctioned/revised budget on file")
        else:
            if util > 1.0:
                reasons.append(f"reported expenditure exceeds the current budget ({util * 100:.0f}% utilised)")
            if util >= 0.85 and progress < 50:
                reasons.append(
                    f"high spend ({util * 100:.0f}% of budget) against only {progress:.0f}% physical progress"
                )
        if revised and sanctioned > 0 and float(revised) >= 1.25 * sanctioned:
            reasons.append(
                f"revised budget is {float(revised) / sanctioned * 100 - 100:.0f}% above the originally sanctioned amount"
            )
        if std > 0 and budget > 0:
            z = (util - mean) / std
            if abs(z) >= 2:
                reasons.append(
                    f"budget utilisation is a statistical outlier (z-score {z:+.1f} vs other projects)"
                )
        if not reasons:
            continue
        severity = "high" if util > 1.0 or any("outlier" in r for r in reasons) else "medium"
        alerts.append({
            "id": f"budget-{p['id']}",
            "alert_type": "budget_anomaly",
            "severity": severity,
            "title": f"Budget pattern flagged: {p['name']}",
            "description": "Statistical anomaly in recorded budget/expenditure - requires human review.",
            "explanation": " ".join(reasons) + ". Figures are administrator-entered reported values, not audited.",
            "reference_type": "project",
            "reference_id": p["id"],
            "reference_label": p["name"],
        })
    return alerts


def detect_recurring_complaints(
    complaints: list[dict], radius_m: float = 500.0, min_count: int = 3
) -> list[dict]:
    """Cluster same-category complaints within `radius_m` (union-find over pairwise
    haversine distances) and flag hotspots with >= min_count complaints."""
    by_cat: dict[str, list[dict]] = defaultdict(list)
    for c in complaints:
        if c.get("status") != "rejected" and c.get("latitude") is not None:
            by_cat[c.get("category", "Other")].append(c)

    alerts = []
    for category, items in by_cat.items():
        n = len(items)
        parent = list(range(n))

        def find(i: int) -> int:
            while parent[i] != i:
                parent[i] = parent[parent[i]]
                i = parent[i]
            return i

        for i in range(n):
            for j in range(i + 1, n):
                if _haversine_m(
                    items[i]["latitude"], items[i]["longitude"],
                    items[j]["latitude"], items[j]["longitude"],
                ) <= radius_m:
                    parent[find(i)] = find(j)

        clusters: dict[int, list[int]] = defaultdict(list)
        for i in range(n):
            clusters[find(i)].append(i)

        for members in clusters.values():
            if len(members) < min_count:
                continue
            pts = [items[i] for i in members]
            lat = sum(p["latitude"] for p in pts) / len(pts)
            lon = sum(p["longitude"] for p in pts) / len(pts)
            locations = sorted({p.get("location_name", "") for p in pts if p.get("location_name")})
            ids = [p["id"] for p in pts]
            dates = sorted(str(p.get("created_at", "")) for p in pts)
            alerts.append({
                "id": f"recurring-{uuid.uuid5(uuid.NAMESPACE_URL, ','.join(sorted(ids)))}",
                "alert_type": "recurring",
                "severity": "high" if len(members) >= 5 else "medium",
                "title": f"Recurring {category} complaints within ~{int(radius_m)}m",
                "description": f"{len(members)} complaints of the same category cluster around one location - possible structural failure.",
                "explanation": (
                    f"{len(members)} '{category}' complaints cluster within a {int(radius_m)}m radius "
                    f"(centroid {lat:.5f}, {lon:.5f}); reported near: {', '.join(locations[:4])}; "
                    f"first: {dates[0][:10]}, latest: {dates[-1][:10]}. Repeated complaints in one spot "
                    "usually indicate an unfixed root cause rather than isolated incidents."
                ),
                "reference_type": "complaint_cluster",
                "reference_id": ids[0],
                "reference_label": f"{len(members)} complaints",
                "reference_ids": ids,
            })
    return alerts


def generate_alerts(projects: list[dict], complaints: list[dict]) -> list[dict]:
    alerts = detect_delayed_projects(projects) + detect_budget_anomalies(projects)
    alerts += detect_recurring_complaints(complaints)
    order = {"critical": 0, "high": 1, "medium": 2, "low": 3}
    return sorted(alerts, key=lambda a: order.get(a["severity"], 9))


MODEL_INFO = {
    "classifier": {
        "type": "TF-IDF (word 1-2 grams) + Logistic Regression",
        "trained_on": f"{len(TRAINING_DATA)} labelled demo sentences across {len(CATEGORIES)} categories",
        "confidence_floor": CONFIDENCE_FLOOR,
        "fallback": "Transparent keyword rules below the confidence floor (the method field says which was used).",
        "caveat": "Trained on a small demo corpus - treat suggestions as aids, not accurate production models. Swap in real labelled data to retrain.",
    },
    "priority": {"type": "Rule engine (hazard keywords -> category default)", "config": "CRITICAL_KEYWORDS / HIGH_KEYWORDS / CATEGORY_DEFAULT_PRIORITY in backend/ai_engine.py"},
    "delay": {"type": "Timeline arithmetic: implied progress vs reported progress, overdue days"},
    "budget": {"type": "Thresholds + z-score outlier detection over project utilisation (numpy)"},
    "recurring": {"type": "Union-find spatial clustering (haversine, 500m) per complaint category"},
}
