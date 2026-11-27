from datetime import timedelta

from conftest import T0

from app.services import priority_service as ps

NOW = T0


def test_more_severe_reports_raise_priority():
    low = ps.compute_priority([1, 1], NOW - timedelta(hours=2), NOW, 60, 3)
    high = ps.compute_priority([4, 5], NOW - timedelta(hours=2), NOW, 60, 3)
    assert high.score > low.score


def test_recent_multi_report_cluster_outranks_old_low_severity_isolated_report():
    cluster = ps.compute_priority([3, 3, 4, 2], NOW - timedelta(hours=3), NOW, 80, 4)
    old_lone = ps.compute_priority([1], NOW - timedelta(hours=96), NOW)
    assert cluster.score > old_lone.score
    assert old_lone.label == "Routine review"
    assert cluster.label in ("High", "Urgent review")


def test_priority_includes_contributing_factors():
    p = ps.compute_priority([3], NOW, NOW, 50, 2)
    assert {f.name for f in p.factors} == set(ps.WEIGHTS)
    assert abs(sum(f.contribution for f in p.factors) - p.score) <= 1
    assert all(f.detail for f in p.factors) and p.rule


def test_priority_differs_from_evidence_score():
    strong_but_mild = ps.compute_priority([1, 1, 1], NOW - timedelta(hours=48), NOW, 95, 2)
    weak_but_severe = ps.compute_priority([5], NOW - timedelta(hours=1), NOW, 0, 0)
    assert weak_but_severe.score > strong_but_mild.score


def test_severity_five_is_at_least_high():
    assert ps.compute_priority([5], NOW - timedelta(hours=200), NOW).label in ("High", "Urgent review")
    assert ps.label_for(10, 5) == "High" and ps.label_for(10, 2) == "Routine review"
