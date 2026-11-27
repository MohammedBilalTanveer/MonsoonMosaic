"""Runtime configuration. Every value has a safe default; no .env file is required."""
from __future__ import annotations

import os
from dataclasses import dataclass, field


def _env(name: str, default: str) -> str:
    value = os.environ.get(name)
    return value if value not in (None, "") else default


@dataclass(frozen=True)
class AnalysisParams:
    """Prototype parameters for Hidden Pattern Discovery.

    These are NOT scientifically validated. They are tuning knobs meant to be
    re-fitted against real data. Distances are metres in the synthetic map frame.
    """

    snap_threshold_m: float = 150.0       # max distance from a report to a drainage node
    cluster_radius_m: float = 350.0       # max spatial distance between linked reports
    cluster_window_hours: float = 6.0     # max time separation between linked reports
    max_hops: int = 3                     # directed hops searched downstream of a report node
    min_supporting_nodes: int = 2         # distinct report nodes needed for a shared edge
    coverage_saturation_nodes: int = 4    # nodes at which coverage evidence saturates
    isolated_high_severity: int = 4       # severity at which a lone report is flagged


ANALYSIS_VERSION = "1.0.0"


@dataclass(frozen=True)
class Settings:
    app_env: str = field(default_factory=lambda: _env("APP_ENV", "development"))
    database_url: str = field(
        default_factory=lambda: _env("DATABASE_URL", "sqlite:///./data/monsoonmosaic.db")
    )
    llm_provider: str = field(default_factory=lambda: _env("LLM_PROVIDER", "none"))
    llm_api_key: str = field(default_factory=lambda: os.environ.get("LLM_API_KEY", ""))
    cors_origins: str = field(
        default_factory=lambda: _env(
            "CORS_ORIGINS", "http://localhost:5173,http://localhost:3000"
        )
    )
    analysis: AnalysisParams = field(default_factory=AnalysisParams)

    @property
    def optional_ai_status(self) -> str:
        """Optional LLM explanation is disabled by default and never required."""
        if self.llm_provider.lower() in ("", "none"):
            return "not_configured"
        return "configured" if self.llm_api_key else "key_not_set"


settings = Settings()
