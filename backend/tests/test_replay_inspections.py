"""Monsoon Event Replay frames, inspection tasks, dashboard activity and surface geometry."""
import math

from app.core import seed


def _counts(client):
    return (
        client.get("/api/reports").json()["total"],
        client.get("/api/analysis/latest").json()["generated_at"],
    )


# ------------------------------------------------------------------ replay
def test_scenarios_list_reports_and_availability(client):
    items = client.get("/api/scenarios").json()
    ids = {s["id"]: s for s in items}
    assert {"market_quarter", "school_road"} <= set(ids)
    mq = ids["market_quarter"]
    assert mq["available"] is True and mq["synthetic"] is True
    assert mq["total_steps"] == len(mq["report_ids"]) == 7


def test_replay_starts_idle_and_reveals_reports_in_arrival_order(client):
    idle = client.get("/api/scenarios/market_quarter/frames/0").json()
    assert idle["step"] == 0 and idle["reports"] == [] and idle["analysis"] is None
    assert idle["next_report_id"] == "R-017"  # earliest stored created_at arrives first

    seen = []
    for step in range(1, 8):
        f = client.get(f"/api/scenarios/market_quarter/frames/{step}").json()
        assert len(f["reports"]) == step and f["analysed"] is False and f["analysis"] is None
        times = [r["created_at"] for r in f["reports"]]
        assert times == sorted(times)
        assert len(f["matches"]) == step
        seen = [r["id"] for r in f["reports"]]
    assert seen[0] == "R-017" and set(seen) == {"R-017", "R-001", "R-002", "R-003", "R-004", "R-005", "R-006"}


def test_replay_analysis_matches_the_real_analysis_and_is_not_persisted(client):
    before = _counts(client)
    stored = next(c for c in client.get("/api/clusters").json() if c["candidate_edge_id"] == "P-04")

    f = client.get("/api/scenarios/market_quarter/frames/7?analyse=true").json()
    assert f["analysed"] is True and f["persisted"] is False
    clusters = f["analysis"]["clusters"]
    assert len(clusters) == 1
    replay = clusters[0]
    assert replay["candidate_edge_id"] == "P-04"
    assert set(replay["report_ids"]) == set(stored["report_ids"])
    assert replay["evidence_score"] == stored["evidence_score"]  # computed, not invented
    assert f["live_cluster_ids"][replay["signature"]] == stored["cluster_id"]
    isolated = {i["report_id"]: i["reason"] for i in f["analysis"]["isolated"]}
    assert isolated == {"R-017": "no_compatible_neighbours"}  # previous day: outside the window

    assert _counts(client) == before  # replay never writes reports or analysis runs


def test_replay_finding_only_exists_once_reports_have_arrived(client):
    one = client.get("/api/scenarios/market_quarter/frames/2?analyse=true").json()
    # R-017 and R-001 are far apart in time: no cluster can exist yet.
    assert one["analysis"]["clusters"] == []
    three = client.get("/api/scenarios/market_quarter/frames/3?analyse=true").json()
    assert len(three["analysis"]["clusters"]) == 1
    assert set(three["analysis"]["clusters"][0]["report_ids"]) == {"R-001", "R-002"}


def test_school_road_scenario_finds_p09(client):
    f = client.get("/api/scenarios/school_road/frames/4?analyse=true").json()
    assert [c["candidate_edge_id"] for c in f["analysis"]["clusters"]] == ["P-09"]


def test_replay_errors(client):
    assert client.get("/api/scenarios/nope/frames/1").status_code == 404
    assert client.get("/api/scenarios/market_quarter/frames/-1").status_code == 422
    big = client.get("/api/scenarios/market_quarter/frames/99").json()
    assert big["step"] == 7 and big["next_report_id"] is None


# ------------------------------------------------------------------ inspections
def _p04(client):
    return next(c for c in client.get("/api/clusters").json() if c["candidate_edge_id"] == "P-04")


def test_create_inspection_task_snapshots_finding_and_never_verifies(client):
    finding = _p04(client)
    resp = client.post("/api/inspections", json={"cluster_id": finding["cluster_id"], "notes": "check silt"})
    assert resp.status_code == 201
    task = resp.json()
    assert task["id"] == "IT-001" and task["status"] == "open" and task["team"] is None
    assert task["candidate_edge_id"] == "P-04" and task["priority_label"] == finding["priority"]["label"]
    assert set(task["supporting_report_ids"]) == set(finding["report_ids"])
    assert task["evidence_score"] == finding["evidence_score"] and "Not a probability" in task["evidence_summary"]
    assert task["suggested_action"] == finding["recommended_action"]
    # Location is the candidate pipe's midpoint (J-04 at 400,740 and J-05 at 560,700).
    assert (task["x"], task["y"]) == (480.0, 720.0) and task["location_label"].startswith("Pipe P-04 between J-04")
    assert task["review_status"] == "needs_inspection"  # moved from unreviewed, never verified
    assert client.get(f"/api/clusters/{finding['cluster_id']}").json()["verification_status"] == "needs_inspection"

    # Duplicate open task for the same finding is refused.
    assert client.post("/api/inspections", json={"cluster_id": finding["cluster_id"]}).status_code == 409


def test_task_lifecycle_and_simulated_teams(client):
    meta = client.get("/api/inspections/meta").json()
    assert all("simulated" in t for t in meta["teams"]) and "completed" in meta["statuses"]
    cid = _p04(client)["cluster_id"]
    tid = client.post("/api/inspections", json={"cluster_id": cid}).json()["id"]

    assigned = client.patch(f"/api/inspections/{tid}", json={"team": meta["teams"][0]}).json()
    assert assigned["status"] == "assigned" and assigned["team_is_simulated"] is True
    assert client.patch(f"/api/inspections/{tid}", json={"team": "Real Crew"}).status_code == 422
    done = client.patch(f"/api/inspections/{tid}", json={"status": "completed", "notes": "silt removed"}).json()
    assert done["status"] == "completed" and done["notes"] == "silt removed"
    assert done["review_status"] == "needs_inspection"  # completing a task does not verify the finding

    # After completion a new task for the same finding is allowed.
    assert client.post("/api/inspections", json={"cluster_id": cid}).status_code == 201
    assert [t["id"] for t in client.get("/api/inspections").json()] == ["IT-002", "IT-001"]


def test_inspection_errors_and_review_untouched_when_already_reviewed(client):
    assert client.post("/api/inspections", json={"cluster_id": "CL-999"}).status_code == 404
    assert client.get("/api/inspections/IT-404").status_code == 404
    assert client.patch("/api/inspections/IT-404", json={"status": "open"}).status_code == 404
    cid = _p04(client)["cluster_id"]
    client.patch(f"/api/clusters/{cid}/review", json={"status": "rejected", "note": "duplicate"})
    task = client.post("/api/inspections", json={"cluster_id": cid}).json()
    assert task["review_status"] == "rejected"  # an existing human decision is kept
    assert client.patch(f"/api/inspections/{task['id']}", json={"status": "bogus"}).status_code == 422


def test_reset_clears_inspection_tasks(client):
    client.post("/api/inspections", json={"cluster_id": _p04(client)["cluster_id"]})
    client.post("/api/demo/reset")
    assert client.get("/api/inspections").json() == []


# ------------------------------------------------------------------ dashboard + network surface
def test_dashboard_operations_and_activity_are_computed(client):
    s = client.get("/api/dashboard/summary").json()
    ops, act = s["operations"], s["activity"]
    analysis = client.get("/api/analysis/latest").json()
    assert ops["unclustered_reports"] == len(analysis["isolated"])
    assert ops["located_reports"] == sum(1 for r in client.get("/api/reports").json()["items"] if r["x"] is not None)
    assert ops["open_inspections"] == 0 and ops["awaiting_verification"] == 2
    assert len(act["recent_clusters"]) == 2 and act["latest_decisions"] == []

    client.post("/api/inspections", json={"cluster_id": _p04(client)["cluster_id"]})
    s2 = client.get("/api/dashboard/summary").json()
    assert s2["operations"]["open_inspections"] == 1
    kinds = {d["kind"] for d in s2["activity"]["latest_decisions"]}
    assert kinds == {"review", "inspection"}


def test_network_surface_layers_share_the_coordinate_frame(client):
    net = client.get("/api/network").json()
    assert net["blocks"] and net["landmarks"] and {w["kind"] for w in net["water"]} == {"lake", "canal"}
    b = net["bounds"]
    for blk in net["blocks"]:
        assert b["min_x"] <= blk["x"] <= b["max_x"] and b["min_y"] <= blk["y"] <= b["max_y"]
        # blocks never sit on top of a drainage node
        assert min(math.hypot(n["x"] - blk["x"], n["y"] - blk["y"]) for n in net["nodes"]) > 60
    assert net["blocks"] == client.get("/api/network").json()["blocks"]  # deterministic


def test_city_blocks_avoid_roads():
    for _id, x, y, *_ in seed.city_blocks():
        gap = min(
            seed._segment_distance(x, y, a, b) for _n, pts in seed.ROADS for a, b in zip(pts, pts[1:])
        )
        assert gap > 45
