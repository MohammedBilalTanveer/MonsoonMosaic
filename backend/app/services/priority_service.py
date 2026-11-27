"""Step F: inspection priority.

Deliberately NOT the same as the evidence score: evidence says how well reports fit a common
pattern; priority also weighs severity, size, recency and catchment served. The rule is kept
here, visible and editable. Labels are prototype triage aids, not an official standard.
"""
from __future__ import annotations

from datetime import datetime

from app.schemas.analysis import PriorityFactor, PriorityResult

# (name, weight in points). Sum = 100.
WEIGHTS = {
    "severity": 35.0,
    "report_count": 20.0,
    "recency": 20.0,
    "evidence": 15.0,
    "catchment_served": 10.0,
}
RECENCY_HALF_LIFE_HOURS = 24.0
COUNT_SATURATION = 5  # reports at which the count factor reaches 1.0
CATCHMENT_SATURATION = 8  # upstream nodes at which the catchment factor reaches 1.0
LABEL_BANDS = [(65, "Urgent review"), (45, "High"), (28, "Medium"), (0, "Routine review")]

RULE_TEXT = (
    "priority = 35*severity (0.6*max + 0.4*mean, scaled 1-5 -> 0-1) + 20*report count "
    f"(saturates at {COUNT_SATURATION}) + 20*recency (half-life {RECENCY_HALF_LIFE_HOURS:.0f}h) "
    "+ 15*evidence/100 + 10*upstream catchment size (synthetic). "
    "Labels: >=65 Urgent review, >=45 High, >=28 Medium, else Routine review; "
    "any severity-5 report is at least High."
)


def label_for(score: float, max_severity: int) -> str:
    label = next(name for floor, name in LABEL_BANDS if score >= floor)
    if max_severity >= 5 and label in ("Medium", "Routine review"):
        return "High"
    return label


def compute_priority(
    severities: list[int],
    latest_report_at: datetime,
    now: datetime,
    evidence_score: int = 0,
    upstream_node_count: int = 0,
) -> PriorityResult:
    n = len(severities)
    max_sev, mean_sev = max(severities), sum(severities) / n
    sev_value = (0.6 * (max_sev - 1) + 0.4 * (mean_sev - 1)) / 4
    hours = max(0.0, (now - latest_report_at).total_seconds() / 3600.0)
    values = {
        "severity": (sev_value, f"max {max_sev}, mean {mean_sev:.1f}"),
        "report_count": (min(1.0, (n - 1) / (COUNT_SATURATION - 1)), f"{n} report(s)"),
        "recency": (0.5 ** (hours / RECENCY_HALF_LIFE_HOURS), f"latest report {hours:.1f}h before analysis"),
        "evidence": (evidence_score / 100.0, f"evidence score {evidence_score}/100"),
        "catchment_served": (
            min(1.0, upstream_node_count / CATCHMENT_SATURATION),
            f"{upstream_node_count} upstream node(s)",
        ),
    }
    factors: list[PriorityFactor] = []
    total = 0.0
    for name, weight in WEIGHTS.items():
        value, detail = values[name]
        value = max(0.0, min(1.0, value))
        points = round(weight * value, 2)
        total += points
        factors.append(
            PriorityFactor(name=name, value=round(value, 3), weight=weight, contribution=points, detail=detail)
        )
    score = int(round(total))
    return PriorityResult(
        score=score, label=label_for(score, max_sev), factors=factors, rule=RULE_TEXT  # type: ignore[arg-type]
    )
