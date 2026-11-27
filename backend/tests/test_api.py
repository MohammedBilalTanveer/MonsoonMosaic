from app.core.database import SessionLocal
from app.services import demo_service

SEEDED = 18


def new_report(**over):
    body = {
        "raw_transcript": "There is water collecting near the market entrance and the drain is not taking water.",
        "language": "en-IN", "category": "waterlogging", "severity": 3,
        "symptoms": ["standing_water", "slow_drainage"], "location_label": "Market entrance",
        "x": 170, "y": 815, "location_source": "map_selection",
    }
    body.update(over)
    return body


def test_health_ok_and_never_requires_ai_key(client):
    body = client.get("/api/health").json()
    assert body["status"] == "ok" and body["database"] == "ok" and body["demo_data"] is True
    assert body["optional_ai"] == "not_configured"
    assert "key" not in str(body).lower() or "key not set" in body["optional_ai_message"].lower()


def test_seeded_reports_listed_and_retrievable(client):
    data = client.get("/api/reports").json()
    assert data["total"] == SEEDED and len(data["items"]) == SEEDED
    one = client.get("/api/reports/R-001")
    assert one.status_code == 200 and one.json()["id"] == "R-001"
    assert client.get("/api/reports/R-999").status_code == 404


def test_create_report_persists_and_appears_in_list(client):
    resp = client.post("/api/reports", json=new_report())
    assert resp.status_code == 201
    created = resp.json()
    assert created["id"] == "R-019" and created["status"] == "new"
    assert client.get(f"/api/reports/{created['id']}").json()["raw_transcript"].startswith("There is water")
    assert client.get("/api/reports").json()["total"] == SEEDED + 1


def test_invalid_category_and_severity_rejected(client):
    assert client.post("/api/reports", json=new_report(category="volcano")).status_code == 422
    assert client.post("/api/reports", json=new_report(severity=9)).status_code == 422
    assert client.post("/api/reports", json=new_report(raw_transcript="")).status_code == 422
    assert client.post("/api/reports", json=new_report(x=10, y=None)).status_code == 422
    assert client.patch("/api/reports/R-001", json={"status": "bogus"}).status_code == 422


def test_report_without_api_key_uses_local_extraction(client):
    resp = client.post("/api/reports", json={"raw_transcript": "The inlet near the school is overflowing again"})
    body = resp.json()
    assert resp.status_code == 201
    assert body["category"] == "overflow" and body["extraction_method"] == "local_rules"
    assert body["x"] is None and body["needs_review"] is True  # no location -> needs review


def test_patch_report_status_and_note(client):
    resp = client.patch("/api/reports/R-001", json={"status": "verified", "review_note": "checked"})
    assert resp.status_code == 200 and resp.json()["status"] == "verified"
    assert client.patch("/api/reports/R-404", json={"status": "new"}).status_code == 404


def test_report_filters_change_results(client):
    assert client.get("/api/reports?category=overflow").json()["total"] == 5
    assert client.get("/api/reports?severity=5").json()["total"] == 1
    assert client.get("/api/reports?status=resolved").json()["total"] == 1
    assert client.get("/api/reports?search=bus stop").json()["total"] >= 1
    assert client.get("/api/reports?search=zzzzz").json()["total"] == 0
    assert len(client.get("/api/reports?limit=5").json()["items"]) == 5


def test_extract_endpoint_returns_editable_suggestions(client):
    body = client.post("/api/reports/extract", json={
        "raw_transcript": "Water collecting near the bus stop after the rain"}).json()
    assert body["category"] == "waterlogging"
    assert body["location_suggestion"]["node_id"] == "J-02"
    assert "no AI model" in body["disclaimer"]


def test_analysis_run_returns_structured_traceable_findings(client):
    result = client.post("/api/analysis/run", json={}).json()
    assert result["status"] == "ok" and result["analysis_version"] and result["generated_at"]
    assert result["summary"]["clusters"] == len(result["clusters"]) == 2
    top = result["clusters"][0]
    assert top["candidate_edge_id"] == "P-04"
    assert set(top["report_ids"]) == {"R-001", "R-002", "R-003", "R-004", "R-005", "R-006"}
    assert 0 <= top["evidence_score"] <= 100 and top["evidence_level"] in ("low", "medium", "high")
    assert set(top["evidence_breakdown"]) == set(top["evidence_contributions"])
    assert top["links"] and "field inspection" in top["explanation"]
    assert set(top["upstream_catchment_node_ids"]) == {"J-01", "J-02", "J-03", "J-04"}
    assert "J-05" not in top["upstream_catchment_node_ids"]  # downstream is not backwater
    reasons = {i["report_id"]: i["reason"] for i in result["isolated"]}
    assert reasons["R-015"] == "unmatched_to_network" and reasons["R-016"] == "no_location"
    assert "R-007" in reasons  # same place as scenario 1 but outside the time window


def test_analysis_accepts_time_window_and_latest_endpoint(client):
    r = client.post("/api/analysis/run", json={"hours": 14}).json()
    assert r["params"]["hours"] == 14 and r["summary"]["reports_considered"] < SEEDED
    assert client.get("/api/analysis/latest").json()["params"]["hours"] == 14


def test_rejected_reports_are_excluded_from_analysis(client):
    for rid in ("R-001", "R-002", "R-003", "R-004", "R-005"):
        client.patch(f"/api/reports/{rid}", json={"status": "rejected"})
    result = client.post("/api/analysis/run", json={}).json()
    assert result["summary"]["reports_excluded"] == 5
    assert all("R-001" not in c["report_ids"] for c in result["clusters"])


def test_new_report_marks_analysis_stale_until_rerun(client):
    assert client.get("/api/analysis/latest").json()["stale"] is False
    client.post("/api/reports", json=new_report())
    assert client.get("/api/analysis/latest").json()["stale"] is True
    fresh = client.post("/api/analysis/run", json={}).json()
    assert fresh["stale"] is False
    first = next(c for c in fresh["clusters"] if c["candidate_edge_id"] == "P-04")
    assert "R-019" in first["report_ids"]  # the new report joined the Market Quarter pattern


def test_cluster_detail_and_review_survive_reanalysis(client):
    cid = client.get("/api/clusters").json()[0]["cluster_id"]
    assert client.get(f"/api/clusters/{cid}").json()["verification_status"] == "new"
    resp = client.patch(f"/api/clusters/{cid}/review", json={"status": "verified", "note": "debris found"})
    assert resp.status_code == 200 and resp.json()["verification_status"] == "verified"
    client.post("/api/analysis/run", json={})
    again = client.get("/api/clusters").json()
    assert any(c["verification_status"] == "verified" and c["review_note"] == "debris found" for c in again)
    assert client.get("/api/clusters/CL-999").status_code == 404
    assert client.patch("/api/clusters/CL-001/review", json={"status": "nope"}).status_code == 422


def test_dashboard_summary_is_computed_from_database(client):
    s = client.get("/api/dashboard/summary").json()
    assert s["kpis"]["total_reports"] == SEEDED
    assert s["kpis"]["awaiting_review"] == sum(1 for r in client.get("/api/reports").json()["items"] if r["status"] == "new")
    assert s["kpis"]["active_clusters"] == 2 and s["kpis"]["candidate_inspection_points"] == 2
    assert s["data_label"] == "SIMULATED DEMO DATA" and s["insight"]
    client.post("/api/reports", json=new_report())
    s2 = client.get("/api/dashboard/summary").json()
    assert s2["kpis"]["total_reports"] == SEEDED + 1 and s2["analysis_stale"] is True
    cid = client.get("/api/clusters").json()[0]["cluster_id"]
    client.patch(f"/api/clusters/{cid}/review", json={"status": "rejected"})
    assert client.get("/api/dashboard/summary").json()["kpis"]["active_clusters"] == 1


def test_network_endpoints_share_ids_with_findings(client):
    net = client.get("/api/network").json()
    assert net["synthetic"] is True and net["data_label"] == "SIMULATED DEMO DATA"
    node_ids = {n["id"] for n in net["nodes"]}
    assert len(net["nodes"]) == 17 and len(net["edges"]) == 16
    assert any(n["node_type"] == "outfall" for n in net["nodes"])
    for e in net["edges"]:
        assert e["from_node_id"] in node_ids and e["to_node_id"] in node_ids
    finding = client.get("/api/clusters").json()[0]
    assert finding["candidate_edge_id"] in {e["id"] for e in net["edges"]}
    assert set(finding["matched_node_ids"]) <= node_ids
    edge = client.get(f"/api/network/edges/{finding['candidate_edge_id']}").json()
    assert set(edge["upstream_node_ids"]) == set(finding["upstream_catchment_node_ids"])
    node = client.get("/api/network/nodes/J-01").json()
    assert "R-001" in node["report_ids"] and node["outgoing_edges"][0]["id"] == "P-01"
    assert client.get("/api/network/nodes/X-99").status_code == 404
    assert client.get("/api/network/edges/P-99").status_code == 404


def test_demo_reset_restores_seed_without_duplication(client):
    client.post("/api/reports", json=new_report())
    resp = client.post("/api/demo/reset")
    assert resp.json()["reports"] == SEEDED
    assert client.post("/api/demo/reset").json()["reports"] == SEEDED
    assert client.get("/api/reports").json()["total"] == SEEDED


def test_restart_does_not_reseed(client):
    with SessionLocal() as db:
        assert demo_service.seed_if_empty(db) is False
    assert client.get("/api/reports").json()["total"] == SEEDED


def test_seeded_texts_are_recognised_by_local_rules(client):
    from app.services import extraction_service as ex

    for r in client.get("/api/reports").json()["items"]:
        got = ex.extract_report(r["raw_transcript"], r["language"])
        assert got.category != "other", r["id"]
