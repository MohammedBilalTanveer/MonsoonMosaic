from conftest import make_report

from app.services import clustering_service as cs

R, W = 350.0, 6.0


def ids(grouping):
    return [sorted(r.id for r in c) for c in grouping.clusters]


def test_nearby_compatible_reports_inside_window_cluster():
    g = cs.build_clusters(
        [make_report("A", 0, 0, 0), make_report("B", 100, 50, 2), make_report("C", 200, 0, 4)], R, W
    )
    assert ids(g) == [["A", "B", "C"]]
    assert all(link.compatibility for link in g.links[0])  # every link explains itself


def test_reports_outside_spatial_threshold_do_not_cluster():
    g = cs.build_clusters([make_report("A", 0, 0), make_report("B", 500, 0)], R, W)
    assert g.clusters == [] and sorted(r.id for r in g.isolated) == ["A", "B"]


def test_reports_outside_time_window_do_not_cluster():
    g = cs.build_clusters([make_report("A", 0, 0, 0), make_report("B", 10, 0, 7)], R, W)
    assert g.clusters == [] and len(g.isolated) == 2


def test_incompatible_categories_without_shared_symptoms_do_not_cluster():
    a = make_report("A", 0, 0, category="waterlogging", symptoms=("standing_water",))
    b = make_report("B", 10, 0, category="overflow", symptoms=("overflowing_inlet",))
    assert cs.compatibility(a, b) is None
    assert cs.build_clusters([a, b], R, W).clusters == []


def test_cross_group_categories_cluster_when_symptoms_overlap():
    a = make_report("A", 0, 0, category="waterlogging", symptoms=("standing_water",))
    b = make_report("B", 10, 0, category="blocked_inlet", symptoms=("blocked_drain", "standing_water"))
    assert "shared symptoms" in cs.compatibility(a, b)
    assert ids(cs.build_clusters([a, b], R, W)) == [["A", "B"]]


def test_compatible_category_groups_link():
    a = make_report("A", 0, 0, category="waterlogging")
    b = make_report("B", 10, 0, category="slow_drainage", symptoms=("slow_drainage",))
    assert "compatible categories" in cs.compatibility(a, b)


def test_other_category_needs_symptom_overlap():
    a = make_report("A", 0, 0, category="other", symptoms=())
    b = make_report("B", 10, 0, category="other", symptoms=())
    assert cs.compatibility(a, b) is None


def test_isolated_reports_are_kept_not_discarded():
    reports = [make_report("A", 0, 0), make_report("B", 50, 0), make_report("Z", 2000, 2000)]
    g = cs.build_clusters(reports, R, W)
    assert ids(g) == [["A", "B"]]
    assert [r.id for r in g.isolated] == ["Z"]
    assert sum(len(c) for c in g.clusters) + len(g.isolated) == len(reports)


def test_reports_without_location_are_never_in_spatial_clusters():
    a, b = make_report("A", 0, 0), make_report("B", None, None)
    g = cs.build_clusters([a, b, make_report("C", 20, 0)], R, W)
    assert ids(g) == [["A", "C"]]
    assert [r.id for r in g.no_location] == ["B"]


def test_chain_links_form_one_component():
    # A-B and B-C are linked; A-C alone is beyond the radius but the component still joins them.
    g = cs.build_clusters(
        [make_report("A", 0, 0), make_report("B", 300, 0), make_report("C", 600, 0)], R, W
    )
    assert ids(g) == [["A", "B", "C"]]
