"""Bundled SYNTHETIC demo dataset. None of this is real municipal data.

Coordinates are metres in a local schematic frame (x east, y north). Pipe edges are directed
in the ASSUMED flow direction: from_node (upstream) -> to_node (downstream). Everything flows
through the trunk (J-06 -> J-13) to the canal outfall J-17.

Scenario 1 (Market Quarter): six reports around J-01..J-04 share the downstream segment P-04.
Scenario 2 (School Road): three overflow reports share P-09.
The rest are isolated, unmatched, unlocated, out-of-window or non-English on purpose.
"""
from __future__ import annotations

from dataclasses import dataclass

DEMO_AREA = "Demo Ward - Synthetic Drainage Network"

CATCHMENT_NAMES = {
    "A": "Market Quarter (synthetic)",
    "B": "School Road (synthetic)",
    "C": "Lakeside (synthetic)",
    "T": "Central trunk (synthetic)",
}


@dataclass(frozen=True)
class SeedNode:
    id: str
    label: str
    x: float
    y: float
    node_type: str
    elevation_m: float
    capacity_lps: float
    sample_flow_lps: float
    catchment: str
    condition: str = "normal"


NODES: list[SeedNode] = [
    # --- Catchment A: Market Quarter
    SeedNode("J-01", "Market Gate Inlet", 160, 820, "inlet", 8.6, 60, 34, "A"),
    SeedNode("J-02", "Bus Stop Inlet", 330, 880, "inlet", 8.4, 60, 32, "A"),
    SeedNode("J-03", "Temple Street Manhole", 250, 660, "manhole", 8.2, 70, 38, "A"),
    SeedNode("J-04", "Market Road Junction", 400, 740, "junction", 7.8, 150, 118, "A"),
    SeedNode("J-05", "Market Outlet Junction", 560, 700, "junction", 7.4, 180, 140, "A", "constrained"),
    # --- Trunk
    SeedNode("J-06", "Central Trunk Junction", 760, 620, "junction", 6.8, 300, 245, "T"),
    # --- Catchment B: School Road
    SeedNode("J-07", "School Road Inlet", 1250, 840, "inlet", 7.9, 55, 30, "B"),
    SeedNode("J-08", "Playground Manhole", 1100, 780, "manhole", 7.5, 70, 44, "B"),
    SeedNode("J-09", "School Gate Inlet", 1320, 640, "inlet", 7.7, 55, 28, "B"),
    SeedNode("J-10", "School Road Junction", 1000, 640, "junction", 7.0, 160, 135, "B"),
    SeedNode("J-11", "East Connector Junction", 880, 600, "junction", 6.6, 170, 125, "B"),
    # --- Catchment C: Lakeside
    SeedNode("J-12", "Lake Road Inlet", 560, 380, "inlet", 6.4, 60, 26, "C"),
    SeedNode("J-13", "Lakeside Manhole", 700, 300, "manhole", 6.0, 330, 285, "C"),
    SeedNode("J-14", "Footbridge Inlet", 900, 360, "inlet", 6.1, 55, 27, "C"),
    SeedNode("J-15", "Lakeside Junction", 820, 220, "junction", 5.4, 340, 300, "C"),
    SeedNode("J-16", "Pump House Manhole", 900, 140, "manhole", 5.0, 350, 305, "C"),
    SeedNode("J-17", "Canal Outfall", 1000, 80, "outfall", 4.2, 400, 310, "C"),
]


@dataclass(frozen=True)
class SeedEdge:
    id: str
    from_id: str
    to_id: str
    capacity_lps: float
    sample_flow_lps: float
    condition: str = "normal"


EDGES: list[SeedEdge] = [
    SeedEdge("P-01", "J-01", "J-04", 120, 70),
    SeedEdge("P-02", "J-02", "J-04", 120, 65),
    SeedEdge("P-03", "J-03", "J-04", 110, 60),
    # Intentionally seeded suspected bottleneck: flow close to capacity, flagged in the scenario.
    SeedEdge("P-04", "J-04", "J-05", 150, 146, "suspected_blocked"),
    SeedEdge("P-05", "J-05", "J-06", 180, 140),
    SeedEdge("P-06", "J-07", "J-08", 90, 55),
    SeedEdge("P-07", "J-09", "J-10", 90, 50),
    SeedEdge("P-08", "J-08", "J-10", 110, 85, "constrained"),
    SeedEdge("P-09", "J-10", "J-11", 160, 135),
    SeedEdge("P-10", "J-11", "J-06", 170, 120),
    SeedEdge("P-11", "J-06", "J-13", 300, 245),
    SeedEdge("P-12", "J-12", "J-13", 100, 50),
    SeedEdge("P-13", "J-14", "J-15", 90, 40),
    SeedEdge("P-14", "J-13", "J-15", 330, 280),
    SeedEdge("P-15", "J-15", "J-16", 340, 300),
    SeedEdge("P-16", "J-16", "J-17", 350, 305),
]

# Schematic street geometry so the 2D map reads as a map without any tile server.
ROADS: list[tuple[str, list[tuple[float, float]]]] = [
    ("Market Road", [(100, 880), (250, 800), (400, 740), (560, 700), (760, 620)]),
    ("Temple Street", [(230, 560), (250, 660), (330, 880)]),
    ("Trunk Avenue", [(760, 620), (730, 460), (700, 300), (820, 220), (1000, 80)]),
    ("School Road", [(880, 600), (1000, 640), (1100, 780), (1250, 840), (1350, 860)]),
    ("Gate Lane", [(1000, 640), (1320, 640)]),
    ("Lake Road", [(480, 400), (560, 380), (700, 300)]),
]


# Named SYNTHETIC landmarks shown on the 2D map and the 3D surface layer (same coordinate frame).
LANDMARKS: list[tuple[str, str, float, float]] = [
    ("Market Gate", "market", 165, 860),
    ("Vegetable Stalls", "market", 205, 765),
    ("Bus Stop", "transit", 350, 910),
    ("Temple", "temple", 205, 630),
    ("Playground", "park", 1115, 735),
    ("Government School", "school", 1285, 755),
    ("School Gate", "school", 1340, 610),
    ("Footbridge", "bridge", 935, 385),
    ("Pump House", "utility", 930, 165),
    ("Old Railway Crossing", "transit", 1400, 300),
]

# Synthetic water bodies: a lake south of Lake Road and the canal that receives the outfall.
LAKE_CENTER, LAKE_RADII = (565.0, 245.0), (95.0, 62.0)
CANAL: list[tuple[float, float]] = [(760, 10), (900, 30), (1000, 45), (1150, 60), (1320, 70), (1460, 72)]


def _lake_outline(points: int = 18) -> list[tuple[float, float]]:
    import math

    cx, cy = LAKE_CENTER
    rx, ry = LAKE_RADII
    return [
        (round(cx + rx * math.cos(2 * math.pi * i / points), 1),
         round(cy + ry * math.sin(2 * math.pi * i / points), 1))
        for i in range(points)
    ]


WATER_FEATURES: list[tuple[str, str, list[tuple[float, float]]]] = [
    ("Demo Lake", "lake", _lake_outline()),
    ("Canal", "canal", CANAL),
]


def _segment_distance(px: float, py: float, a: tuple[float, float], b: tuple[float, float]) -> float:
    import math

    (ax, ay), (bx, by) = a, b
    dx, dy = bx - ax, by - ay
    if dx == 0 and dy == 0:
        return math.hypot(px - ax, py - ay)
    t = max(0.0, min(1.0, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy)))
    return math.hypot(px - (ax + t * dx), py - (ay + t * dy))


def city_blocks() -> list[tuple[str, float, float, float, float, float]]:
    """Deterministic SYNTHETIC city blocks placed in the gaps between roads, nodes and water.

    Returns ``(id, x, y, width, depth, height_m)`` tuples. Purely illustrative surface context.
    """
    import math

    lines = [pts for _n, pts in ROADS] + [CANAL]
    blocks: list[tuple[str, float, float, float, float, float]] = []
    step = 78.0
    gy = 90.0
    while gy <= 960:
        gx = 60.0
        while gx <= 1440:
            near_node = min(math.hypot(n.x - gx, n.y - gy) for n in NODES)
            road_gap = min(
                _segment_distance(gx, gy, a, b) for pts in lines for a, b in zip(pts, pts[1:])
            )
            lake = ((gx - LAKE_CENTER[0]) / (LAKE_RADII[0] + 45)) ** 2 + (
                (gy - LAKE_CENTER[1]) / (LAKE_RADII[1] + 45)
            ) ** 2
            landmark_gap = min(math.hypot(lx - gx, ly - gy) for _n, _k, lx, ly in LANDMARKS)
            if near_node > 62 and road_gap > 46 and near_node < 300 and lake > 1 and landmark_gap > 40:
                seed = int(gx * 7 + gy * 13) % 97
                width = 46 + seed % 14
                depth = 44 + (seed // 7) % 14
                height = 6 + (seed % 6) * 3.5
                blocks.append((f"B-{len(blocks) + 1:02d}", gx, gy, width, depth, height))
            gx += step
        gy += step
    return blocks


@dataclass(frozen=True)
class SeedReport:
    id: str
    text: str
    category: str
    severity: int
    symptoms: tuple[str, ...]
    label: str
    x: float | None
    y: float | None
    hours_ago: float
    language: str = "en-IN"
    status: str = "new"
    location_confidence: float = 0.8


REPORTS: list[SeedReport] = [
    # ---- Scenario 1: Market Quarter (6 reports within 3.5h; shared downstream segment P-04)
    SeedReport("R-001", "Water has been collecting near the market gate since the morning rains, and the inlet outside is barely taking any water.",
               "waterlogging", 3, ("standing_water", "slow_drainage", "after_rain"), "Market gate", 172, 812, 9.0),
    SeedReport("R-002", "There is water collecting near the bus stop after the rain, and the drain is barely taking water.",
               "waterlogging", 3, ("standing_water", "slow_drainage", "after_rain"), "Bus stop", 338, 872, 8.6),
    SeedReport("R-003", "Temple Street is ankle deep in water and the drain looks choked, it is very slow to clear.",
               "blocked_inlet", 4, ("standing_water", "road_flooded", "blocked_drain", "slow_drainage"), "Temple Street", 262, 672, 7.8),
    SeedReport("R-004", "Market Road junction is flooded again, vehicles are crawling through and the water is not going down.",
               "waterlogging", 4, ("standing_water", "road_flooded", "slow_drainage", "repeated", "unsafe_passage"), "Market Road junction", 395, 758, 7.2),
    SeedReport("R-005", "Slow drainage near the vegetable stalls, puddles stay for hours after it rains.",
               "slow_drainage", 2, ("slow_drainage", "standing_water", "after_rain"), "Vegetable stalls", 200, 790, 6.5, status="triaged"),
    SeedReport("R-006", "Some water on the road somewhere on the market side, not sure exactly where.",
               "waterlogging", 2, ("standing_water", "road_flooded"), "Market side (approximate)", 300, 720, 5.5, location_confidence=0.45),
    # ---- Scenario 2: School Road overflow (3 reports within ~5h; shared downstream segment P-09)
    SeedReport("R-008", "The stormwater inlet outside the school is overflowing again and the road is wet.",
               "overflow", 3, ("overflowing_inlet", "repeated"), "School Road", 1245, 832, 30.0),
    SeedReport("R-009", "Playground manhole is overflowing, water spilling out onto the lane.",
               "overflow", 4, ("overflowing_inlet", "road_flooded"), "Playground", 1105, 775, 28.5),
    SeedReport("R-010", "Water bubbling out of the inlet at the school gate, children are avoiding that side.",
               "overflow", 3, ("overflowing_inlet", "unsafe_passage"), "School gate", 1315, 655, 25.0),
    # ---- Isolated, out-of-window, unmatched, unlocated and multilingual reports
    SeedReport("R-007", "Market gate inlet was blocked by plastic last week and water was standing there again today.",
               "blocked_inlet", 2, ("blocked_drain", "standing_water", "repeated"), "Market gate", 165, 825, 40.0, status="triaged"),
    SeedReport("R-011", "Water standing near the lake road since this morning.",
               "waterlogging", 2, ("standing_water", "repeated"), "Lake road", 548, 392, 50.0),
    SeedReport("R-012", "The inlet by the lake road was slow to drain after rain.",
               "slow_drainage", 1, ("slow_drainage", "after_rain"), "Lake road", 570, 370, 75.0, status="resolved"),
    SeedReport("R-013", "Footbridge inlet is overflowing and the path is dangerous, someone slipped.",
               "overflow", 5, ("overflowing_inlet", "unsafe_passage"), "Footbridge", 905, 355, 12.0, status="needs_inspection"),
    SeedReport("R-014", "Manhole near the pump house is overflowing a little.",
               "overflow", 2, ("overflowing_inlet",), "Pump house", 895, 150, 22.0),
    SeedReport("R-015", "Water collecting near the old railway crossing, quite far from the main roads.",
               "waterlogging", 3, ("standing_water",), "Old railway crossing", 1400, 300, 18.0, location_confidence=0.6),
    SeedReport("R-016", "Water is standing outside my shop after the rain but I am not sure what to call this stretch.",
               "waterlogging", 2, ("standing_water", "after_rain"), "", None, None, 15.0, location_confidence=0.0),
    SeedReport("R-017", "बारिश के बाद बस स्टॉप के पास पानी भर गया है और नाली धीरे चल रही है",
               "waterlogging", 2, ("standing_water", "slow_drainage", "after_rain"), "बस स्टॉप", 335, 885, 24.0, language="hi-IN"),
    SeedReport("R-018", "ಮಳೆಯ ನಂತರ ರಸ್ತೆಯಲ್ಲಿ ನೀರು ನಿಂತಿದೆ, ಚರಂಡಿ ಕಟ್ಟಿಕೊಂಡಿದೆ",
               "blocked_inlet", 3, ("standing_water", "road_flooded", "blocked_drain", "after_rain"), "School Road junction", 1000, 650, 60.0, language="kn-IN"),
]
