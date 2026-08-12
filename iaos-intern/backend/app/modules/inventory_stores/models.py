from datetime import date, datetime
from decimal import Decimal

from sqlalchemy import Date, DateTime, Integer, Numeric, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base
from app.core.tenancy import TenantMixin


class NonMovingObsolescence(Base, TenantMixin):
    __tablename__ = "mod_inv_non_moving_obsolescence"
    id: Mapped[int] = mapped_column(primary_key=True)
    sku: Mapped[str] = mapped_column(String(100), index=True)
    description: Mapped[str] = mapped_column(String(255), default="")
    location: Mapped[str] = mapped_column(String(100), default="")
    quantity: Mapped[Decimal] = mapped_column(Numeric(18, 2), default=0)
    last_movement_date: Mapped[date] = mapped_column(Date, nullable=True)
    age_days: Mapped[int] = mapped_column(Integer, default=0)
    unit_cost: Mapped[Decimal] = mapped_column(Numeric(18, 2), default=0)
    total_value: Mapped[Decimal] = mapped_column(Numeric(18, 2), default=0)
    provision_amount: Mapped[Decimal] = mapped_column(Numeric(18, 2), default=0)
    provision_pct: Mapped[Decimal] = mapped_column(Numeric(5, 2), default=0)
    status: Mapped[str] = mapped_column(String(50), default="Non-Moving")
    notes: Mapped[str] = mapped_column(Text, default="")


class NegativeStockDetection(Base, TenantMixin):
    __tablename__ = "mod_inv_negative_stock"
    id: Mapped[int] = mapped_column(primary_key=True)
    sku: Mapped[str] = mapped_column(String(100), index=True)
    description: Mapped[str] = mapped_column(String(255), default="")
    warehouse: Mapped[str] = mapped_column(String(100), default="")
    current_quantity: Mapped[Decimal] = mapped_column(Numeric(18, 2), default=0)
    issued_quantity: Mapped[Decimal] = mapped_column(Numeric(18, 2), default=0)
    available_quantity: Mapped[Decimal] = mapped_column(Numeric(18, 2), default=0)
    shortage_qty: Mapped[Decimal] = mapped_column(Numeric(18, 2), default=0)
    detected_date: Mapped[date] = mapped_column(Date, default=lambda: date.today())
    root_cause: Mapped[str] = mapped_column(String(255), default="")
    resolved: Mapped[bool] = mapped_column(default=False)
    notes: Mapped[str] = mapped_column(Text, default="")


class PhysicalVsBookReconciliation(Base, TenantMixin):
    __tablename__ = "mod_inv_phys_book_recon"
    id: Mapped[int] = mapped_column(primary_key=True)
    sku: Mapped[str] = mapped_column(String(100), index=True)
    description: Mapped[str] = mapped_column(String(255), default="")
    location: Mapped[str] = mapped_column(String(100), default="")
    physical_quantity: Mapped[Decimal] = mapped_column(Numeric(18, 2), default=0)
    book_quantity: Mapped[Decimal] = mapped_column(Numeric(18, 2), default=0)
    variance_qty: Mapped[Decimal] = mapped_column(Numeric(18, 2), default=0)
    variance_value: Mapped[Decimal] = mapped_column(Numeric(18, 2), default=0)
    unit_cost: Mapped[Decimal] = mapped_column(Numeric(18, 2), default=0)
    count_date: Mapped[date] = mapped_column(Date, default=lambda: date.today())
    reason: Mapped[str] = mapped_column(String(255), default="")
    adjusted: Mapped[bool] = mapped_column(default=False)
    notes: Mapped[str] = mapped_column(Text, default="")


class ValuationMethodConsistency(Base, TenantMixin):
    __tablename__ = "mod_inv_valuation_consistency"
    id: Mapped[int] = mapped_column(primary_key=True)
    sku: Mapped[str] = mapped_column(String(100), index=True)
    description: Mapped[str] = mapped_column(String(255), default="")
    valuation_method: Mapped[str] = mapped_column(String(50), default="FIFO")
    unit_cost: Mapped[Decimal] = mapped_column(Numeric(18, 2), default=0)
    expected_cost: Mapped[Decimal] = mapped_column(Numeric(18, 2), default=0)
    variance: Mapped[Decimal] = mapped_column(Numeric(18, 2), default=0)
    quantity: Mapped[Decimal] = mapped_column(Numeric(18, 2), default=0)
    period: Mapped[str] = mapped_column(String(20), default="")
    consistent: Mapped[bool] = mapped_column(default=True)
    notes: Mapped[str] = mapped_column(Text, default="")


class MovementWithoutDocument(Base, TenantMixin):
    __tablename__ = "mod_inv_movement_no_doc"
    id: Mapped[int] = mapped_column(primary_key=True)
    sku: Mapped[str] = mapped_column(String(100), index=True)
    description: Mapped[str] = mapped_column(String(255), default="")
    movement_type: Mapped[str] = mapped_column(String(50), default="Transfer")
    from_location: Mapped[str] = mapped_column(String(100), default="")
    to_location: Mapped[str] = mapped_column(String(100), default="")
    quantity: Mapped[Decimal] = mapped_column(Numeric(18, 2), default=0)
    movement_date: Mapped[datetime] = mapped_column(DateTime, nullable=True)
    document_ref: Mapped[str] = mapped_column(String(100), default="")
    approved: Mapped[bool] = mapped_column(default=False)
    notes: Mapped[str] = mapped_column(Text, default="")


class SlowMovingExcessAnalytics(Base, TenantMixin):
    __tablename__ = "mod_inv_slow_moving_excess"
    id: Mapped[int] = mapped_column(primary_key=True)
    sku: Mapped[str] = mapped_column(String(100), index=True)
    description: Mapped[str] = mapped_column(String(255), default="")
    category: Mapped[str] = mapped_column(String(50), default="Slow-Moving")
    quantity: Mapped[Decimal] = mapped_column(Numeric(18, 2), default=0)
    monthly_usage: Mapped[Decimal] = mapped_column(Numeric(18, 2), default=0)
    days_of_cover: Mapped[int] = mapped_column(Integer, default=0)
    reorder_point: Mapped[Decimal] = mapped_column(Numeric(18, 2), default=0)
    excess_qty: Mapped[Decimal] = mapped_column(Numeric(18, 2), default=0)
    excess_value: Mapped[Decimal] = mapped_column(Numeric(18, 2), default=0)
    unit_cost: Mapped[Decimal] = mapped_column(Numeric(18, 2), default=0)
    notes: Mapped[str] = mapped_column(Text, default="")


class ShrinkagePilferage(Base, TenantMixin):
    __tablename__ = "mod_inv_shrinkage_pilferage"
    id: Mapped[int] = mapped_column(primary_key=True)
    sku: Mapped[str] = mapped_column(String(100), index=True)
    description: Mapped[str] = mapped_column(String(255), default="")
    loss_quantity: Mapped[Decimal] = mapped_column(Numeric(18, 2), default=0)
    loss_value: Mapped[Decimal] = mapped_column(Numeric(18, 2), default=0)
    unit_cost: Mapped[Decimal] = mapped_column(Numeric(18, 2), default=0)
    period: Mapped[str] = mapped_column(String(20), default="")
    loss_type: Mapped[str] = mapped_column(String(50), default="Shrinkage")
    detected_date: Mapped[date] = mapped_column(Date, default=lambda: date.today())
    root_cause: Mapped[str] = mapped_column(String(255), default="")
    reported: Mapped[bool] = mapped_column(default=False)
    notes: Mapped[str] = mapped_column(Text, default="")


class StockInTransitAgeing(Base, TenantMixin):
    __tablename__ = "mod_inv_stock_in_transit"
    id: Mapped[int] = mapped_column(primary_key=True)
    sku: Mapped[str] = mapped_column(String(100), index=True)
    description: Mapped[str] = mapped_column(String(255), default="")
    po_reference: Mapped[str] = mapped_column(String(100), default="")
    quantity: Mapped[Decimal] = mapped_column(Numeric(18, 2), default=0)
    value: Mapped[Decimal] = mapped_column(Numeric(18, 2), default=0)
    dispatch_date: Mapped[date] = mapped_column(Date, nullable=True)
    expected_date: Mapped[date] = mapped_column(Date, nullable=True)
    days_in_transit: Mapped[int] = mapped_column(Integer, default=0)
    source_location: Mapped[str] = mapped_column(String(100), default="")
    destination: Mapped[str] = mapped_column(String(100), default="")
    status: Mapped[str] = mapped_column(String(50), default="In Transit")
    notes: Mapped[str] = mapped_column(Text, default="")


class ConsignmentThirdPartyStock(Base, TenantMixin):
    __tablename__ = "mod_inv_consignment_stock"
    id: Mapped[int] = mapped_column(primary_key=True)
    sku: Mapped[str] = mapped_column(String(100), index=True)
    description: Mapped[str] = mapped_column(String(255), default="")
    location: Mapped[str] = mapped_column(String(100), default="")
    held_quantity: Mapped[Decimal] = mapped_column(Numeric(18, 2), default=0)
    owned_quantity: Mapped[Decimal] = mapped_column(Numeric(18, 2), default=0)
    consignor: Mapped[str] = mapped_column(String(150), default="")
    agreement_ref: Mapped[str] = mapped_column(String(100), default="")
    value: Mapped[Decimal] = mapped_column(Numeric(18, 2), default=0)
    last_reconciled: Mapped[date] = mapped_column(Date, nullable=True)
    variance_qty: Mapped[Decimal] = mapped_column(Numeric(18, 2), default=0)
    notes: Mapped[str] = mapped_column(Text, default="")


class CutOffPeriodEnd(Base, TenantMixin):
    __tablename__ = "mod_inv_cutoff_period_end"
    id: Mapped[int] = mapped_column(primary_key=True)
    sku: Mapped[str] = mapped_column(String(100), index=True)
    description: Mapped[str] = mapped_column(String(255), default="")
    transaction_type: Mapped[str] = mapped_column(String(50), default="Receipt")
    transaction_date: Mapped[date] = mapped_column(Date, nullable=True)
    quantity: Mapped[Decimal] = mapped_column(Numeric(18, 2), default=0)
    value: Mapped[Decimal] = mapped_column(Numeric(18, 2), default=0)
    document_ref: Mapped[str] = mapped_column(String(100), default="")
    period_end_date: Mapped[date] = mapped_column(Date, nullable=True)
    misstated: Mapped[bool] = mapped_column(default=False)
    notes: Mapped[str] = mapped_column(Text, default="")


class ReorderSafetyStockReview(Base, TenantMixin):
    __tablename__ = "mod_inv_reorder_safety_stock"
    id: Mapped[int] = mapped_column(primary_key=True)
    sku: Mapped[str] = mapped_column(String(100), index=True)
    description: Mapped[str] = mapped_column(String(255), default="")
    min_quantity: Mapped[Decimal] = mapped_column(Numeric(18, 2), default=0)
    max_quantity: Mapped[Decimal] = mapped_column(Numeric(18, 2), default=0)
    reorder_point: Mapped[Decimal] = mapped_column(Numeric(18, 2), default=0)
    safety_stock: Mapped[Decimal] = mapped_column(Numeric(18, 2), default=0)
    current_stock: Mapped[Decimal] = mapped_column(Numeric(18, 2), default=0)
    lead_time_days: Mapped[int] = mapped_column(Integer, default=0)
    monthly_usage: Mapped[Decimal] = mapped_column(Numeric(18, 2), default=0)
    overstocked: Mapped[bool] = mapped_column(default=False)
    understocked: Mapped[bool] = mapped_column(default=False)
    notes: Mapped[str] = mapped_column(Text, default="")


class BatchExpiryTracking(Base, TenantMixin):
    __tablename__ = "mod_inv_batch_expiry"
    id: Mapped[int] = mapped_column(primary_key=True)
    sku: Mapped[str] = mapped_column(String(100), index=True)
    description: Mapped[str] = mapped_column(String(255), default="")
    batch_number: Mapped[str] = mapped_column(String(100), default="")
    quantity: Mapped[Decimal] = mapped_column(Numeric(18, 2), default=0)
    manufacture_date: Mapped[date] = mapped_column(Date, nullable=True)
    expiry_date: Mapped[date] = mapped_column(Date, nullable=True)
    days_to_expiry: Mapped[int] = mapped_column(Integer, default=0)
    status: Mapped[str] = mapped_column(String(50), default="Active")
    location: Mapped[str] = mapped_column(String(100), default="")
    unit_cost: Mapped[Decimal] = mapped_column(Numeric(18, 2), default=0)
    total_value: Mapped[Decimal] = mapped_column(Numeric(18, 2), default=0)
    notes: Mapped[str] = mapped_column(Text, default="")


class ScrapWastageAccounting(Base, TenantMixin):
    __tablename__ = "mod_inv_scrap_wastage"
    id: Mapped[int] = mapped_column(primary_key=True)
    sku: Mapped[str] = mapped_column(String(100), index=True)
    description: Mapped[str] = mapped_column(String(255), default="")
    scrap_quantity: Mapped[Decimal] = mapped_column(Numeric(18, 2), default=0)
    scrap_value: Mapped[Decimal] = mapped_column(Numeric(18, 2), default=0)
    unit_cost: Mapped[Decimal] = mapped_column(Numeric(18, 2), default=0)
    scrap_date: Mapped[date] = mapped_column(Date, default=lambda: date.today())
    reason: Mapped[str] = mapped_column(String(255), default="")
    scrap_type: Mapped[str] = mapped_column(String(50), default="Normal")
    authorized_by: Mapped[str] = mapped_column(String(100), default="")
    disposal_method: Mapped[str] = mapped_column(String(100), default="")
    notes: Mapped[str] = mapped_column(Text, default="")


class CycleCountProgramme(Base, TenantMixin):
    __tablename__ = "mod_inv_cycle_count"
    id: Mapped[int] = mapped_column(primary_key=True)
    sku: Mapped[str] = mapped_column(String(100), index=True)
    description: Mapped[str] = mapped_column(String(255), default="")
    location: Mapped[str] = mapped_column(String(100), default="")
    count_date: Mapped[date] = mapped_column(Date, default=lambda: date.today())
    counted_by: Mapped[str] = mapped_column(String(100), default="")
    system_quantity: Mapped[Decimal] = mapped_column(Numeric(18, 2), default=0)
    physical_quantity: Mapped[Decimal] = mapped_column(Numeric(18, 2), default=0)
    variance_qty: Mapped[Decimal] = mapped_column(Numeric(18, 2), default=0)
    accuracy_pct: Mapped[Decimal] = mapped_column(Numeric(5, 2), default=100)
    cycle_group: Mapped[str] = mapped_column(String(50), default="A")
    adjusted: Mapped[bool] = mapped_column(default=False)
    notes: Mapped[str] = mapped_column(Text, default="")


class InventoryProvisionAdequacy(Base, TenantMixin):
    __tablename__ = "mod_inv_provision_adequacy"
    id: Mapped[int] = mapped_column(primary_key=True)
    sku: Mapped[str] = mapped_column(String(100), index=True)
    description: Mapped[str] = mapped_column(String(255), default="")
    quantity: Mapped[Decimal] = mapped_column(Numeric(18, 2), default=0)
    unit_cost: Mapped[Decimal] = mapped_column(Numeric(18, 2), default=0)
    total_cost: Mapped[Decimal] = mapped_column(Numeric(18, 2), default=0)
    net_realizable_value: Mapped[Decimal] = mapped_column(Numeric(18, 2), default=0)
    nrv_per_unit: Mapped[Decimal] = mapped_column(Numeric(18, 2), default=0)
    provision_required: Mapped[Decimal] = mapped_column(Numeric(18, 2), default=0)
    existing_provision: Mapped[Decimal] = mapped_column(Numeric(18, 2), default=0)
    shortfall_excess: Mapped[Decimal] = mapped_column(Numeric(18, 2), default=0)
    impairment_pct: Mapped[Decimal] = mapped_column(Numeric(5, 2), default=0)
    review_date: Mapped[date] = mapped_column(Date, default=lambda: date.today())
    notes: Mapped[str] = mapped_column(Text, default="")


class InvDashboardConfig(Base, TenantMixin):
    __tablename__ = "mod_inv_dashboard_config"
    id: Mapped[int] = mapped_column(primary_key=True)
    risk_score: Mapped[Decimal] = mapped_column(Numeric(5, 2), default=0)
    open_exceptions: Mapped[int] = mapped_column(Integer, default=0)
    coverage_pct: Mapped[Decimal] = mapped_column(Numeric(5, 2), default=0)
    trend: Mapped[str] = mapped_column(String(50), default="Stable")
    last_updated: Mapped[datetime] = mapped_column(DateTime, nullable=True)
    notes: Mapped[str] = mapped_column(Text, default="")


class InvScopeAuditUniverse(Base, TenantMixin):
    __tablename__ = "mod_inv_scope_audit"
    id: Mapped[int] = mapped_column(primary_key=True)
    entity: Mapped[str] = mapped_column(String(200), default="")
    process: Mapped[str] = mapped_column(String(200), default="")
    location: Mapped[str] = mapped_column(String(100), default="")
    auditable: Mapped[bool] = mapped_column(default=True)
    risk_rating: Mapped[str] = mapped_column(String(20), default="Medium")
    notes: Mapped[str] = mapped_column(Text, default="")


class InvRiskControlMatrix(Base, TenantMixin):
    __tablename__ = "mod_inv_rcm"
    id: Mapped[int] = mapped_column(primary_key=True)
    risk_description: Mapped[str] = mapped_column(String(500), default="")
    control_description: Mapped[str] = mapped_column(String(500), default="")
    assertion: Mapped[str] = mapped_column(String(100), default="")
    control_owner: Mapped[str] = mapped_column(String(100), default="")
    control_type: Mapped[str] = mapped_column(String(50), default="Preventive")
    frequency: Mapped[str] = mapped_column(String(50), default="Monthly")
    effectiveness: Mapped[str] = mapped_column(String(20), default="Not Tested")
    notes: Mapped[str] = mapped_column(Text, default="")


class InvTestRuleLibrary(Base, TenantMixin):
    __tablename__ = "mod_inv_test_rules"
    id: Mapped[int] = mapped_column(primary_key=True)
    rule_name: Mapped[str] = mapped_column(String(200), default="")
    description: Mapped[str] = mapped_column(String(500), default="")
    threshold: Mapped[str] = mapped_column(String(100), default="")
    severity: Mapped[str] = mapped_column(String(20), default="Medium")
    active: Mapped[bool] = mapped_column(default=True)
    notes: Mapped[str] = mapped_column(Text, default="")


class InvDataSourceConnector(Base, TenantMixin):
    __tablename__ = "mod_inv_data_source"
    id: Mapped[int] = mapped_column(primary_key=True)
    source_name: Mapped[str] = mapped_column(String(200), default="")
    source_type: Mapped[str] = mapped_column(String(50), default="ERP")
    connection_string: Mapped[str] = mapped_column(String(500), default="")
    table_or_query: Mapped[str] = mapped_column(String(500), default="")
    active: Mapped[bool] = mapped_column(default=True)
    last_synced: Mapped[datetime] = mapped_column(DateTime, nullable=True)
    notes: Mapped[str] = mapped_column(Text, default="")


class InvSamplingPopulation(Base, TenantMixin):
    __tablename__ = "mod_inv_sampling"
    id: Mapped[int] = mapped_column(primary_key=True)
    population_name: Mapped[str] = mapped_column(String(200), default="")
    population_size: Mapped[int] = mapped_column(Integer, default=0)
    sample_size: Mapped[int] = mapped_column(Integer, default=0)
    sampling_method: Mapped[str] = mapped_column(String(50), default="Statistical")
    confidence_level: Mapped[Decimal] = mapped_column(Numeric(5, 2), default=95)
    materiality: Mapped[Decimal] = mapped_column(Numeric(18, 2), default=0)
    notes: Mapped[str] = mapped_column(Text, default="")


class InvExceptionQueue(Base, TenantMixin):
    __tablename__ = "mod_inv_exception_queue"
    id: Mapped[int] = mapped_column(primary_key=True)
    exception_type: Mapped[str] = mapped_column(String(100), default="")
    description: Mapped[str] = mapped_column(String(500), default="")
    severity: Mapped[str] = mapped_column(String(20), default="Medium")
    status: Mapped[str] = mapped_column(String(50), default="Open")
    assigned_to: Mapped[str] = mapped_column(String(100), default="")
    disposition: Mapped[str] = mapped_column(String(100), default="")
    notes: Mapped[str] = mapped_column(Text, default="")


class InvWorkingPaper(Base, TenantMixin):
    __tablename__ = "mod_inv_working_papers"
    id: Mapped[int] = mapped_column(primary_key=True)
    title: Mapped[str] = mapped_column(String(255), default="")
    reference: Mapped[str] = mapped_column(String(100), default="")
    evidence_type: Mapped[str] = mapped_column(String(50), default="Document")
    file_path: Mapped[str] = mapped_column(String(500), default="")
    tick_marks: Mapped[str] = mapped_column(String(100), default="")
    reviewed_by: Mapped[str] = mapped_column(String(100), default="")
    reviewed_date: Mapped[date] = mapped_column(Date, nullable=True)
    status: Mapped[str] = mapped_column(String(50), default="Draft")
    notes: Mapped[str] = mapped_column(Text, default="")


class InvObservationFinding(Base, TenantMixin):
    __tablename__ = "mod_inv_findings"
    id: Mapped[int] = mapped_column(primary_key=True)
    finding_title: Mapped[str] = mapped_column(String(255), default="")
    description: Mapped[str] = mapped_column(String(1000), default="")
    severity: Mapped[str] = mapped_column(String(20), default="Medium")
    category: Mapped[str] = mapped_column(String(50), default="Process")
    status: Mapped[str] = mapped_column(String(50), default="Open")
    raised_by: Mapped[str] = mapped_column(String(100), default="")
    raised_date: Mapped[date] = mapped_column(Date, default=lambda: date.today())
    notes: Mapped[str] = mapped_column(Text, default="")


class InvRemediationAction(Base, TenantMixin):
    __tablename__ = "mod_inv_remediation"
    id: Mapped[int] = mapped_column(primary_key=True)
    action_title: Mapped[str] = mapped_column(String(255), default="")
    description: Mapped[str] = mapped_column(String(1000), default="")
    finding_ref: Mapped[str] = mapped_column(String(100), default="")
    owner: Mapped[str] = mapped_column(String(100), default="")
    due_date: Mapped[date] = mapped_column(Date, nullable=True)
    status: Mapped[str] = mapped_column(String(50), default="Open")
    priority: Mapped[str] = mapped_column(String(20), default="Medium")
    retest_status: Mapped[str] = mapped_column(String(50), default="Pending")
    notes: Mapped[str] = mapped_column(Text, default="")
