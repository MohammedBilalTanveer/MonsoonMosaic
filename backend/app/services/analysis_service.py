"""Orchestrates Hidden Pattern Discovery over the current database contents.

Pipeline: prepare + snap reports (A) -> group (B) -> map to network (C) -> candidate bottleneck
(D) -> evidence score (E) -> priority (F) -> deterministic explanation (G). The stored result
is a cached, versioned analysis, never a statement of physical fact.
"""
from __future__ import annotations

import math
from collections import Counter
from dataclasses import asdict
from datetime import datetime, timedelta

import networkx as nx
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.config import ANALYSIS_VERSION, AnalysisParams, settings
from app.core.database import utcnow
from app.models.cluster import AnalysisRun, FindingReview
from app.models.report import Report
from app.schemas.analysis import (
    AnalysisResult,
    AnalysisSummary,
    CandidateScore,
    Finding,
    IsolatedReport,
    ReportLink,
    ReportMatch,
)
from app.services import bottleneck_service as bs
from app.services import clustering_service as cs
from app.services import network_service as ns
from app.services import priority_service as ps

KEEP_RUNS = 20
MIN_SHARE = 0.5  # symptom must appear in at least half of a cluster's reports to be "common"


def _humanise(codes: list[str]) -> str:
    names = [c.replace("_", " ") for c in codes]
    if not names:
        return "no recognised drainage symptoms"
    return names[0] if len(names) == 1 else ", ".join(names[:-1]) + " and " + names[-1]


def _to_point(r: Report) -> cs.ReportPoint:
    return cs.ReportPoint(
        id=r.id, category=r.category, symptoms=frozenset(r.symptoms or []), severity=r.severity,
        created_at=r.created_at, x=r.x, y=r.y, location_confidence=r.location_confidence,
        extraction_confidence=r.extraction_confidence,
    )


def _signature(candidate: str | None, report_ids: list[str]) -> str:
    return f"{candidate or 'none'}:{min(report_ids)}"


def build_explanation(
    *, n_reports: int, span_hours: float, node_labels: dict[str, str], symptoms: list[str],
    edge: ns.EdgeInfo | None, node_id: str | None, score: int, level: str,
    upstream: list[str], unmatched: int, reason: str | None,
) -> str:
    when = "within an hour" if span_hours < 1 else f"over {span_hours:.1f} hours"
    where = ", ".join(f"{nid} ({lbl})" for nid, lbl in node_labels.items())
    parts = [
        f"{n_reports} reports submitted {when} are located around "
        f"{where or 'locations that could not be matched to the network'}.",
        f"Their descriptions include {_humanise(symptoms)}.",
    ]
    if edge is not None:
        parts.append(
            f"These locations share a downstream path through segment {edge.id} "
            f"({edge.from_id} to {edge.to_id}), so {edge.id} is ranked as a candidate inspection "
            f"point (heuristic evidence score {score}/100, {level})."
        )
        parts.append(
            f"If {edge.id} were restricted, water could back up through its upstream nodes: "
            f"{', '.join(upstream)}."
        )
    elif node_id is not None:
        parts.append(
            f"Several reports are co-located at {node_id}, which is therefore the candidate "
            f"inspection point (heuristic evidence score {score}/100, {level})."
        )
    else:
        parts.append(f"No shared network bottleneck identified. {reason or ''}".strip())
    if unmatched:
        parts.append(f"{unmatched} report(s) could not be matched to a drainage node.")
    parts.append("This is an unverified hypothesis based on simulated data and requires a field inspection.")
    return " ".join(parts)


def _recommended_action(edge, node_id, labels: dict[str, str], supporting: list[str]) -> str:
    inlets = ", ".join(f"{n} ({labels.get(n, n)})" for n in supporting[:4])
    if edge is not None:
        return (
            f"Inspect segment {edge.id} ({labels.get(edge.from_id, edge.from_id)} to "
            f"{labels.get(edge.to_id, edge.to_id)}) and the nearby inlets at {inlets}; verify "
            "whether debris, silt or a capacity restriction is present."
        )
    if node_id is not None:
        return (
            f"Inspect {node_id} ({labels.get(node_id, node_id)}) and its connecting pipes; "
            "verify whether the inlet is blocked or under capacity."
        )
    return (
        "No shared network element was identified. Confirm the report locations and consider a "
        "local walk-through of the area before assuming a drainage cause."
    )


def _area_label(cx: float, cy: float, nodes: list[ns.NodeInfo]) -> str:
    if not nodes:
        return "Unknown area"
    n = min(nodes, key=lambda n: math.hypot(n.x - cx, n.y - cy))
    return f"Near {n.label} ({n.id})"


def compute_analysis(
    reports: list[Report],
    nodes: list[ns.NodeInfo],
    edges: list[ns.EdgeInfo],
    params: AnalysisParams,
    now: datetime,
) -> AnalysisResult:
    """Pure-ish core (no DB): reports + network -> findings."""
    graph = ns.build_graph(nodes, edges)
    labels = {n.id: n.label for n in nodes}
    points = [_to_point(r) for r in reports]
    by_id = {p.id: p for p in points}

    matches: dict[str, ReportMatch] = {}
    for p in points:
        if not p.located:
            matches[p.id] = ReportMatch(report_id=p.id, node_id=None, snap_distance_m=None, status="no_location")
            continue
        node_id, dist = ns.snap_to_node(p.x, p.y, nodes, params.snap_threshold_m)  # type: ignore[arg-type]
        matches[p.id] = ReportMatch(
            report_id=p.id, node_id=node_id, snap_distance_m=dist,
            status="matched" if node_id else "unmatched_to_network",
        )

    grouping = cs.build_clusters(points, params.cluster_radius_m, params.cluster_window_hours)
    findings: list[Finding] = []
    for members, links in zip(grouping.clusters, grouping.links):
        ids = [m.id for m in members]
        report_nodes = {i: matches[i].node_id for i in ids}
        analysis = bs.analyse_cluster(graph, members, report_nodes, params)
        ev = analysis.evidence
        assert ev is not None

        edge = ns.edge_by_id(graph, analysis.candidate_edge_id) if analysis.candidate_edge_id else None
        upstream = ns.upstream_catchment(graph, edge.id) if edge else (
            [analysis.candidate_node_id] if analysis.candidate_node_id else []
        )
        downstream = ns.downstream_nodes(graph, edge.id) if edge else []
        times = [m.created_at for m in members]
        span_h = (max(times) - min(times)).total_seconds() / 3600.0
        cx = sum(m.x for m in members) / len(members)  # type: ignore[misc]
        cy = sum(m.y for m in members) / len(members)  # type: ignore[misc]
        radius = max(math.hypot(m.x - cx, m.y - cy) for m in members)  # type: ignore[operator]

        sym = Counter(s for m in members for s in m.symptoms)
        common = [s for s, c in sym.most_common() if c / len(members) >= MIN_SHARE][:5]
        cats = Counter(m.category for m in members)
        dominant = sorted(cats.items(), key=lambda kv: (-kv[1], kv[0]))[0][0]
        matched_nodes = sorted({n for n in report_nodes.values() if n})
        unmatched = sum(1 for i in ids if matches[i].status != "matched")

        prio = ps.compute_priority(
            [m.severity for m in members], max(times), now, ev.total, len(upstream)
        )
        candidate = analysis.candidate_edge_id or analysis.candidate_node_id
        explanation = build_explanation(
            n_reports=len(members), span_hours=span_h,
            node_labels={n: labels[n] for n in matched_nodes}, symptoms=common, edge=edge,
            node_id=analysis.candidate_node_id, score=ev.total, level=ev.level,
            upstream=upstream, unmatched=unmatched, reason=analysis.reason,
        )
        findings.append(
            Finding(
                cluster_id="", signature=_signature(candidate, ids), report_ids=ids,
                matched_node_ids=matched_nodes,
                report_matches=[matches[i] for i in ids],
                links=[ReportLink(**asdict(link)) for link in links],
                centroid_x=round(cx, 1), centroid_y=round(cy, 1), radius_m=round(radius, 1),
                area_label=_area_label(cx, cy, nodes), start_time=min(times), end_time=max(times),
                dominant_category=dominant, common_symptoms=common,
                candidate_edge_id=analysis.candidate_edge_id,
                candidate_node_id=analysis.candidate_node_id,
                supporting_node_ids=analysis.supporting_nodes,
                candidates=[
                    CandidateScore(kind=k, id=i, supporting_node_ids=s, evidence_score=sc, mean_hops=h)  # type: ignore[arg-type]
                    for k, i, s, sc, h in analysis.ranked
                ],
                evidence_score=ev.total, evidence_level=ev.level,  # type: ignore[arg-type]
                evidence_breakdown=ev.components, evidence_weights=dict(bs.WEIGHTS),
                evidence_contributions=ev.contributions,
                upstream_catchment_node_ids=upstream, downstream_node_ids=downstream,
                explanation=explanation,
                recommended_action=_recommended_action(edge, analysis.candidate_node_id, labels, analysis.supporting_nodes),
                no_bottleneck_reason=analysis.reason if not analysis.candidate_edge_id else None,
                priority=prio,
            )
        )

    findings.sort(key=lambda f: (-f.priority.score, -f.evidence_score, f.signature))
    for i, f in enumerate(findings, start=1):
        f.cluster_id = f"CL-{i:03d}"

    isolated: list[IsolatedReport] = []
    isolated_points = grouping.isolated + grouping.no_location
    for p in sorted(isolated_points, key=lambda p: p.id):
        m = matches[p.id]
        reason = (
            "no_location" if m.status == "no_location"
            else "unmatched_to_network" if m.status == "unmatched_to_network"
            else "no_compatible_neighbours"
        )
        isolated.append(
            IsolatedReport(
                report_id=p.id, reason=reason, matched_node_id=m.node_id,  # type: ignore[arg-type]
                snap_distance_m=m.snap_distance_m, severity=p.severity,
                priority=ps.compute_priority([p.severity], p.created_at, now),
                flagged=p.severity >= params.isolated_high_severity,
            )
        )
    isolated.sort(key=lambda i: (-i.priority.score, i.report_id))

    return AnalysisResult(
        status="ok", generated_at=now, analysis_version=ANALYSIS_VERSION,
        params={k: v for k, v in asdict(params).items()},
        summary=AnalysisSummary(
            reports_considered=len(points),
            reports_excluded=0,
            clusters=len(findings),
            with_candidate=sum(1 for f in findings if f.candidate_edge_id or f.candidate_node_id),
            isolated=len(isolated),
            unmatched_to_network=sum(1 for m in matches.values() if m.status == "unmatched_to_network"),
            without_location=sum(1 for m in matches.values() if m.status == "no_location"),
        ),
        clusters=findings, isolated=isolated,
    )


# ------------------------------------------------------------------ DB-facing API
def run_analysis(db: Session, hours: float | None = None, now: datetime | None = None) -> AnalysisResult:
    now = now or utcnow()
    params = settings.analysis
    stmt = select(Report).where(Report.status != "rejected")  # reviewer-rejected reports are excluded
    excluded = db.scalar(select(func.count()).select_from(Report).where(Report.status == "rejected")) or 0
    if hours:
        stmt = stmt.where(Report.created_at >= now - timedelta(hours=hours))
    reports = list(db.scalars(stmt.order_by(Report.id)))
    node_rows, edge_rows = ns.load_network(db)
    result = compute_analysis(
        reports, [ns.to_node_info(n) for n in node_rows], [ns.to_edge_info(e) for e in edge_rows],
        params, now,
    )
    assert result.summary is not None
    result.summary.reports_excluded = excluded
    if hours:
        result.params["hours"] = hours

    db.add(AnalysisRun(generated_at=now, analysis_version=ANALYSIS_VERSION, params=result.params,
                       result=result.model_dump(mode="json")))
    db.flush()
    old = db.scalars(select(AnalysisRun.id).order_by(AnalysisRun.id.desc()).offset(KEEP_RUNS)).all()
    for run_id in old:
        db.delete(db.get(AnalysisRun, run_id))
    db.commit()
    return _hydrate(db, result)


def _hydrate(db: Session, result: AnalysisResult) -> AnalysisResult:
    """Attach live reviewer decisions and the stale flag to a stored result."""
    reviews = {r.signature: r for r in db.scalars(select(FindingReview))}
    for f in result.clusters:
        rv = reviews.get(f.signature)
        if rv:
            f.verification_status = rv.status  # type: ignore[assignment]
            f.review_note = rv.note
            f.reviewed_at = rv.updated_at
    latest_update = db.scalar(select(func.max(Report.updated_at)))
    result.stale = bool(result.generated_at and latest_update and latest_update > result.generated_at)
    return result


def get_latest(db: Session, run_if_missing: bool = True) -> AnalysisResult:
    row = db.scalars(select(AnalysisRun).order_by(AnalysisRun.id.desc()).limit(1)).first()
    if row is None:
        if run_if_missing:
            return run_analysis(db)
        return AnalysisResult(status="analysis_not_run")
    return _hydrate(db, AnalysisResult.model_validate(row.result))


def get_cluster(db: Session, cluster_id: str) -> Finding | None:
    return next((f for f in get_latest(db).clusters if f.cluster_id == cluster_id), None)


def review_cluster(db: Session, cluster_id: str, status: str, note: str | None) -> Finding | None:
    finding = get_cluster(db, cluster_id)
    if finding is None:
        return None
    review = db.get(FindingReview, finding.signature)
    if review is None:
        review = FindingReview(signature=finding.signature)
        db.add(review)
    review.status, review.note, review.updated_at = status, note, utcnow()
    db.commit()
    return get_cluster(db, cluster_id)


def graph_for_db(db: Session) -> nx.DiGraph:
    nodes, edges = ns.load_network(db)
    return ns.build_graph([ns.to_node_info(n) for n in nodes], [ns.to_edge_info(e) for e in edges])
