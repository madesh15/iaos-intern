from pydantic import BaseModel
from typing import Optional, List

class ItemCreate(BaseModel):
    title: str
    notes: str = ""

class ItemOut(BaseModel):
    id: int
    title: str
    notes: str
    model_config = {"from_attributes": True}

class ItemUpdate(BaseModel):
    title: Optional[str] = None
    notes: Optional[str] = None

class DashboardChartData(BaseModel):
    date: str
    incidents: int

class DockToStockTrendData(BaseModel):
    day: str
    hours: float

class DamageCauseData(BaseModel):
    name: str
    value: int

class WarehouseDashboardOut(BaseModel):
    open_exceptions: int
    audit_coverage: float
    risk_score: str
    trend: str
    chart_data: List[DashboardChartData]
    dock_to_stock_trend: List[DockToStockTrendData]
    damage_causes: List[DamageCauseData]

class DockToStockCreate(BaseModel):
    grn: str
    gate_in: str
    putaway: str
    time_hrs: float
    breach: bool

class DockToStockOut(DockToStockCreate):
    id: int
    model_config = {"from_attributes": True}

class DockToStockUpdate(BaseModel):
    grn: Optional[str] = None
    gate_in: Optional[str] = None
    putaway: Optional[str] = None
    time_hrs: Optional[float] = None
    breach: Optional[bool] = None

class CrossDockCreate(BaseModel):
    tx_id: str
    inward_doc: str
    outward_doc: str
    is_complete: bool

class CrossDockOut(CrossDockCreate):
    id: int
    model_config = {"from_attributes": True}

class CrossDockUpdate(BaseModel):
    tx_id: Optional[str] = None
    inward_doc: Optional[str] = None
    outward_doc: Optional[str] = None
    is_complete: Optional[bool] = None

class CycleCountCreate(BaseModel):
    item: str
    system_qty: float
    count_qty: float
    variance: float

class CycleCountOut(CycleCountCreate):
    id: int
    model_config = {"from_attributes": True}

class CycleCountUpdate(BaseModel):
    item: Optional[str] = None
    system_qty: Optional[float] = None
    count_qty: Optional[float] = None
    variance: Optional[float] = None

class DamageIncidentCreate(BaseModel):
    incident_id: str
    item: str
    cause: str
    value: float
    date: str

class DamageIncidentOut(DamageIncidentCreate):
    id: int
    model_config = {"from_attributes": True}

class DamageIncidentUpdate(BaseModel):
    incident_id: Optional[str] = None
    item: Optional[str] = None
    cause: Optional[str] = None
    value: Optional[float] = None
    date: Optional[str] = None

class EvidenceFileCreate(BaseModel):
    name: str
    type: str
    uploaded_by: str
    status: str
    file_path: str
    created_at: str

class EvidenceFileOut(EvidenceFileCreate):
    id: int
    model_config = {"from_attributes": True}

class EvidenceFileUpdate(BaseModel):
    name: Optional[str] = None
    type: Optional[str] = None
    uploaded_by: Optional[str] = None
    status: Optional[str] = None
    file_path: Optional[str] = None
    created_at: Optional[str] = None

class DataSourceCreate(BaseModel):
    name: str
    type: str
    status: str
    sync: str

class DataSourceOut(DataSourceCreate):
    id: int
    model_config = {"from_attributes": True}

class DataSourceUpdate(BaseModel):
    name: Optional[str] = None
    type: Optional[str] = None
    status: Optional[str] = None
    sync: Optional[str] = None

class ExceptionRedFlagCreate(BaseModel):
    exception_id: str
    type: str
    details: str
    status: str
    notes: str

class ExceptionRedFlagOut(ExceptionRedFlagCreate):
    id: int
    model_config = {"from_attributes": True}

class ExceptionRedFlagUpdate(BaseModel):
    exception_id: Optional[str] = None
    type: Optional[str] = None
    details: Optional[str] = None
    status: Optional[str] = None
    notes: Optional[str] = None

class FIFOFEFOCreate(BaseModel):
    issue_id: str
    item: str
    picked_batch: str
    older_batch: str
    risk: str

class FIFOFEFOOut(FIFOFEFOCreate):
    id: int
    model_config = {"from_attributes": True}

class FIFOFEFOUpdate(BaseModel):
    issue_id: Optional[str] = None
    item: Optional[str] = None
    picked_batch: Optional[str] = None
    older_batch: Optional[str] = None
    risk: Optional[str] = None

class GateEntryCreate(BaseModel):
    gate_id: str
    grn: str
    vehicle: str
    status: str
    reason: str

class GateEntryOut(GateEntryCreate):
    id: int
    model_config = {"from_attributes": True}

class GateEntryUpdate(BaseModel):
    gate_id: Optional[str] = None
    grn: Optional[str] = None
    vehicle: Optional[str] = None
    status: Optional[str] = None
    reason: Optional[str] = None

class ManpowerCreate(BaseModel):
    shift: str
    worker: str
    lines: float
    hrs: float
    cost_per_worker: float

class ManpowerOut(ManpowerCreate):
    id: int
    model_config = {"from_attributes": True}

class ManpowerUpdate(BaseModel):
    shift: Optional[str] = None
    worker: Optional[str] = None
    lines: Optional[float] = None
    hrs: Optional[float] = None
    cost_per_worker: Optional[float] = None

class ObservationCreate(BaseModel):
    observation_id: str
    title: str
    severity: str
    routing: str

class ObservationOut(ObservationCreate):
    id: int
    model_config = {"from_attributes": True}

class ObservationUpdate(BaseModel):
    observation_id: Optional[str] = None
    title: Optional[str] = None
    severity: Optional[str] = None
    routing: Optional[str] = None

class PickPackCreate(BaseModel):
    order_id: str
    pick: str
    pack: str
    dispatch: str
    error_details: str

class PickPackOut(PickPackCreate):
    id: int
    model_config = {"from_attributes": True}

class PickPackUpdate(BaseModel):
    order_id: Optional[str] = None
    pick: Optional[str] = None
    pack: Optional[str] = None
    dispatch: Optional[str] = None
    error_details: Optional[str] = None

class PutawayAccuracyCreate(BaseModel):
    task_id: str
    item: str
    expected: str
    actual: str
    status: str

class PutawayAccuracyOut(PutawayAccuracyCreate):
    id: int
    model_config = {"from_attributes": True}

class PutawayAccuracyUpdate(BaseModel):
    task_id: Optional[str] = None
    item: Optional[str] = None
    expected: Optional[str] = None
    actual: Optional[str] = None
    status: Optional[str] = None

class RemediationCreate(BaseModel):
    action_id: str
    finding: str
    action: str
    owner: str
    due: str
    status: str

class RemediationOut(RemediationCreate):
    id: int
    model_config = {"from_attributes": True}

class RemediationUpdate(BaseModel):
    action_id: Optional[str] = None
    finding: Optional[str] = None
    action: Optional[str] = None
    owner: Optional[str] = None
    due: Optional[str] = None
    status: Optional[str] = None

class ReturnRTVCreate(BaseModel):
    rtv_id: str
    vendor: str
    item: str
    status: str

class ReturnRTVOut(ReturnRTVCreate):
    id: int
    model_config = {"from_attributes": True}

class ReturnRTVUpdate(BaseModel):
    rtv_id: Optional[str] = None
    vendor: Optional[str] = None
    item: Optional[str] = None
    status: Optional[str] = None

class RiskControlCreate(BaseModel):
    risk_id: str
    risk: str
    control: str
    assertion: str
    owner: str

class RiskControlOut(RiskControlCreate):
    id: int
    model_config = {"from_attributes": True}

class RiskControlUpdate(BaseModel):
    risk_id: Optional[str] = None
    risk: Optional[str] = None
    control: Optional[str] = None
    assertion: Optional[str] = None
    owner: Optional[str] = None

class ScopeAuditCreate(BaseModel):
    entity: str
    process: str
    status: str

class ScopeAuditOut(ScopeAuditCreate):
    id: int
    model_config = {"from_attributes": True}

class ScopeAuditUpdate(BaseModel):
    entity: Optional[str] = None
    process: Optional[str] = None
    status: Optional[str] = None

class SecurityCCTVCreate(BaseModel):
    zone: str
    coverage: str
    status: str

class SecurityCCTVOut(SecurityCCTVCreate):
    id: int
    model_config = {"from_attributes": True}

class SecurityCCTVUpdate(BaseModel):
    zone: Optional[str] = None
    coverage: Optional[str] = None
    status: Optional[str] = None

class SlottingCreate(BaseModel):
    item: str
    velocity: str
    current_zone: str
    suggestion: str

class SlottingOut(SlottingCreate):
    id: int
    model_config = {"from_attributes": True}

class SlottingUpdate(BaseModel):
    item: Optional[str] = None
    velocity: Optional[str] = None
    current_zone: Optional[str] = None
    suggestion: Optional[str] = None

class SpaceBinCreate(BaseModel):
    bin: str
    zone: str
    util: float

class SpaceBinOut(SpaceBinCreate):
    id: int
    model_config = {"from_attributes": True}

class SpaceBinUpdate(BaseModel):
    bin: Optional[str] = None
    zone: Optional[str] = None
    util: Optional[float] = None

class TestAnalyticsCreate(BaseModel):
    rule_id: str
    name: str
    threshold: str
    unit: str
    active: bool

class TestAnalyticsOut(TestAnalyticsCreate):
    id: int
    model_config = {"from_attributes": True}

class TestAnalyticsUpdate(BaseModel):
    rule_id: Optional[str] = None
    name: Optional[str] = None
    threshold: Optional[str] = None
    unit: Optional[str] = None
    active: Optional[bool] = None

class ThirdPLCreate(BaseModel):
    item: str
    our_qty: float
    third_pl_qty: float
    variance: float

class ThirdPLOut(ThirdPLCreate):
    id: int
    model_config = {"from_attributes": True}

class ThirdPLUpdate(BaseModel):
    item: Optional[str] = None
    our_qty: Optional[float] = None
    third_pl_qty: Optional[float] = None
    variance: Optional[float] = None

class UnauthorisedMovementCreate(BaseModel):
    movement_id: str
    item: str
    from_zone: str
    to_zone: str
    severity: str
    date: str

class UnauthorisedMovementOut(UnauthorisedMovementCreate):
    id: int
    model_config = {"from_attributes": True}

class UnauthorisedMovementUpdate(BaseModel):
    movement_id: Optional[str] = None
    item: Optional[str] = None
    from_zone: Optional[str] = None
    to_zone: Optional[str] = None
    severity: Optional[str] = None
    date: Optional[str] = None

