from fastapi import APIRouter, HTTPException, UploadFile, File, BackgroundTasks
from typing import List
from app.api.deps import CurrentUser, DbSession
from app.core.tenancy import tenant_scoped
import os, shutil, uuid
from datetime import datetime
from sqlalchemy import func
from .models import *
from .schemas import *

router = APIRouter()
UPLOAD_DIR = "app/uploads/evidence"
os.makedirs(UPLOAD_DIR, exist_ok=True)

@router.get("/dashboard", response_model=WarehouseDashboardOut)
def get_dashboard(current_user: CurrentUser, db: DbSession):
    exceptions = tenant_scoped(db.query(WarehouseMovementExceptionRedFlag), current_user).all()
    open_exc = sum(1 for e in exceptions if e.status.lower() not in ["closed", "resolved"])
    scopes = tenant_scoped(db.query(WarehouseMovementScopeAudit), current_user).all()
    coverage = 0.0
    if scopes:
        completed = sum(1 for s in scopes if s.status.lower() == "complete")
        coverage = round((completed / len(scopes)) * 100, 1)
    risk_score = "High" if open_exc > 10 else ("Medium" if open_exc > 0 else "Low")
    incidents = tenant_scoped(db.query(WarehouseMovementDamageIncident), current_user).all()
    date_counts = {}
    for inc in incidents:
        d = inc.date
        date_counts[d] = date_counts.get(d, 0) + 1
    sorted_dates = sorted(date_counts.keys())
    chart_data = [{"date": d, "incidents": date_counts[d]} for d in sorted_dates]

    # Damage causes
    cause_counts = {}
    for inc in incidents:
        c = inc.cause or "Other"
        cause_counts[c] = cause_counts.get(c, 0) + 1
    damage_causes = [{"name": c, "value": v} for c, v in cause_counts.items()]
    if not damage_causes:
        damage_causes = [{"name": "No Incidents", "value": 100}]

    # Dock to stock trend
    dock_items = tenant_scoped(db.query(WarehouseMovementDockToStock), current_user).all()
    dock_to_stock_trend = []
    if dock_items:
        # Group by first 3 letters of something, or just return top 7 recent items
        for item in dock_items[-7:]:
            day = item.gate_in[:10] if item.gate_in else "Day"
            dock_to_stock_trend.append({"day": day, "hours": item.time_hrs})
    if not dock_to_stock_trend:
        dock_to_stock_trend = [{"day": "N/A", "hours": 0}]

    return WarehouseDashboardOut(open_exceptions=open_exc, audit_coverage=coverage, risk_score=risk_score, trend="Stable", chart_data=chart_data, dock_to_stock_trend=dock_to_stock_trend, damage_causes=damage_causes)


@router.get("/dock-to-stock")
def list_DockToStock(current_user: CurrentUser, db: DbSession, page: int = 1, size: int = 10):
    q = tenant_scoped(db.query(WarehouseMovementDockToStock), current_user).order_by(WarehouseMovementDockToStock.id.desc())
    total = q.count()
    items = q.offset((page - 1) * size).limit(size).all()
    return { "items": [DockToStockOut.model_validate(i) for i in items], "total": total, "page": page, "size": size, "pages": (total + size - 1) // size if size > 0 else 1 }

@router.post("/dock-to-stock", response_model=DockToStockOut, status_code=201)
def create_DockToStock(body: DockToStockCreate, current_user: CurrentUser, db: DbSession):
    item = WarehouseMovementDockToStock(**body.model_dump(), tenant_id=current_user.tenant_id)
    db.add(item)
    db.commit()
    db.refresh(item)
    return DockToStockOut.model_validate(item)

@router.put("/dock-to-stock/{item_id}", response_model=DockToStockOut)
def update_DockToStock(item_id: int, body: DockToStockUpdate, current_user: CurrentUser, db: DbSession):
    item = tenant_scoped(db.query(WarehouseMovementDockToStock), current_user).filter(WarehouseMovementDockToStock.id == item_id).first()
    if not item: raise HTTPException(404, "Not found")
    update_data = body.model_dump(exclude_unset=True)
    for k, v in update_data.items(): setattr(item, k, v)
    db.commit()
    db.refresh(item)
    return DockToStockOut.model_validate(item)

@router.delete("/dock-to-stock/{item_id}", status_code=204)
def delete_DockToStock(item_id: int, current_user: CurrentUser, db: DbSession):
    item = tenant_scoped(db.query(WarehouseMovementDockToStock), current_user).filter(WarehouseMovementDockToStock.id == item_id).first()
    if not item: raise HTTPException(404, "Not found")
    db.delete(item)
    db.commit()
    return None

@router.get("/cross-dock")
def list_CrossDock(current_user: CurrentUser, db: DbSession, page: int = 1, size: int = 10):
    q = tenant_scoped(db.query(WarehouseMovementCrossDock), current_user).order_by(WarehouseMovementCrossDock.id.desc())
    total = q.count()
    items = q.offset((page - 1) * size).limit(size).all()
    return { "items": [CrossDockOut.model_validate(i) for i in items], "total": total, "page": page, "size": size, "pages": (total + size - 1) // size if size > 0 else 1 }

@router.post("/cross-dock", response_model=CrossDockOut, status_code=201)
def create_CrossDock(body: CrossDockCreate, current_user: CurrentUser, db: DbSession):
    item = WarehouseMovementCrossDock(**body.model_dump(), tenant_id=current_user.tenant_id)
    db.add(item)
    db.commit()
    db.refresh(item)
    return CrossDockOut.model_validate(item)

@router.put("/cross-dock/{item_id}", response_model=CrossDockOut)
def update_CrossDock(item_id: int, body: CrossDockUpdate, current_user: CurrentUser, db: DbSession):
    item = tenant_scoped(db.query(WarehouseMovementCrossDock), current_user).filter(WarehouseMovementCrossDock.id == item_id).first()
    if not item: raise HTTPException(404, "Not found")
    update_data = body.model_dump(exclude_unset=True)
    for k, v in update_data.items(): setattr(item, k, v)
    db.commit()
    db.refresh(item)
    return CrossDockOut.model_validate(item)

@router.delete("/cross-dock/{item_id}", status_code=204)
def delete_CrossDock(item_id: int, current_user: CurrentUser, db: DbSession):
    item = tenant_scoped(db.query(WarehouseMovementCrossDock), current_user).filter(WarehouseMovementCrossDock.id == item_id).first()
    if not item: raise HTTPException(404, "Not found")
    db.delete(item)
    db.commit()
    return None

@router.get("/cycle-count")
def list_CycleCount(current_user: CurrentUser, db: DbSession, page: int = 1, size: int = 10):
    q = tenant_scoped(db.query(WarehouseMovementCycleCount), current_user).order_by(WarehouseMovementCycleCount.id.desc())
    total = q.count()
    items = q.offset((page - 1) * size).limit(size).all()
    return { "items": [CycleCountOut.model_validate(i) for i in items], "total": total, "page": page, "size": size, "pages": (total + size - 1) // size if size > 0 else 1 }

@router.post("/cycle-count", response_model=CycleCountOut, status_code=201)
def create_CycleCount(body: CycleCountCreate, current_user: CurrentUser, db: DbSession):
    item = WarehouseMovementCycleCount(**body.model_dump(), tenant_id=current_user.tenant_id)
    db.add(item)
    db.commit()
    db.refresh(item)
    return CycleCountOut.model_validate(item)

@router.put("/cycle-count/{item_id}", response_model=CycleCountOut)
def update_CycleCount(item_id: int, body: CycleCountUpdate, current_user: CurrentUser, db: DbSession):
    item = tenant_scoped(db.query(WarehouseMovementCycleCount), current_user).filter(WarehouseMovementCycleCount.id == item_id).first()
    if not item: raise HTTPException(404, "Not found")
    update_data = body.model_dump(exclude_unset=True)
    for k, v in update_data.items(): setattr(item, k, v)
    db.commit()
    db.refresh(item)
    return CycleCountOut.model_validate(item)

@router.delete("/cycle-count/{item_id}", status_code=204)
def delete_CycleCount(item_id: int, current_user: CurrentUser, db: DbSession):
    item = tenant_scoped(db.query(WarehouseMovementCycleCount), current_user).filter(WarehouseMovementCycleCount.id == item_id).first()
    if not item: raise HTTPException(404, "Not found")
    db.delete(item)
    db.commit()
    return None

@router.get("/damage-incident")
def list_DamageIncident(current_user: CurrentUser, db: DbSession, page: int = 1, size: int = 10):
    q = tenant_scoped(db.query(WarehouseMovementDamageIncident), current_user).order_by(WarehouseMovementDamageIncident.id.desc())
    total = q.count()
    items = q.offset((page - 1) * size).limit(size).all()
    return { "items": [DamageIncidentOut.model_validate(i) for i in items], "total": total, "page": page, "size": size, "pages": (total + size - 1) // size if size > 0 else 1 }

@router.post("/damage-incident", response_model=DamageIncidentOut, status_code=201)
def create_DamageIncident(body: DamageIncidentCreate, current_user: CurrentUser, db: DbSession):
    item = WarehouseMovementDamageIncident(**body.model_dump(), tenant_id=current_user.tenant_id)
    db.add(item)
    db.commit()
    db.refresh(item)
    return DamageIncidentOut.model_validate(item)

@router.put("/damage-incident/{item_id}", response_model=DamageIncidentOut)
def update_DamageIncident(item_id: int, body: DamageIncidentUpdate, current_user: CurrentUser, db: DbSession):
    item = tenant_scoped(db.query(WarehouseMovementDamageIncident), current_user).filter(WarehouseMovementDamageIncident.id == item_id).first()
    if not item: raise HTTPException(404, "Not found")
    update_data = body.model_dump(exclude_unset=True)
    for k, v in update_data.items(): setattr(item, k, v)
    db.commit()
    db.refresh(item)
    return DamageIncidentOut.model_validate(item)

@router.delete("/damage-incident/{item_id}", status_code=204)
def delete_DamageIncident(item_id: int, current_user: CurrentUser, db: DbSession):
    item = tenant_scoped(db.query(WarehouseMovementDamageIncident), current_user).filter(WarehouseMovementDamageIncident.id == item_id).first()
    if not item: raise HTTPException(404, "Not found")
    db.delete(item)
    db.commit()
    return None

@router.get("/evidence-file")
def list_EvidenceFile(current_user: CurrentUser, db: DbSession, page: int = 1, size: int = 10):
    q = tenant_scoped(db.query(WarehouseEvidenceFile), current_user).order_by(WarehouseEvidenceFile.id.desc())
    total = q.count()
    items = q.offset((page - 1) * size).limit(size).all()
    return { "items": [EvidenceFileOut.model_validate(i) for i in items], "total": total, "page": page, "size": size, "pages": (total + size - 1) // size if size > 0 else 1 }

@router.post("/evidence-file/upload", response_model=EvidenceFileOut, status_code=201)
def create_EvidenceFile(file: UploadFile, current_user: CurrentUser, db: DbSession):
    name_lower = file.filename.lower() if file.filename else ""
    file_type = "Document"
    if name_lower.endswith(".pdf"): file_type = "PDF"
    elif name_lower.endswith((".xls", ".xlsx", ".csv")): file_type = "Spreadsheet"
    elif name_lower.endswith((".doc", ".docx")): file_type = "Word"
    ext = os.path.splitext(name_lower)[1]
    safe_name = f"{uuid.uuid4().hex}{ext}"
    file_path = os.path.join(UPLOAD_DIR, safe_name)
    with open(file_path, "wb") as buffer: shutil.copyfileobj(file.file, buffer)
    item = WarehouseEvidenceFile(name=file.filename or "unknown", type=file_type, uploaded_by=current_user.email, status="Pending Review", file_path=file_path, created_at=datetime.utcnow().isoformat(), tenant_id=current_user.tenant_id)
    db.add(item)
    db.commit()
    db.refresh(item)
    return EvidenceFileOut.model_validate(item)

@router.delete("/evidence-file/{item_id}", status_code=204)
def delete_EvidenceFile(item_id: int, current_user: CurrentUser, db: DbSession):
    item = tenant_scoped(db.query(WarehouseEvidenceFile), current_user).filter(WarehouseEvidenceFile.id == item_id).first()
    if not item: raise HTTPException(404, "Not found")
    db.delete(item)
    db.commit()
    return None

@router.get("/data-source")
def list_DataSource(current_user: CurrentUser, db: DbSession, page: int = 1, size: int = 10):
    q = tenant_scoped(db.query(WarehouseMovementDataSource), current_user).order_by(WarehouseMovementDataSource.id.desc())
    total = q.count()
    items = q.offset((page - 1) * size).limit(size).all()
    return { "items": [DataSourceOut.model_validate(i) for i in items], "total": total, "page": page, "size": size, "pages": (total + size - 1) // size if size > 0 else 1 }

@router.post("/data-source", response_model=DataSourceOut, status_code=201)
def create_DataSource(body: DataSourceCreate, current_user: CurrentUser, db: DbSession):
    item = WarehouseMovementDataSource(**body.model_dump(), tenant_id=current_user.tenant_id)
    db.add(item)
    db.commit()
    db.refresh(item)
    return DataSourceOut.model_validate(item)

@router.put("/data-source/{item_id}", response_model=DataSourceOut)
def update_DataSource(item_id: int, body: DataSourceUpdate, current_user: CurrentUser, db: DbSession):
    item = tenant_scoped(db.query(WarehouseMovementDataSource), current_user).filter(WarehouseMovementDataSource.id == item_id).first()
    if not item: raise HTTPException(404, "Not found")
    update_data = body.model_dump(exclude_unset=True)
    for k, v in update_data.items(): setattr(item, k, v)
    db.commit()
    db.refresh(item)
    return DataSourceOut.model_validate(item)

@router.delete("/data-source/{item_id}", status_code=204)
def delete_DataSource(item_id: int, current_user: CurrentUser, db: DbSession):
    item = tenant_scoped(db.query(WarehouseMovementDataSource), current_user).filter(WarehouseMovementDataSource.id == item_id).first()
    if not item: raise HTTPException(404, "Not found")
    db.delete(item)
    db.commit()
    return None

import time
from app.core.database import SessionLocal

def background_sync_task(item_id: int, user_id: int):
    # Simulate a long-running sync
    time.sleep(3)
    db = SessionLocal()
    try:
        from app.models.user import User
        user = db.get(User, user_id)
        if not user: return
        item = tenant_scoped(db.query(WarehouseMovementDataSource), user).filter(WarehouseMovementDataSource.id == item_id).first()
        if item:
            item.sync = f"Success - {datetime.utcnow().strftime('%Y-%m-%d %H:%M:%S')}"
            db.commit()
    finally:
        db.close()

@router.post("/data-source/{item_id}/sync", status_code=202)
def sync_DataSource(item_id: int, current_user: CurrentUser, db: DbSession, background_tasks: BackgroundTasks):
    item = tenant_scoped(db.query(WarehouseMovementDataSource), current_user).filter(WarehouseMovementDataSource.id == item_id).first()
    if not item: raise HTTPException(404, "Not found")
    item.sync = "Syncing..."
    db.commit()
    background_tasks.add_task(background_sync_task, item_id, current_user.id)
    return {"status": "sync started"}

@router.get("/exception-red-flag")
def list_ExceptionRedFlag(current_user: CurrentUser, db: DbSession, page: int = 1, size: int = 10):
    q = tenant_scoped(db.query(WarehouseMovementExceptionRedFlag), current_user).order_by(WarehouseMovementExceptionRedFlag.id.desc())
    total = q.count()
    items = q.offset((page - 1) * size).limit(size).all()
    return { "items": [ExceptionRedFlagOut.model_validate(i) for i in items], "total": total, "page": page, "size": size, "pages": (total + size - 1) // size if size > 0 else 1 }

@router.post("/exception-red-flag", response_model=ExceptionRedFlagOut, status_code=201)
def create_ExceptionRedFlag(body: ExceptionRedFlagCreate, current_user: CurrentUser, db: DbSession):
    item = WarehouseMovementExceptionRedFlag(**body.model_dump(), tenant_id=current_user.tenant_id)
    db.add(item)
    db.commit()
    db.refresh(item)
    return ExceptionRedFlagOut.model_validate(item)

@router.put("/exception-red-flag/{item_id}", response_model=ExceptionRedFlagOut)
def update_ExceptionRedFlag(item_id: int, body: ExceptionRedFlagUpdate, current_user: CurrentUser, db: DbSession):
    item = tenant_scoped(db.query(WarehouseMovementExceptionRedFlag), current_user).filter(WarehouseMovementExceptionRedFlag.id == item_id).first()
    if not item: raise HTTPException(404, "Not found")
    update_data = body.model_dump(exclude_unset=True)
    for k, v in update_data.items(): setattr(item, k, v)
    db.commit()
    db.refresh(item)
    return ExceptionRedFlagOut.model_validate(item)

@router.delete("/exception-red-flag/{item_id}", status_code=204)
def delete_ExceptionRedFlag(item_id: int, current_user: CurrentUser, db: DbSession):
    item = tenant_scoped(db.query(WarehouseMovementExceptionRedFlag), current_user).filter(WarehouseMovementExceptionRedFlag.id == item_id).first()
    if not item: raise HTTPException(404, "Not found")
    db.delete(item)
    db.commit()
    return None

@router.get("/fifofefo")
def list_FIFOFEFO(current_user: CurrentUser, db: DbSession, page: int = 1, size: int = 10):
    q = tenant_scoped(db.query(WarehouseMovementFIFOFEFO), current_user).order_by(WarehouseMovementFIFOFEFO.id.desc())
    total = q.count()
    items = q.offset((page - 1) * size).limit(size).all()
    return { "items": [FIFOFEFOOut.model_validate(i) for i in items], "total": total, "page": page, "size": size, "pages": (total + size - 1) // size if size > 0 else 1 }

@router.post("/fifofefo", response_model=FIFOFEFOOut, status_code=201)
def create_FIFOFEFO(body: FIFOFEFOCreate, current_user: CurrentUser, db: DbSession):
    item = WarehouseMovementFIFOFEFO(**body.model_dump(), tenant_id=current_user.tenant_id)
    db.add(item)
    db.commit()
    db.refresh(item)
    return FIFOFEFOOut.model_validate(item)

@router.put("/fifofefo/{item_id}", response_model=FIFOFEFOOut)
def update_FIFOFEFO(item_id: int, body: FIFOFEFOUpdate, current_user: CurrentUser, db: DbSession):
    item = tenant_scoped(db.query(WarehouseMovementFIFOFEFO), current_user).filter(WarehouseMovementFIFOFEFO.id == item_id).first()
    if not item: raise HTTPException(404, "Not found")
    update_data = body.model_dump(exclude_unset=True)
    for k, v in update_data.items(): setattr(item, k, v)
    db.commit()
    db.refresh(item)
    return FIFOFEFOOut.model_validate(item)

@router.delete("/fifofefo/{item_id}", status_code=204)
def delete_FIFOFEFO(item_id: int, current_user: CurrentUser, db: DbSession):
    item = tenant_scoped(db.query(WarehouseMovementFIFOFEFO), current_user).filter(WarehouseMovementFIFOFEFO.id == item_id).first()
    if not item: raise HTTPException(404, "Not found")
    db.delete(item)
    db.commit()
    return None

@router.get("/gate-entry")
def list_GateEntry(current_user: CurrentUser, db: DbSession, page: int = 1, size: int = 10):
    q = tenant_scoped(db.query(WarehouseMovementGateEntry), current_user).order_by(WarehouseMovementGateEntry.id.desc())
    total = q.count()
    items = q.offset((page - 1) * size).limit(size).all()
    return { "items": [GateEntryOut.model_validate(i) for i in items], "total": total, "page": page, "size": size, "pages": (total + size - 1) // size if size > 0 else 1 }

@router.post("/gate-entry", response_model=GateEntryOut, status_code=201)
def create_GateEntry(body: GateEntryCreate, current_user: CurrentUser, db: DbSession):
    item = WarehouseMovementGateEntry(**body.model_dump(), tenant_id=current_user.tenant_id)
    db.add(item)
    db.commit()
    db.refresh(item)
    return GateEntryOut.model_validate(item)

@router.put("/gate-entry/{item_id}", response_model=GateEntryOut)
def update_GateEntry(item_id: int, body: GateEntryUpdate, current_user: CurrentUser, db: DbSession):
    item = tenant_scoped(db.query(WarehouseMovementGateEntry), current_user).filter(WarehouseMovementGateEntry.id == item_id).first()
    if not item: raise HTTPException(404, "Not found")
    update_data = body.model_dump(exclude_unset=True)
    for k, v in update_data.items(): setattr(item, k, v)
    db.commit()
    db.refresh(item)
    return GateEntryOut.model_validate(item)

@router.delete("/gate-entry/{item_id}", status_code=204)
def delete_GateEntry(item_id: int, current_user: CurrentUser, db: DbSession):
    item = tenant_scoped(db.query(WarehouseMovementGateEntry), current_user).filter(WarehouseMovementGateEntry.id == item_id).first()
    if not item: raise HTTPException(404, "Not found")
    db.delete(item)
    db.commit()
    return None

@router.get("/manpower")
def list_Manpower(current_user: CurrentUser, db: DbSession, page: int = 1, size: int = 10):
    q = tenant_scoped(db.query(WarehouseMovementManpower), current_user).order_by(WarehouseMovementManpower.id.desc())
    total = q.count()
    items = q.offset((page - 1) * size).limit(size).all()
    return { "items": [ManpowerOut.model_validate(i) for i in items], "total": total, "page": page, "size": size, "pages": (total + size - 1) // size if size > 0 else 1 }

@router.post("/manpower", response_model=ManpowerOut, status_code=201)
def create_Manpower(body: ManpowerCreate, current_user: CurrentUser, db: DbSession):
    item = WarehouseMovementManpower(**body.model_dump(), tenant_id=current_user.tenant_id)
    db.add(item)
    db.commit()
    db.refresh(item)
    return ManpowerOut.model_validate(item)

@router.put("/manpower/{item_id}", response_model=ManpowerOut)
def update_Manpower(item_id: int, body: ManpowerUpdate, current_user: CurrentUser, db: DbSession):
    item = tenant_scoped(db.query(WarehouseMovementManpower), current_user).filter(WarehouseMovementManpower.id == item_id).first()
    if not item: raise HTTPException(404, "Not found")
    update_data = body.model_dump(exclude_unset=True)
    for k, v in update_data.items(): setattr(item, k, v)
    db.commit()
    db.refresh(item)
    return ManpowerOut.model_validate(item)

@router.delete("/manpower/{item_id}", status_code=204)
def delete_Manpower(item_id: int, current_user: CurrentUser, db: DbSession):
    item = tenant_scoped(db.query(WarehouseMovementManpower), current_user).filter(WarehouseMovementManpower.id == item_id).first()
    if not item: raise HTTPException(404, "Not found")
    db.delete(item)
    db.commit()
    return None

@router.get("/observation")
def list_Observation(current_user: CurrentUser, db: DbSession, page: int = 1, size: int = 10):
    q = tenant_scoped(db.query(WarehouseMovementObservation), current_user).order_by(WarehouseMovementObservation.id.desc())
    total = q.count()
    items = q.offset((page - 1) * size).limit(size).all()
    return { "items": [ObservationOut.model_validate(i) for i in items], "total": total, "page": page, "size": size, "pages": (total + size - 1) // size if size > 0 else 1 }

@router.post("/observation", response_model=ObservationOut, status_code=201)
def create_Observation(body: ObservationCreate, current_user: CurrentUser, db: DbSession):
    item = WarehouseMovementObservation(**body.model_dump(), tenant_id=current_user.tenant_id)
    db.add(item)
    db.commit()
    db.refresh(item)
    return ObservationOut.model_validate(item)

@router.put("/observation/{item_id}", response_model=ObservationOut)
def update_Observation(item_id: int, body: ObservationUpdate, current_user: CurrentUser, db: DbSession):
    item = tenant_scoped(db.query(WarehouseMovementObservation), current_user).filter(WarehouseMovementObservation.id == item_id).first()
    if not item: raise HTTPException(404, "Not found")
    update_data = body.model_dump(exclude_unset=True)
    for k, v in update_data.items(): setattr(item, k, v)
    db.commit()
    db.refresh(item)
    return ObservationOut.model_validate(item)

@router.delete("/observation/{item_id}", status_code=204)
def delete_Observation(item_id: int, current_user: CurrentUser, db: DbSession):
    item = tenant_scoped(db.query(WarehouseMovementObservation), current_user).filter(WarehouseMovementObservation.id == item_id).first()
    if not item: raise HTTPException(404, "Not found")
    db.delete(item)
    db.commit()
    return None

@router.get("/pick-pack")
def list_PickPack(current_user: CurrentUser, db: DbSession, page: int = 1, size: int = 10):
    q = tenant_scoped(db.query(WarehouseMovementPickPack), current_user).order_by(WarehouseMovementPickPack.id.desc())
    total = q.count()
    items = q.offset((page - 1) * size).limit(size).all()
    return { "items": [PickPackOut.model_validate(i) for i in items], "total": total, "page": page, "size": size, "pages": (total + size - 1) // size if size > 0 else 1 }

@router.post("/pick-pack", response_model=PickPackOut, status_code=201)
def create_PickPack(body: PickPackCreate, current_user: CurrentUser, db: DbSession):
    item = WarehouseMovementPickPack(**body.model_dump(), tenant_id=current_user.tenant_id)
    db.add(item)
    db.commit()
    db.refresh(item)
    return PickPackOut.model_validate(item)

@router.put("/pick-pack/{item_id}", response_model=PickPackOut)
def update_PickPack(item_id: int, body: PickPackUpdate, current_user: CurrentUser, db: DbSession):
    item = tenant_scoped(db.query(WarehouseMovementPickPack), current_user).filter(WarehouseMovementPickPack.id == item_id).first()
    if not item: raise HTTPException(404, "Not found")
    update_data = body.model_dump(exclude_unset=True)
    for k, v in update_data.items(): setattr(item, k, v)
    db.commit()
    db.refresh(item)
    return PickPackOut.model_validate(item)

@router.delete("/pick-pack/{item_id}", status_code=204)
def delete_PickPack(item_id: int, current_user: CurrentUser, db: DbSession):
    item = tenant_scoped(db.query(WarehouseMovementPickPack), current_user).filter(WarehouseMovementPickPack.id == item_id).first()
    if not item: raise HTTPException(404, "Not found")
    db.delete(item)
    db.commit()
    return None

@router.get("/putaway-accuracy")
def list_PutawayAccuracy(current_user: CurrentUser, db: DbSession, page: int = 1, size: int = 10):
    q = tenant_scoped(db.query(WarehouseMovementPutawayAccuracy), current_user).order_by(WarehouseMovementPutawayAccuracy.id.desc())
    total = q.count()
    items = q.offset((page - 1) * size).limit(size).all()
    return { "items": [PutawayAccuracyOut.model_validate(i) for i in items], "total": total, "page": page, "size": size, "pages": (total + size - 1) // size if size > 0 else 1 }

@router.post("/putaway-accuracy", response_model=PutawayAccuracyOut, status_code=201)
def create_PutawayAccuracy(body: PutawayAccuracyCreate, current_user: CurrentUser, db: DbSession):
    item = WarehouseMovementPutawayAccuracy(**body.model_dump(), tenant_id=current_user.tenant_id)
    db.add(item)
    db.commit()
    db.refresh(item)
    return PutawayAccuracyOut.model_validate(item)

@router.put("/putaway-accuracy/{item_id}", response_model=PutawayAccuracyOut)
def update_PutawayAccuracy(item_id: int, body: PutawayAccuracyUpdate, current_user: CurrentUser, db: DbSession):
    item = tenant_scoped(db.query(WarehouseMovementPutawayAccuracy), current_user).filter(WarehouseMovementPutawayAccuracy.id == item_id).first()
    if not item: raise HTTPException(404, "Not found")
    update_data = body.model_dump(exclude_unset=True)
    for k, v in update_data.items(): setattr(item, k, v)
    db.commit()
    db.refresh(item)
    return PutawayAccuracyOut.model_validate(item)

@router.delete("/putaway-accuracy/{item_id}", status_code=204)
def delete_PutawayAccuracy(item_id: int, current_user: CurrentUser, db: DbSession):
    item = tenant_scoped(db.query(WarehouseMovementPutawayAccuracy), current_user).filter(WarehouseMovementPutawayAccuracy.id == item_id).first()
    if not item: raise HTTPException(404, "Not found")
    db.delete(item)
    db.commit()
    return None

@router.get("/remediation")
def list_Remediation(current_user: CurrentUser, db: DbSession, page: int = 1, size: int = 10):
    q = tenant_scoped(db.query(WarehouseMovementRemediation), current_user).order_by(WarehouseMovementRemediation.id.desc())
    total = q.count()
    items = q.offset((page - 1) * size).limit(size).all()
    return { "items": [RemediationOut.model_validate(i) for i in items], "total": total, "page": page, "size": size, "pages": (total + size - 1) // size if size > 0 else 1 }

@router.post("/remediation", response_model=RemediationOut, status_code=201)
def create_Remediation(body: RemediationCreate, current_user: CurrentUser, db: DbSession):
    item = WarehouseMovementRemediation(**body.model_dump(), tenant_id=current_user.tenant_id)
    db.add(item)
    db.commit()
    db.refresh(item)
    return RemediationOut.model_validate(item)

@router.put("/remediation/{item_id}", response_model=RemediationOut)
def update_Remediation(item_id: int, body: RemediationUpdate, current_user: CurrentUser, db: DbSession):
    item = tenant_scoped(db.query(WarehouseMovementRemediation), current_user).filter(WarehouseMovementRemediation.id == item_id).first()
    if not item: raise HTTPException(404, "Not found")
    update_data = body.model_dump(exclude_unset=True)
    for k, v in update_data.items(): setattr(item, k, v)
    db.commit()
    db.refresh(item)
    return RemediationOut.model_validate(item)

@router.delete("/remediation/{item_id}", status_code=204)
def delete_Remediation(item_id: int, current_user: CurrentUser, db: DbSession):
    item = tenant_scoped(db.query(WarehouseMovementRemediation), current_user).filter(WarehouseMovementRemediation.id == item_id).first()
    if not item: raise HTTPException(404, "Not found")
    db.delete(item)
    db.commit()
    return None

@router.get("/return-rtv")
def list_ReturnRTV(current_user: CurrentUser, db: DbSession, page: int = 1, size: int = 10):
    q = tenant_scoped(db.query(WarehouseMovementReturnRTV), current_user).order_by(WarehouseMovementReturnRTV.id.desc())
    total = q.count()
    items = q.offset((page - 1) * size).limit(size).all()
    return { "items": [ReturnRTVOut.model_validate(i) for i in items], "total": total, "page": page, "size": size, "pages": (total + size - 1) // size if size > 0 else 1 }

@router.post("/return-rtv", response_model=ReturnRTVOut, status_code=201)
def create_ReturnRTV(body: ReturnRTVCreate, current_user: CurrentUser, db: DbSession):
    item = WarehouseMovementReturnRTV(**body.model_dump(), tenant_id=current_user.tenant_id)
    db.add(item)
    db.commit()
    db.refresh(item)
    return ReturnRTVOut.model_validate(item)

@router.put("/return-rtv/{item_id}", response_model=ReturnRTVOut)
def update_ReturnRTV(item_id: int, body: ReturnRTVUpdate, current_user: CurrentUser, db: DbSession):
    item = tenant_scoped(db.query(WarehouseMovementReturnRTV), current_user).filter(WarehouseMovementReturnRTV.id == item_id).first()
    if not item: raise HTTPException(404, "Not found")
    update_data = body.model_dump(exclude_unset=True)
    for k, v in update_data.items(): setattr(item, k, v)
    db.commit()
    db.refresh(item)
    return ReturnRTVOut.model_validate(item)

@router.delete("/return-rtv/{item_id}", status_code=204)
def delete_ReturnRTV(item_id: int, current_user: CurrentUser, db: DbSession):
    item = tenant_scoped(db.query(WarehouseMovementReturnRTV), current_user).filter(WarehouseMovementReturnRTV.id == item_id).first()
    if not item: raise HTTPException(404, "Not found")
    db.delete(item)
    db.commit()
    return None

@router.get("/risk-control")
def list_RiskControl(current_user: CurrentUser, db: DbSession, page: int = 1, size: int = 10):
    q = tenant_scoped(db.query(WarehouseMovementRiskControl), current_user).order_by(WarehouseMovementRiskControl.id.desc())
    total = q.count()
    items = q.offset((page - 1) * size).limit(size).all()
    return { "items": [RiskControlOut.model_validate(i) for i in items], "total": total, "page": page, "size": size, "pages": (total + size - 1) // size if size > 0 else 1 }

@router.post("/risk-control", response_model=RiskControlOut, status_code=201)
def create_RiskControl(body: RiskControlCreate, current_user: CurrentUser, db: DbSession):
    item = WarehouseMovementRiskControl(**body.model_dump(), tenant_id=current_user.tenant_id)
    db.add(item)
    db.commit()
    db.refresh(item)
    return RiskControlOut.model_validate(item)

@router.put("/risk-control/{item_id}", response_model=RiskControlOut)
def update_RiskControl(item_id: int, body: RiskControlUpdate, current_user: CurrentUser, db: DbSession):
    item = tenant_scoped(db.query(WarehouseMovementRiskControl), current_user).filter(WarehouseMovementRiskControl.id == item_id).first()
    if not item: raise HTTPException(404, "Not found")
    update_data = body.model_dump(exclude_unset=True)
    for k, v in update_data.items(): setattr(item, k, v)
    db.commit()
    db.refresh(item)
    return RiskControlOut.model_validate(item)

@router.delete("/risk-control/{item_id}", status_code=204)
def delete_RiskControl(item_id: int, current_user: CurrentUser, db: DbSession):
    item = tenant_scoped(db.query(WarehouseMovementRiskControl), current_user).filter(WarehouseMovementRiskControl.id == item_id).first()
    if not item: raise HTTPException(404, "Not found")
    db.delete(item)
    db.commit()
    return None

@router.get("/scope-audit")
def list_ScopeAudit(current_user: CurrentUser, db: DbSession, page: int = 1, size: int = 10):
    q = tenant_scoped(db.query(WarehouseMovementScopeAudit), current_user).order_by(WarehouseMovementScopeAudit.id.desc())
    total = q.count()
    items = q.offset((page - 1) * size).limit(size).all()
    return { "items": [ScopeAuditOut.model_validate(i) for i in items], "total": total, "page": page, "size": size, "pages": (total + size - 1) // size if size > 0 else 1 }

@router.post("/scope-audit", response_model=ScopeAuditOut, status_code=201)
def create_ScopeAudit(body: ScopeAuditCreate, current_user: CurrentUser, db: DbSession):
    item = WarehouseMovementScopeAudit(**body.model_dump(), tenant_id=current_user.tenant_id)
    db.add(item)
    db.commit()
    db.refresh(item)
    return ScopeAuditOut.model_validate(item)

@router.put("/scope-audit/{item_id}", response_model=ScopeAuditOut)
def update_ScopeAudit(item_id: int, body: ScopeAuditUpdate, current_user: CurrentUser, db: DbSession):
    item = tenant_scoped(db.query(WarehouseMovementScopeAudit), current_user).filter(WarehouseMovementScopeAudit.id == item_id).first()
    if not item: raise HTTPException(404, "Not found")
    update_data = body.model_dump(exclude_unset=True)
    for k, v in update_data.items(): setattr(item, k, v)
    db.commit()
    db.refresh(item)
    return ScopeAuditOut.model_validate(item)

@router.delete("/scope-audit/{item_id}", status_code=204)
def delete_ScopeAudit(item_id: int, current_user: CurrentUser, db: DbSession):
    item = tenant_scoped(db.query(WarehouseMovementScopeAudit), current_user).filter(WarehouseMovementScopeAudit.id == item_id).first()
    if not item: raise HTTPException(404, "Not found")
    db.delete(item)
    db.commit()
    return None

@router.get("/security-cctv")
def list_SecurityCCTV(current_user: CurrentUser, db: DbSession, page: int = 1, size: int = 10):
    q = tenant_scoped(db.query(WarehouseMovementSecurityCCTV), current_user).order_by(WarehouseMovementSecurityCCTV.id.desc())
    total = q.count()
    items = q.offset((page - 1) * size).limit(size).all()
    return { "items": [SecurityCCTVOut.model_validate(i) for i in items], "total": total, "page": page, "size": size, "pages": (total + size - 1) // size if size > 0 else 1 }

@router.post("/security-cctv", response_model=SecurityCCTVOut, status_code=201)
def create_SecurityCCTV(body: SecurityCCTVCreate, current_user: CurrentUser, db: DbSession):
    item = WarehouseMovementSecurityCCTV(**body.model_dump(), tenant_id=current_user.tenant_id)
    db.add(item)
    db.commit()
    db.refresh(item)
    return SecurityCCTVOut.model_validate(item)

@router.put("/security-cctv/{item_id}", response_model=SecurityCCTVOut)
def update_SecurityCCTV(item_id: int, body: SecurityCCTVUpdate, current_user: CurrentUser, db: DbSession):
    item = tenant_scoped(db.query(WarehouseMovementSecurityCCTV), current_user).filter(WarehouseMovementSecurityCCTV.id == item_id).first()
    if not item: raise HTTPException(404, "Not found")
    update_data = body.model_dump(exclude_unset=True)
    for k, v in update_data.items(): setattr(item, k, v)
    db.commit()
    db.refresh(item)
    return SecurityCCTVOut.model_validate(item)

@router.delete("/security-cctv/{item_id}", status_code=204)
def delete_SecurityCCTV(item_id: int, current_user: CurrentUser, db: DbSession):
    item = tenant_scoped(db.query(WarehouseMovementSecurityCCTV), current_user).filter(WarehouseMovementSecurityCCTV.id == item_id).first()
    if not item: raise HTTPException(404, "Not found")
    db.delete(item)
    db.commit()
    return None

@router.get("/slotting")
def list_Slotting(current_user: CurrentUser, db: DbSession, page: int = 1, size: int = 10):
    q = tenant_scoped(db.query(WarehouseMovementSlotting), current_user).order_by(WarehouseMovementSlotting.id.desc())
    total = q.count()
    items = q.offset((page - 1) * size).limit(size).all()
    return { "items": [SlottingOut.model_validate(i) for i in items], "total": total, "page": page, "size": size, "pages": (total + size - 1) // size if size > 0 else 1 }

@router.post("/slotting", response_model=SlottingOut, status_code=201)
def create_Slotting(body: SlottingCreate, current_user: CurrentUser, db: DbSession):
    item = WarehouseMovementSlotting(**body.model_dump(), tenant_id=current_user.tenant_id)
    db.add(item)
    db.commit()
    db.refresh(item)
    return SlottingOut.model_validate(item)

@router.put("/slotting/{item_id}", response_model=SlottingOut)
def update_Slotting(item_id: int, body: SlottingUpdate, current_user: CurrentUser, db: DbSession):
    item = tenant_scoped(db.query(WarehouseMovementSlotting), current_user).filter(WarehouseMovementSlotting.id == item_id).first()
    if not item: raise HTTPException(404, "Not found")
    update_data = body.model_dump(exclude_unset=True)
    for k, v in update_data.items(): setattr(item, k, v)
    db.commit()
    db.refresh(item)
    return SlottingOut.model_validate(item)

@router.delete("/slotting/{item_id}", status_code=204)
def delete_Slotting(item_id: int, current_user: CurrentUser, db: DbSession):
    item = tenant_scoped(db.query(WarehouseMovementSlotting), current_user).filter(WarehouseMovementSlotting.id == item_id).first()
    if not item: raise HTTPException(404, "Not found")
    db.delete(item)
    db.commit()
    return None

@router.get("/space-bin")
def list_SpaceBin(current_user: CurrentUser, db: DbSession, page: int = 1, size: int = 10):
    q = tenant_scoped(db.query(WarehouseMovementSpaceBin), current_user).order_by(WarehouseMovementSpaceBin.id.desc())
    total = q.count()
    items = q.offset((page - 1) * size).limit(size).all()
    return { "items": [SpaceBinOut.model_validate(i) for i in items], "total": total, "page": page, "size": size, "pages": (total + size - 1) // size if size > 0 else 1 }

@router.post("/space-bin", response_model=SpaceBinOut, status_code=201)
def create_SpaceBin(body: SpaceBinCreate, current_user: CurrentUser, db: DbSession):
    item = WarehouseMovementSpaceBin(**body.model_dump(), tenant_id=current_user.tenant_id)
    db.add(item)
    db.commit()
    db.refresh(item)
    return SpaceBinOut.model_validate(item)

@router.put("/space-bin/{item_id}", response_model=SpaceBinOut)
def update_SpaceBin(item_id: int, body: SpaceBinUpdate, current_user: CurrentUser, db: DbSession):
    item = tenant_scoped(db.query(WarehouseMovementSpaceBin), current_user).filter(WarehouseMovementSpaceBin.id == item_id).first()
    if not item: raise HTTPException(404, "Not found")
    update_data = body.model_dump(exclude_unset=True)
    for k, v in update_data.items(): setattr(item, k, v)
    db.commit()
    db.refresh(item)
    return SpaceBinOut.model_validate(item)

@router.delete("/space-bin/{item_id}", status_code=204)
def delete_SpaceBin(item_id: int, current_user: CurrentUser, db: DbSession):
    item = tenant_scoped(db.query(WarehouseMovementSpaceBin), current_user).filter(WarehouseMovementSpaceBin.id == item_id).first()
    if not item: raise HTTPException(404, "Not found")
    db.delete(item)
    db.commit()
    return None

@router.get("/test-analytics")
def list_TestAnalytics(current_user: CurrentUser, db: DbSession, page: int = 1, size: int = 10):
    q = tenant_scoped(db.query(WarehouseMovementTestAnalytics), current_user).order_by(WarehouseMovementTestAnalytics.id.desc())
    total = q.count()
    items = q.offset((page - 1) * size).limit(size).all()
    return { "items": [TestAnalyticsOut.model_validate(i) for i in items], "total": total, "page": page, "size": size, "pages": (total + size - 1) // size if size > 0 else 1 }

@router.post("/test-analytics", response_model=TestAnalyticsOut, status_code=201)
def create_TestAnalytics(body: TestAnalyticsCreate, current_user: CurrentUser, db: DbSession):
    item = WarehouseMovementTestAnalytics(**body.model_dump(), tenant_id=current_user.tenant_id)
    db.add(item)
    db.commit()
    db.refresh(item)
    return TestAnalyticsOut.model_validate(item)

@router.put("/test-analytics/{item_id}", response_model=TestAnalyticsOut)
def update_TestAnalytics(item_id: int, body: TestAnalyticsUpdate, current_user: CurrentUser, db: DbSession):
    item = tenant_scoped(db.query(WarehouseMovementTestAnalytics), current_user).filter(WarehouseMovementTestAnalytics.id == item_id).first()
    if not item: raise HTTPException(404, "Not found")
    update_data = body.model_dump(exclude_unset=True)
    for k, v in update_data.items(): setattr(item, k, v)
    db.commit()
    db.refresh(item)
    return TestAnalyticsOut.model_validate(item)

@router.delete("/test-analytics/{item_id}", status_code=204)
def delete_TestAnalytics(item_id: int, current_user: CurrentUser, db: DbSession):
    item = tenant_scoped(db.query(WarehouseMovementTestAnalytics), current_user).filter(WarehouseMovementTestAnalytics.id == item_id).first()
    if not item: raise HTTPException(404, "Not found")
    db.delete(item)
    db.commit()
    return None

@router.get("/third-pl")
def list_ThirdPL(current_user: CurrentUser, db: DbSession, page: int = 1, size: int = 10):
    q = tenant_scoped(db.query(WarehouseMovementThirdPL), current_user).order_by(WarehouseMovementThirdPL.id.desc())
    total = q.count()
    items = q.offset((page - 1) * size).limit(size).all()
    return { "items": [ThirdPLOut.model_validate(i) for i in items], "total": total, "page": page, "size": size, "pages": (total + size - 1) // size if size > 0 else 1 }

@router.post("/third-pl", response_model=ThirdPLOut, status_code=201)
def create_ThirdPL(body: ThirdPLCreate, current_user: CurrentUser, db: DbSession):
    item = WarehouseMovementThirdPL(**body.model_dump(), tenant_id=current_user.tenant_id)
    db.add(item)
    db.commit()
    db.refresh(item)
    return ThirdPLOut.model_validate(item)

@router.put("/third-pl/{item_id}", response_model=ThirdPLOut)
def update_ThirdPL(item_id: int, body: ThirdPLUpdate, current_user: CurrentUser, db: DbSession):
    item = tenant_scoped(db.query(WarehouseMovementThirdPL), current_user).filter(WarehouseMovementThirdPL.id == item_id).first()
    if not item: raise HTTPException(404, "Not found")
    update_data = body.model_dump(exclude_unset=True)
    for k, v in update_data.items(): setattr(item, k, v)
    db.commit()
    db.refresh(item)
    return ThirdPLOut.model_validate(item)

@router.delete("/third-pl/{item_id}", status_code=204)
def delete_ThirdPL(item_id: int, current_user: CurrentUser, db: DbSession):
    item = tenant_scoped(db.query(WarehouseMovementThirdPL), current_user).filter(WarehouseMovementThirdPL.id == item_id).first()
    if not item: raise HTTPException(404, "Not found")
    db.delete(item)
    db.commit()
    return None

@router.get("/unauthorised-movement")
def list_UnauthorisedMovement(current_user: CurrentUser, db: DbSession, page: int = 1, size: int = 10):
    q = tenant_scoped(db.query(WarehouseMovementUnauthorisedMovement), current_user).order_by(WarehouseMovementUnauthorisedMovement.id.desc())
    total = q.count()
    items = q.offset((page - 1) * size).limit(size).all()
    return { "items": [UnauthorisedMovementOut.model_validate(i) for i in items], "total": total, "page": page, "size": size, "pages": (total + size - 1) // size if size > 0 else 1 }

@router.post("/unauthorised-movement", response_model=UnauthorisedMovementOut, status_code=201)
def create_UnauthorisedMovement(body: UnauthorisedMovementCreate, current_user: CurrentUser, db: DbSession):
    item = WarehouseMovementUnauthorisedMovement(**body.model_dump(), tenant_id=current_user.tenant_id)
    db.add(item)
    db.commit()
    db.refresh(item)
    return UnauthorisedMovementOut.model_validate(item)

@router.put("/unauthorised-movement/{item_id}", response_model=UnauthorisedMovementOut)
def update_UnauthorisedMovement(item_id: int, body: UnauthorisedMovementUpdate, current_user: CurrentUser, db: DbSession):
    item = tenant_scoped(db.query(WarehouseMovementUnauthorisedMovement), current_user).filter(WarehouseMovementUnauthorisedMovement.id == item_id).first()
    if not item: raise HTTPException(404, "Not found")
    update_data = body.model_dump(exclude_unset=True)
    for k, v in update_data.items(): setattr(item, k, v)
    db.commit()
    db.refresh(item)
    return UnauthorisedMovementOut.model_validate(item)

@router.delete("/unauthorised-movement/{item_id}", status_code=204)
def delete_UnauthorisedMovement(item_id: int, current_user: CurrentUser, db: DbSession):
    item = tenant_scoped(db.query(WarehouseMovementUnauthorisedMovement), current_user).filter(WarehouseMovementUnauthorisedMovement.id == item_id).first()
    if not item: raise HTTPException(404, "Not found")
    db.delete(item)
    db.commit()
    return None
