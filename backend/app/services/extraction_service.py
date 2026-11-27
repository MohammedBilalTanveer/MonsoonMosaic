"""Deterministic, local incident extraction. No network calls, no LLM.

The output is a *suggestion*: every field can be corrected by the user, and the confidence
value is a review aid derived from keyword matches, not a model probability.
"""
from __future__ import annotations

import re
import unicodedata
from collections.abc import Mapping
from dataclasses import dataclass, field
from functools import lru_cache

from app.services import keywords as kw

EXTRACTION_METHOD = "local_rules"

SEVERITY_SCALE = {
    1: "small puddle or minor slow drainage",
    2: "noticeable standing water, passage still clear",
    3: "road or footpath partially obstructed",
    4: "significant overflow or difficult passage",
    5: "severe obstruction or reported danger to people/property",
}


@dataclass
class LocationSuggestion:
    label: str
    node_id: str | None = None
    x: float | None = None
    y: float | None = None
    confidence: float = 0.0
    source: str = "phrase"  # "phrase" (text only) | "demo_landmark" (matched synthetic gazetteer)


@dataclass
class ExtractionResult:
    normalized_text: str
    category: str
    severity: int
    symptoms: list[str]
    language: str
    method: str = EXTRACTION_METHOD
    confidence: float = 0.1
    location_phrase: str | None = None
    location_suggestion: LocationSuggestion | None = None
    needs_confirmation: list[str] = field(default_factory=list)
    notes: list[str] = field(default_factory=list)


def normalize_text(text: str) -> str:
    """Case-fold, NFC-normalise, turn punctuation/symbols into spaces and collapse whitespace.

    Combining marks (Indic matras) are preserved, so Hindi/Kannada words stay intact.
    """
    folded = unicodedata.normalize("NFC", text).casefold()
    cleaned = "".join(
        " " if unicodedata.category(ch)[0] in ("P", "S") else ch for ch in folded
    )
    return re.sub(r"\s+", " ", cleaned).strip()


@lru_cache(maxsize=1)
def _compiled() -> dict[str, list[re.Pattern[str]]]:
    return {
        symptom: [re.compile(r"(?<![a-z])(?:" + p + ")") for p in patterns]
        for symptom, patterns in kw.SYMPTOM_PATTERNS.items()
    }


@lru_cache(maxsize=1)
def _minor() -> list[re.Pattern[str]]:
    return [re.compile(r"(?<![a-z])" + p) for p in kw.MINOR_PATTERNS]


@lru_cache(maxsize=1)
def _location_re() -> re.Pattern[str]:
    return re.compile(
        rf"(?<![a-z])(?:{kw.LOCATION_PREPOSITIONS}) (?:the |a |an |my |our )?"
        rf"((?:(?!(?:{kw.LOCATION_STOP_WORDS})(?: |$))[^\s]+ ?){{1,4}})"
    )


def detect_symptoms(normalized: str) -> list[str]:
    found = [
        symptom
        for symptom, patterns in _compiled().items()
        if any(p.search(normalized) for p in patterns)
    ]
    return found


def suggest_category(symptoms: list[str]) -> str:
    for category, symptom in kw.CATEGORY_RULES:
        if symptom in symptoms:
            return category
    return "other"


def suggest_severity(normalized: str, symptoms: list[str]) -> tuple[int, list[str]]:
    """Transparent point system. Returns (severity 1-5, reasons)."""
    s = set(symptoms)
    reasons: list[str] = []
    if not (s & kw.DRAINAGE_SYMPTOMS):
        return 2, ["No drainage symptom recognised; default severity 2"]
    level = 1
    if "standing_water" in s:
        level = 2
        reasons.append("standing water -> 2")
    if "slow_drainage" in s and level == 1:
        reasons.append("slow drainage only -> 1")
    if "blocked_drain" in s:
        level = max(level, 2) + (1 if "standing_water" in s or "road_flooded" in s else 0)
        reasons.append("blocked drain adds weight")
    if "road_flooded" in s:
        level = max(level, 3)
        reasons.append("road/footpath flooded -> at least 3")
    if "overflowing_inlet" in s:
        level = max(level, 3)
        reasons.append("overflowing inlet -> at least 3")
        if "repeated" in s or "road_flooded" in s:
            level = max(level, 4)
            reasons.append("overflow that is repeated or floods the road -> 4")
    if "unsafe_passage" in s:
        level += 1
        reasons.append("unsafe or difficult passage -> +1")
        if re.search(r"danger|hazard|slipp|fell", normalized):
            level = max(level, 5)
            reasons.append("danger/injury wording -> 5")
    if any(p.search(normalized) for p in _minor()):
        level = min(level, 2)
        reasons.append("minor wording (e.g. 'small puddle') caps severity at 2")
    return max(1, min(5, level)), reasons


def extract_location_phrase(normalized: str) -> str | None:
    match = _location_re().search(normalized)
    if not match:
        return None
    phrase = match.group(1).strip()
    return phrase or None


def match_landmark(
    text: str, nodes: Mapping[str, tuple[float, float, str]] | None
) -> LocationSuggestion | None:
    """Match text against the synthetic demo gazetteer. ``nodes``: id -> (x, y, label)."""
    if not nodes:
        return None
    best: tuple[int, str] | None = None
    for alias, node_id in kw.LANDMARK_ALIASES.items():
        if node_id in nodes and alias in text and (best is None or len(alias) > best[0]):
            best = (len(alias), alias)
    if best is None:
        return None
    node_id = kw.LANDMARK_ALIASES[best[1]]
    x, y, label = nodes[node_id]
    return LocationSuggestion(
        label=label, node_id=node_id, x=x, y=y, confidence=0.55, source="demo_landmark"
    )


def extract_report(
    raw_transcript: str,
    language: str = "en-IN",
    location_hint: str | None = None,
    nodes: Mapping[str, tuple[float, float, str]] | None = None,
) -> ExtractionResult:
    """Run the local rules. Unknown text yields category ``other`` and a needs-review result."""
    normalized = normalize_text(raw_transcript or "")
    symptoms = detect_symptoms(normalized)
    category = suggest_category(symptoms)
    severity, reasons = suggest_severity(normalized, symptoms)

    phrase = normalize_text(location_hint) if location_hint else extract_location_phrase(normalized)
    suggestion: LocationSuggestion | None = None
    if phrase or normalized:
        suggestion = match_landmark((phrase or "") + " | " + normalized, nodes)
        if suggestion is None and phrase:
            suggestion = LocationSuggestion(label=phrase, confidence=0.3, source="phrase")

    drainage = [s for s in symptoms if s in kw.DRAINAGE_SYMPTOMS]
    confidence = 0.1
    if category != "other":
        confidence = 0.35 + min(0.3, 0.1 * (len(drainage) - 1)) + 0.1
    if phrase:
        confidence += 0.1
    if suggestion and suggestion.source == "demo_landmark":
        confidence += 0.1
    confidence = round(max(0.05, min(0.95, confidence)), 2)

    needs: list[str] = ["severity"]
    notes = list(reasons)
    if category == "other":
        needs.append("category")
        notes.append("No drainage keywords recognised; please choose the category manually.")
    elif confidence < 0.5:
        needs.append("category")
    if suggestion is None or suggestion.x is None:
        needs.append("location")
        notes.append("No usable location: give a landmark or pick a point on the demo map.")
    if not normalized:
        notes.append("Empty transcript.")

    return ExtractionResult(
        normalized_text=normalized,
        category=category,
        severity=severity,
        symptoms=symptoms,
        language=language,
        confidence=confidence,
        location_phrase=phrase,
        location_suggestion=suggestion,
        needs_confirmation=needs,
        notes=notes,
    )
