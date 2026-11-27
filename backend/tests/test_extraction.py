from app.schemas.report import ReportCreate
from app.services import extraction_service as ex
from app.services.keywords import LANDMARK_ALIASES

NODES = {"J-02": (330.0, 880.0, "Bus Stop Inlet"), "J-01": (160.0, 820.0, "Market Gate Inlet")}


def test_waterlogging_phrase_maps_to_waterlogging():
    r = ex.extract_report(
        "There is water collecting near the bus stop after the rain, and the drain is barely taking water."
    )
    assert r.category == "waterlogging"
    assert {"standing_water", "slow_drainage", "after_rain"} <= set(r.symptoms)
    assert r.confidence >= 0.5


def test_overflow_phrase_maps_to_overflow():
    r = ex.extract_report("The stormwater inlet outside the market is overflowing again.")
    assert r.category == "overflow"
    assert "overflowing_inlet" in r.symptoms and "repeated" in r.symptoms
    assert r.severity >= 4  # repeated overflow


def test_blocked_inlet_phrase():
    r = ex.extract_report("The drain by the temple is completely blocked with plastic.")
    assert r.category == "blocked_inlet"


def test_water_standing_since_morning():
    r = ex.extract_report("Water has been standing near the school road since this morning.")
    assert r.category == "waterlogging"
    assert "repeated" in r.symptoms


def test_empty_text_is_safe_and_needs_review():
    r = ex.extract_report("")
    assert r.category == "other" and r.severity == 2
    assert "category" in r.needs_confirmation and "location" in r.needs_confirmation
    assert r.confidence < 0.3


def test_unsupported_text_returns_other_and_preserves_transcript():
    text = "Das Auto ist blau und die Sonne scheint."
    r = ex.extract_report(text, language="de-DE")
    assert r.category == "other"
    assert "category" in r.needs_confirmation
    assert r.language == "de-DE"


def test_train_is_not_rain():
    assert "after_rain" not in ex.extract_report("The train station is closed").symptoms


def test_hindi_and_kannada_are_recognised_and_text_preserved():
    hi = "बारिश के बाद बस स्टॉप के पास पानी भर गया है और नाली धीरे चल रही है"
    r = ex.extract_report(hi, "hi-IN")
    assert r.category == "waterlogging" and "slow_drainage" in r.symptoms
    assert "पानी भर" in r.normalized_text  # combining marks survive normalisation
    kn = "ಮಳೆಯ ನಂತರ ರಸ್ತೆಯಲ್ಲಿ ನೀರು ನಿಂತಿದೆ, ಚರಂಡಿ ಕಟ್ಟಿಕೊಂಡಿದೆ"
    assert ex.extract_report(kn, "kn-IN").category == "blocked_inlet"


def test_severity_is_transparent_and_bounded():
    low, _ = ex.suggest_severity("small puddle near the gate", ["standing_water"])
    high, reasons = ex.suggest_severity(
        "overflowing again and it is dangerous", ["overflowing_inlet", "repeated", "unsafe_passage"]
    )
    assert low <= 2 and high == 5 and reasons
    assert 1 <= ex.suggest_severity("", [])[0] <= 5


def test_location_phrase_and_landmark_suggestion():
    r = ex.extract_report("Water collecting near the bus stop after the rain", nodes=NODES)
    assert r.location_phrase == "bus stop"
    assert r.location_suggestion and r.location_suggestion.node_id == "J-02"
    assert r.location_suggestion.source == "demo_landmark"  # suggestion only, user confirms


def test_unknown_landmark_has_no_coordinates():
    r = ex.extract_report("Water collecting near the old banyan tree", nodes=NODES)
    assert r.location_suggestion and r.location_suggestion.x is None
    assert "location" in r.needs_confirmation


def test_every_alias_targets_a_plausible_node_id():
    assert all(v.startswith("J-") for v in LANDMARK_ALIASES.values())


def test_user_confirmed_fields_override_suggestions(client):
    payload = ReportCreate(
        raw_transcript="Water collecting near the bus stop after the rain",
        category="blocked_inlet", severity=5, symptoms=["blocked_drain"],
        location_label="Bus stop", x=330, y=880, location_source="map_selection",
    )
    resp = client.post("/api/reports", json=payload.model_dump())
    assert resp.status_code == 201
    body = resp.json()
    assert body["category"] == "blocked_inlet" and body["severity"] == 5
    assert body["symptoms"] == ["blocked_drain"]
    assert body["extraction_method"] == "manual"  # user overrode the rules
