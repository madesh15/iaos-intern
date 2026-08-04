from sqlalchemy import String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base
from app.core.tenancy import TenantMixin


class WarehouseMovementDockToStock(Base, TenantMixin):
    __tablename__ = "mod_warehouse_movement_dock_to_stock"
    id: Mapped[int] = mapped_column(primary_key=True)
    grn: Mapped[str] = mapped_column(String(255))
    gate_in: Mapped[str] = mapped_column(String(255))
    putaway: Mapped[str] = mapped_column(String(255))
    time_hrs: Mapped[float] = mapped_column()
    breach: Mapped[bool] = mapped_column(default=False)

class WarehouseMovementCrossDock(Base, TenantMixin):
    __tablename__ = "mod_warehouse_movement_cross_dock"
    id: Mapped[int] = mapped_column(primary_key=True)
    tx_id: Mapped[str] = mapped_column(String(255))
    inward_doc: Mapped[str] = mapped_column(String(255))
    outward_doc: Mapped[str] = mapped_column(String(255))
    is_complete: Mapped[bool] = mapped_column(default=False)

class WarehouseMovementCycleCount(Base, TenantMixin):
    __tablename__ = "mod_warehouse_movement_cycle_count"
    id: Mapped[int] = mapped_column(primary_key=True)
    item: Mapped[str] = mapped_column(String(255))
    system_qty: Mapped[float] = mapped_column()
    count_qty: Mapped[float] = mapped_column()
    variance: Mapped[float] = mapped_column()

class WarehouseMovementDamageIncident(Base, TenantMixin):
    __tablename__ = "mod_warehouse_movement_damage_incident"
    id: Mapped[int] = mapped_column(primary_key=True)
    incident_id: Mapped[str] = mapped_column(String(255))
    item: Mapped[str] = mapped_column(String(255))
    cause: Mapped[str] = mapped_column(String(255))
    value: Mapped[float] = mapped_column()
    date: Mapped[str] = mapped_column(String(255))

class WarehouseEvidenceFile(Base, TenantMixin):
    __tablename__ = "mod_warehouse_movement_evidence_file"
    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(255))
    type: Mapped[str] = mapped_column(String(255))
    uploaded_by: Mapped[str] = mapped_column(String(255))
    status: Mapped[str] = mapped_column(String(255), default="Pending Review")
    file_path: Mapped[str] = mapped_column(Text)
    created_at: Mapped[str] = mapped_column(String(255))


class WarehouseMovementDataSource(Base, TenantMixin):
    __tablename__ = "mod_warehouse_movement_data_source"
    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(255))
    type: Mapped[str] = mapped_column(String(255))
    status: Mapped[str] = mapped_column(String(255))
    sync: Mapped[str] = mapped_column(String(255))

class WarehouseMovementExceptionRedFlag(Base, TenantMixin):
    __tablename__ = "mod_warehouse_movement_exception_red_flag"
    id: Mapped[int] = mapped_column(primary_key=True)
    exception_id: Mapped[str] = mapped_column(String(255))
    type: Mapped[str] = mapped_column(String(255))
    details: Mapped[str] = mapped_column(String(255))
    status: Mapped[str] = mapped_column(String(255))
    notes: Mapped[str] = mapped_column(String(255))

class WarehouseMovementFIFOFEFO(Base, TenantMixin):
    __tablename__ = "mod_warehouse_movement_fifo_fefo"
    id: Mapped[int] = mapped_column(primary_key=True)
    issue_id: Mapped[str] = mapped_column(String(255))
    item: Mapped[str] = mapped_column(String(255))
    picked_batch: Mapped[str] = mapped_column(String(255))
    older_batch: Mapped[str] = mapped_column(String(255))
    risk: Mapped[str] = mapped_column(String(255))

class WarehouseMovementGateEntry(Base, TenantMixin):
    __tablename__ = "mod_warehouse_movement_gate_entry"
    id: Mapped[int] = mapped_column(primary_key=True)
    gate_id: Mapped[str] = mapped_column(String(255))
    grn: Mapped[str] = mapped_column(String(255))
    vehicle: Mapped[str] = mapped_column(String(255))
    status: Mapped[str] = mapped_column(String(255))
    reason: Mapped[str] = mapped_column(String(255))

class WarehouseMovementManpower(Base, TenantMixin):
    __tablename__ = "mod_warehouse_movement_manpower"
    id: Mapped[int] = mapped_column(primary_key=True)
    shift: Mapped[str] = mapped_column(String(255))
    worker: Mapped[str] = mapped_column(String(255))
    lines: Mapped[float] = mapped_column()
    hrs: Mapped[float] = mapped_column()
    cost_per_worker: Mapped[float] = mapped_column()

class WarehouseMovementObservation(Base, TenantMixin):
    __tablename__ = "mod_warehouse_movement_observation"
    id: Mapped[int] = mapped_column(primary_key=True)
    observation_id: Mapped[str] = mapped_column(String(255))
    title: Mapped[str] = mapped_column(String(255))
    severity: Mapped[str] = mapped_column(String(255))
    routing: Mapped[str] = mapped_column(String(255))

class WarehouseMovementPickPack(Base, TenantMixin):
    __tablename__ = "mod_warehouse_movement_pick_pack"
    id: Mapped[int] = mapped_column(primary_key=True)
    order_id: Mapped[str] = mapped_column(String(255))
    pick: Mapped[str] = mapped_column(String(255))
    pack: Mapped[str] = mapped_column(String(255))
    dispatch: Mapped[str] = mapped_column(String(255))
    error_details: Mapped[str] = mapped_column(String(255))

class WarehouseMovementPutawayAccuracy(Base, TenantMixin):
    __tablename__ = "mod_warehouse_movement_putaway_accuracy"
    id: Mapped[int] = mapped_column(primary_key=True)
    task_id: Mapped[str] = mapped_column(String(255))
    item: Mapped[str] = mapped_column(String(255))
    expected: Mapped[str] = mapped_column(String(255))
    actual: Mapped[str] = mapped_column(String(255))
    status: Mapped[str] = mapped_column(String(255))

class WarehouseMovementRemediation(Base, TenantMixin):
    __tablename__ = "mod_warehouse_movement_remediation"
    id: Mapped[int] = mapped_column(primary_key=True)
    action_id: Mapped[str] = mapped_column(String(255))
    finding: Mapped[str] = mapped_column(String(255))
    action: Mapped[str] = mapped_column(String(255))
    owner: Mapped[str] = mapped_column(String(255))
    due: Mapped[str] = mapped_column(String(255))
    status: Mapped[str] = mapped_column(String(255))

class WarehouseMovementReturnRTV(Base, TenantMixin):
    __tablename__ = "mod_warehouse_movement_return_rtv"
    id: Mapped[int] = mapped_column(primary_key=True)
    rtv_id: Mapped[str] = mapped_column(String(255))
    vendor: Mapped[str] = mapped_column(String(255))
    item: Mapped[str] = mapped_column(String(255))
    status: Mapped[str] = mapped_column(String(255))

class WarehouseMovementRiskControl(Base, TenantMixin):
    __tablename__ = "mod_warehouse_movement_risk_control"
    id: Mapped[int] = mapped_column(primary_key=True)
    risk_id: Mapped[str] = mapped_column(String(255))
    risk: Mapped[str] = mapped_column(String(255))
    control: Mapped[str] = mapped_column(String(255))
    assertion: Mapped[str] = mapped_column(String(255))
    owner: Mapped[str] = mapped_column(String(255))

class WarehouseMovementScopeAudit(Base, TenantMixin):
    __tablename__ = "mod_warehouse_movement_scope_audit"
    id: Mapped[int] = mapped_column(primary_key=True)
    entity: Mapped[str] = mapped_column(String(255))
    process: Mapped[str] = mapped_column(String(255))
    status: Mapped[str] = mapped_column(String(255))

class WarehouseMovementSecurityCCTV(Base, TenantMixin):
    __tablename__ = "mod_warehouse_movement_security_cctv"
    id: Mapped[int] = mapped_column(primary_key=True)
    zone: Mapped[str] = mapped_column(String(255))
    coverage: Mapped[str] = mapped_column(String(255))
    status: Mapped[str] = mapped_column(String(255))

class WarehouseMovementSlotting(Base, TenantMixin):
    __tablename__ = "mod_warehouse_movement_slotting"
    id: Mapped[int] = mapped_column(primary_key=True)
    item: Mapped[str] = mapped_column(String(255))
    velocity: Mapped[str] = mapped_column(String(255))
    current_zone: Mapped[str] = mapped_column(String(255))
    suggestion: Mapped[str] = mapped_column(String(255))

class WarehouseMovementSpaceBin(Base, TenantMixin):
    __tablename__ = "mod_warehouse_movement_space_bin"
    id: Mapped[int] = mapped_column(primary_key=True)
    bin: Mapped[str] = mapped_column(String(255))
    zone: Mapped[str] = mapped_column(String(255))
    util: Mapped[float] = mapped_column()

class WarehouseMovementTestAnalytics(Base, TenantMixin):
    __tablename__ = "mod_warehouse_movement_test_analytics"
    id: Mapped[int] = mapped_column(primary_key=True)
    rule_id: Mapped[str] = mapped_column(String(255))
    name: Mapped[str] = mapped_column(String(255))
    threshold: Mapped[str] = mapped_column(String(255))
    unit: Mapped[str] = mapped_column(String(255))
    active: Mapped[bool] = mapped_column()

class WarehouseMovementThirdPL(Base, TenantMixin):
    __tablename__ = "mod_warehouse_movement_third_pl"
    id: Mapped[int] = mapped_column(primary_key=True)
    item: Mapped[str] = mapped_column(String(255))
    our_qty: Mapped[float] = mapped_column()
    third_pl_qty: Mapped[float] = mapped_column()
    variance: Mapped[float] = mapped_column()

class WarehouseMovementUnauthorisedMovement(Base, TenantMixin):
    __tablename__ = "mod_warehouse_movement_unauthorised_movement"
    id: Mapped[int] = mapped_column(primary_key=True)
    movement_id: Mapped[str] = mapped_column(String(255))
    item: Mapped[str] = mapped_column(String(255))
    from_zone: Mapped[str] = mapped_column(String(255))
    to_zone: Mapped[str] = mapped_column(String(255))
    severity: Mapped[str] = mapped_column(String(255))
    date: Mapped[str] = mapped_column(String(255))

