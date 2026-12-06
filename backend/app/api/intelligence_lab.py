"""Intelligence Lab: read-only project information for the in-app explorer.

Everything returned here is read from files committed to the repository:

* ``data/manifests/*.json``            – the six datasets actually used
* ``data/reports/quality/*.json``      – data-quality summaries
* ``data/reports/training/*.json``     – training protocols and selection
* ``data/models/registry.json``        – model metrics, status, hyperparameters

No customer data, credentials, file checksums or artifact binaries are exposed.
Results are cached per process and refreshed when a source file changes.
"""
from __future__ import annotations

import json
import os
import threading
from typing import Any, Dict, List, Optional, Tuple

from fastapi import APIRouter, Depends, HTTPException

from ..dependencies import get_current_user
from .. import models

router = APIRouter(prefix="/intelligence-lab", tags=["intelligence-lab"])

_REPO_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", ".."))

# The six datasets used for training (three further manifests in the folder
# belong to datasets that were considered but not used).
DATASETS: List[Dict[str, str]] = [
    {"id": "online_retail", "manifest": "online_retail_manifest.json", "quality": "online_retail.json",
     "workflow": "forecasting", "source_url": "https://archive.ics.uci.edu/dataset/352/online+retail",
     "organisation": "UCI Machine Learning Repository"},
    {"id": "superstore", "manifest": "superstore_manifest.json", "quality": "superstore.json",
     "workflow": "forecasting", "source_url": "https://www.kaggle.com/datasets/vivek468/superstore-dataset-final",
     "organisation": "Tableau sample data (Kaggle mirror)"},
    {"id": "paysim", "manifest": "ealaxi_paysim1_manifest.json", "quality": "paysim1.json",
     "workflow": "fraud", "source_url": "https://www.kaggle.com/datasets/ealaxi/paysim1",
     "organisation": "Kaggle (PaySim simulator, Lopez-Rojas et al.)"},
    {"id": "ulb", "manifest": "mlg-ulb_creditcardfraud_manifest.json", "quality": "ulb_creditcard_fraud.json",
     "workflow": "fraud", "source_url": "https://www.kaggle.com/datasets/mlg-ulb/creditcardfraud",
     "organisation": "Kaggle (Worldline & ULB Machine Learning Group)"},
    {"id": "uci_default", "manifest": "uciml_default-of-credit-card-clients-dataset_manifest.json",
     "quality": "uci_credit_default.json", "workflow": "credit_risk",
     "source_url": "https://www.kaggle.com/datasets/uciml/default-of-credit-card-clients-dataset",
     "organisation": "UCI Machine Learning Repository (via Kaggle)"},
    {"id": "german_credit", "manifest": "german_credit_manifest.json", "quality": "german_credit.json",
     "workflow": "credit_risk",
     "source_url": "https://archive.ics.uci.edu/dataset/144/statlog+german+credit+data",
     "organisation": "UCI Machine Learning Repository"},
]

# Which registry entries are actually used by live API code paths.
# finmind_anomaly -> backend/app/services/anomaly_service.py (via ml/inference/anomaly_inference.py)
# selected forecasting entry -> backend/app/services/forecast_service.py (via ml/inference/forecast_inference.py)
_LIVE_ANOMALY = "finmind_anomaly"

_SOURCES = [
    "data/models/registry.json",
    "data/reports/training/forecasting_training_report.json",
    "data/reports/training/fraud_training_report.json",
    "data/reports/training/risk_training_report.json",
] + [f"data/manifests/{d['manifest']}" for d in DATASETS] + [
    f"data/reports/quality/{d['quality']}" for d in DATASETS
]

_lock = threading.Lock()
_cache: Optional[Tuple[Tuple[float, ...], Dict[str, Any]]] = None


def _path(rel: str) -> str:
    return os.path.join(_REPO_ROOT, rel)


def _load(rel: str) -> Optional[Any]:
    try:
        with open(_path(rel), encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return None


def _mtimes() -> Tuple[float, ...]:
    out = []
    for rel in _SOURCES:
        try:
            out.append(os.path.getmtime(_path(rel)))
        except OSError:
            out.append(-1.0)
    return tuple(out)


def _scalar_items(d: Optional[Dict[str, Any]]) -> Dict[str, Any]:
    """Keep simple values only (drop nested training logs)."""
    if not isinstance(d, dict):
        return {}
    return {k: v for k, v in d.items() if isinstance(v, (str, int, float, bool)) or v is None}


def _quality_summary(q: Optional[Dict[str, Any]]) -> Optional[Dict[str, Any]]:
    if not isinstance(q, dict):
        return None
    cb = q.get("class_balance") or {}
    return {
        "columns": q.get("columns"),
        "rows": q.get("rows"),
        "missing_total_cells": q.get("missing_total_cells"),
        "exact_duplicate_rows": q.get("exact_duplicate_rows"),
        "positive_rate": cb.get("positive_rate"),
        "target": cb.get("target"),
        "analyzed_at": q.get("analyzed_at"),
    }


def _source_text(manifest: Dict[str, Any]) -> str:
    src = str(manifest.get("source") or "")
    # strip a trailing URL; the URL is returned separately
    return src.split(" — http")[0].strip()


def _serving(name: str, entry: Dict[str, Any]) -> Dict[str, str]:
    status = entry.get("status")
    task = entry.get("task")
    if status == "deprecated":
        return {"state": "deprecated", "note": str(entry.get("deprecation_reason") or "Deprecated after audit.")}
    if name == _LIVE_ANOMALY:
        return {"state": "live", "note": "Loaded once per process by the anomaly service; combined with "
                                          "business-relative statistical evidence before anything is shown."}
    if task == "forecasting":
        if entry.get("selected"):
            return {"state": "live", "note": "Selected artifact loaded by the forecast service; it is not "
                                              "retrained on user requests."}
        if not entry.get("artifact_path"):
            return {"state": "baseline", "note": "Comparison baseline computed from the series; no artifact."}
        return {"state": "candidate", "note": "Trained and evaluated, not selected for serving."}
    if status == "evaluation_only":
        return {"state": "evaluation_only", "note": "Kept for comparison only."}
    serving = str(entry.get("serving") or "")
    if serving.startswith("artifact_only") or task == "credit_risk_classification":
        return {"state": "artifact_only", "note": serving or "Artifact only; no live API uses it."}
    if task == "fraud_detection":
        return {"state": "experimental", "note": "Supervised experiment on a public dataset; not called by "
                                                  "any live API route."}
    return {"state": str(status or "unknown"), "note": ""}


def _model(name: str, entry: Dict[str, Any]) -> Dict[str, Any]:
    hp = entry.get("hyperparameters") or {}
    training = hp.get("training") if isinstance(hp, dict) else None
    features = entry.get("features") or []
    return {
        "id": name,
        "model_type": entry.get("model_type"),
        "task": entry.get("task"),
        "dataset": entry.get("dataset"),
        "target": entry.get("target"),
        "status": entry.get("status"),
        "selected": bool(entry.get("selected")),
        "serving": _serving(name, entry),
        "version": entry.get("version"),
        "trained_at": entry.get("trained_at"),
        "feature_count": len(features) if isinstance(features, list) else None,
        "features_preview": [str(f) for f in features[:12]] if isinstance(features, list) else [],
        "hyperparameters": _scalar_items(hp),
        "training": _scalar_items(training),
        "metrics": entry.get("metrics") or {},
        "all_candidates_test_metrics": entry.get("all_candidates_test_metrics"),
        "leakage_audit_passed": (entry.get("leakage_audit") or {}).get("passed"),
    }


def _build() -> Dict[str, Any]:
    registry = _load("data/models/registry.json")
    if not isinstance(registry, dict):
        raise FileNotFoundError("data/models/registry.json is missing or unreadable")

    datasets = []
    for d in DATASETS:
        m = _load(f"data/manifests/{d['manifest']}") or {}
        q = _load(f"data/reports/quality/{d['quality']}")
        feats = m.get("features") or []
        datasets.append({
            "id": d["id"],
            "workflow": d["workflow"],
            "name": m.get("name"),
            "organisation": d["organisation"],
            "source": _source_text(m),
            "source_url": d["source_url"],
            "citation": m.get("citation"),
            "rows": m.get("rows"),
            "columns": m.get("columns"),
            "task": m.get("task"),
            "target": m.get("target"),
            "license": m.get("license"),
            "download_date": m.get("download_date"),
            "feature_count": len(feats) if isinstance(feats, list) else None,
            "features_preview": [str(f) for f in feats[:10]] if isinstance(feats, list) else [],
            "transformation_decisions": _scalar_items(m.get("transformation_decisions")),
            "prepared_note": m.get("prepared_note"),
            "quality": _quality_summary(q),
            "manifest_path": f"data/manifests/{d['manifest']}",
            "quality_report_path": f"data/reports/quality/{d['quality']}",
            "available": bool(m),
        })

    fc = _load("data/reports/training/forecasting_training_report.json") or {}
    fr = _load("data/reports/training/fraud_training_report.json") or {}
    rk = _load("data/reports/training/risk_training_report.json") or {}

    def _series(s: Dict[str, Any]) -> Dict[str, Any]:
        return {"days": s.get("days"), "date_range": s.get("date_range"), "windows": s.get("windows"),
                "leakage_audit_passed": (s.get("leakage_audit") or {}).get("passed")}

    def _fraud_split(block: Dict[str, Any]) -> Dict[str, Any]:
        split = block.get("split") or {}
        audit = block.get("duplicate_cross_split_audit") or {}
        return {"split": _scalar_items(split), "duplicate_audit_passed": audit.get("passed"),
                "row_identity_duplicates_total": audit.get("row_identity_duplicates_total")}

    training = {
        "forecasting": {
            "protocol": _scalar_items(fc.get("protocol")),
            "selection": fc.get("selection"),
            "random_seed": fc.get("random_seed"),
            "series": {k: _series(v) for k, v in (fc.get("series") or {}).items() if isinstance(v, dict)},
        },
        "fraud": {
            "split_fractions": fr.get("split_fractions"),
            "random_seed": fr.get("random_seed"),
            "paysim": _fraud_split(fr.get("paysim") or {}),
            "ulb": _fraud_split(fr.get("ulb") or {}),
        },
        "credit_risk": {"split_rule": rk.get("split_rule"), "random_seed": rk.get("random_seed")},
    }

    return {
        "datasets": datasets,
        "models": [_model(k, v) for k, v in registry.items() if isinstance(v, dict)],
        "training": training,
        "sources": _SOURCES,
    }


def get_summary() -> Dict[str, Any]:
    global _cache
    stamp = _mtimes()
    with _lock:
        if _cache is not None and _cache[0] == stamp:
            return _cache[1]
        data = _build()
        _cache = (stamp, data)
        return data


@router.get("/summary")
def intelligence_lab_summary(current_user: models.User = Depends(get_current_user)):
    """Datasets, models, training protocols and results from the repository files."""
    try:
        return get_summary()
    except FileNotFoundError as exc:
        raise HTTPException(status_code=503, detail=f"Project reports unavailable: {exc}")
