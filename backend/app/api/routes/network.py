from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.database import get_db
from app.schemas.network import EdgeDetail, NetworkOut, NodeDetail
from app.services import network_service

router = APIRouter(prefix="/network", tags=["network"])
SNAP = settings.analysis.snap_threshold_m


@router.get("", response_model=NetworkOut)
def get_network(db: Session = Depends(get_db)) -> NetworkOut:
    return network_service.get_network(db, SNAP)


@router.get("/nodes/{node_id}", response_model=NodeDetail)
def get_node(node_id: str, db: Session = Depends(get_db)) -> NodeDetail:
    detail = network_service.get_node_detail(db, node_id, SNAP)
    if detail is None:
        raise HTTPException(404, f"Node {node_id} not found")
    return detail


@router.get("/edges/{edge_id}", response_model=EdgeDetail)
def get_edge(edge_id: str, db: Session = Depends(get_db)) -> EdgeDetail:
    detail = network_service.get_edge_detail(db, edge_id, SNAP)
    if detail is None:
        raise HTTPException(404, f"Edge {edge_id} not found")
    return detail
