from __future__ import annotations

from sqlalchemy import Float, ForeignKey, String
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base

NODE_TYPES = ("junction", "inlet", "manhole", "outfall")
CONDITIONS = ("normal", "constrained", "suspected_blocked")


class DrainNode(Base):
    __tablename__ = "drain_nodes"

    id: Mapped[str] = mapped_column(String(16), primary_key=True)
    label: Mapped[str] = mapped_column(String(80))
    x: Mapped[float] = mapped_column(Float)
    y: Mapped[float] = mapped_column(Float)
    z: Mapped[float] = mapped_column(Float)
    node_type: Mapped[str] = mapped_column(String(16))
    elevation_m: Mapped[float] = mapped_column(Float)
    capacity_lps: Mapped[float] = mapped_column(Float)
    sample_flow_lps: Mapped[float] = mapped_column(Float)
    condition: Mapped[str] = mapped_column(String(24), default="normal")
    catchment: Mapped[str] = mapped_column(String(24), default="")


class DrainEdge(Base):
    """Directed pipe segment. Direction is the ASSUMED flow direction: from_node -> to_node."""

    __tablename__ = "drain_edges"

    id: Mapped[str] = mapped_column(String(16), primary_key=True)
    from_node_id: Mapped[str] = mapped_column(ForeignKey("drain_nodes.id"), index=True)
    to_node_id: Mapped[str] = mapped_column(ForeignKey("drain_nodes.id"), index=True)
    length_m: Mapped[float] = mapped_column(Float)
    capacity_lps: Mapped[float] = mapped_column(Float)
    sample_flow_lps: Mapped[float] = mapped_column(Float)
    condition: Mapped[str] = mapped_column(String(24), default="normal")
