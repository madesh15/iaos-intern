from datetime import date, datetime
from decimal import Decimal
from typing import Optional

from pydantic import BaseModel, Field


class NonMovingObsCreate(BaseModel):
    sku: str
    description: str = ""
    location: str = ""
    quantity: Decimal = Field(default=0, max_digits=18, decimal_places=2)
    last_movement_date: Optional[date] = None
    age_days: int = 0
    unit_cost: Decimal = Field(default=0, max_digits=18, decimal_places=2)
    total_value: Decimal = Field(default=0, max_digits=18, decimal_places=2)
    provision_amount: Decimal = Field(default=0, max_digits=18, decimal_places=2)
    provision_pct: Decimal = Field(default=0, max_digits=5, decimal_places=2)
    status: str = "Non-Moving"
    notes: str = ""


class NonMovingObsOut(NonMovingObsCreate):
    id: int
    model_config = {"from_attributes": True}


class NegativeStockCreate(BaseModel):
    sku: str
    description: str = ""
    warehouse: str = ""
    current_quantity: Decimal = Field(default=0, max_digits=18, decimal_places=2)
    issued_quantity: Decimal = Field(default=0, max_digits=18, decimal_places=2)
    available_quantity: Decimal = Field(default=0, max_digits=18, decimal_places=2)
    shortage_qty: Decimal = Field(default=0, max_digits=18, decimal_places=2)
    detected_date: date = Field(default_factory=date.today)
    root_cause: str = ""
    resolved: bool = False
    notes: str = ""


class NegativeStockOut(NegativeStockCreate):
    id: int
    model_config = {"from_attributes": True}


class PhysBookReconCreate(BaseModel):
    sku: str
    description: str = ""
    location: str = ""
    physical_quantity: Decimal = Field(default=0, max_digits=18, decimal_places=2)
    book_quantity: Decimal = Field(default=0, max_digits=18, decimal_places=2)
    variance_qty: Decimal = Field(default=0, max_digits=18, decimal_places=2)
    variance_value: Decimal = Field(default=0, max_digits=18, decimal_places=2)
    unit_cost: Decimal = Field(default=0, max_digits=18, decimal_places=2)
    count_date: date = Field(default_factory=date.today)
    reason: str = ""
    adjusted: bool = False
    notes: str = ""


class PhysBookReconOut(PhysBookReconCreate):
    id: int
    model_config = {"from_attributes": True}


class ValuationConsistencyCreate(BaseModel):
    sku: str
    description: str = ""
    valuation_method: str = "FIFO"
    unit_cost: Decimal = Field(default=0, max_digits=18, decimal_places=2)
    expected_cost: Decimal = Field(default=0, max_digits=18, decimal_places=2)
    variance: Decimal = Field(default=0, max_digits=18, decimal_places=2)
    quantity: Decimal = Field(default=0, max_digits=18, decimal_places=2)
    period: str = ""
    consistent: bool = True
    notes: str = ""


class ValuationConsistencyOut(ValuationConsistencyCreate):
    id: int
    model_config = {"from_attributes": True}


class MovementNoDocCreate(BaseModel):
    sku: str
    description: str = ""
    movement_type: str = "Transfer"
    from_location: str = ""
    to_location: str = ""
    quantity: Decimal = Field(default=0, max_digits=18, decimal_places=2)
    movement_date: Optional[datetime] = None
    document_ref: str = ""
    approved: bool = False
    notes: str = ""


class MovementNoDocOut(MovementNoDocCreate):
    id: int
    model_config = {"from_attributes": True}


class SlowMovingExcessCreate(BaseModel):
    sku: str
    description: str = ""
    category: str = "Slow-Moving"
    quantity: Decimal = Field(default=0, max_digits=18, decimal_places=2)
    monthly_usage: Decimal = Field(default=0, max_digits=18, decimal_places=2)
    days_of_cover: int = 0
    reorder_point: Decimal = Field(default=0, max_digits=18, decimal_places=2)
    excess_qty: Decimal = Field(default=0, max_digits=18, decimal_places=2)
    excess_value: Decimal = Field(default=0, max_digits=18, decimal_places=2)
    unit_cost: Decimal = Field(default=0, max_digits=18, decimal_places=2)
    notes: str = ""


class SlowMovingExcessOut(SlowMovingExcessCreate):
    id: int
    model_config = {"from_attributes": True}


class ShrinkagePilferageCreate(BaseModel):
    sku: str
    description: str = ""
    loss_quantity: Decimal = Field(default=0, max_digits=18, decimal_places=2)
    loss_value: Decimal = Field(default=0, max_digits=18, decimal_places=2)
    unit_cost: Decimal = Field(default=0, max_digits=18, decimal_places=2)
    period: str = ""
    loss_type: str = "Shrinkage"
    detected_date: date = Field(default_factory=date.today)
    root_cause: str = ""
    reported: bool = False
    notes: str = ""


class ShrinkagePilferageOut(ShrinkagePilferageCreate):
    id: int
    model_config = {"from_attributes": True}


class StockInTransitCreate(BaseModel):
    sku: str
    description: str = ""
    po_reference: str = ""
    quantity: Decimal = Field(default=0, max_digits=18, decimal_places=2)
    value: Decimal = Field(default=0, max_digits=18, decimal_places=2)
    dispatch_date: Optional[date] = None
    expected_date: Optional[date] = None
    days_in_transit: int = 0
    source_location: str = ""
    destination: str = ""
    status: str = "In Transit"
    notes: str = ""


class StockInTransitOut(StockInTransitCreate):
    id: int
    model_config = {"from_attributes": True}


class ConsignmentStockCreate(BaseModel):
    sku: str
    description: str = ""
    location: str = ""
    held_quantity: Decimal = Field(default=0, max_digits=18, decimal_places=2)
    owned_quantity: Decimal = Field(default=0, max_digits=18, decimal_places=2)
    consignor: str = ""
    agreement_ref: str = ""
    value: Decimal = Field(default=0, max_digits=18, decimal_places=2)
    last_reconciled: Optional[date] = None
    variance_qty: Decimal = Field(default=0, max_digits=18, decimal_places=2)
    notes: str = ""


class ConsignmentStockOut(ConsignmentStockCreate):
    id: int
    model_config = {"from_attributes": True}


class CutOffPeriodCreate(BaseModel):
    sku: str
    description: str = ""
    transaction_type: str = "Receipt"
    transaction_date: Optional[date] = None
    quantity: Decimal = Field(default=0, max_digits=18, decimal_places=2)
    value: Decimal = Field(default=0, max_digits=18, decimal_places=2)
    document_ref: str = ""
    period_end_date: Optional[date] = None
    misstated: bool = False
    notes: str = ""


class CutOffPeriodOut(CutOffPeriodCreate):
    id: int
    model_config = {"from_attributes": True}


class ReorderSafetyStockCreate(BaseModel):
    sku: str
    description: str = ""
    min_quantity: Decimal = Field(default=0, max_digits=18, decimal_places=2)
    max_quantity: Decimal = Field(default=0, max_digits=18, decimal_places=2)
    reorder_point: Decimal = Field(default=0, max_digits=18, decimal_places=2)
    safety_stock: Decimal = Field(default=0, max_digits=18, decimal_places=2)
    current_stock: Decimal = Field(default=0, max_digits=18, decimal_places=2)
    lead_time_days: int = 0
    monthly_usage: Decimal = Field(default=0, max_digits=18, decimal_places=2)
    overstocked: bool = False
    understocked: bool = False
    notes: str = ""


class ReorderSafetyStockOut(ReorderSafetyStockCreate):
    id: int
    model_config = {"from_attributes": True}


class BatchExpiryCreate(BaseModel):
    sku: str
    description: str = ""
    batch_number: str = ""
    quantity: Decimal = Field(default=0, max_digits=18, decimal_places=2)
    manufacture_date: Optional[date] = None
    expiry_date: Optional[date] = None
    days_to_expiry: int = 0
    status: str = "Active"
    location: str = ""
    unit_cost: Decimal = Field(default=0, max_digits=18, decimal_places=2)
    total_value: Decimal = Field(default=0, max_digits=18, decimal_places=2)
    notes: str = ""


class BatchExpiryOut(BatchExpiryCreate):
    id: int
    model_config = {"from_attributes": True}


class ScrapWastageCreate(BaseModel):
    sku: str
    description: str = ""
    scrap_quantity: Decimal = Field(default=0, max_digits=18, decimal_places=2)
    scrap_value: Decimal = Field(default=0, max_digits=18, decimal_places=2)
    unit_cost: Decimal = Field(default=0, max_digits=18, decimal_places=2)
    scrap_date: date = Field(default_factory=date.today)
    reason: str = ""
    scrap_type: str = "Normal"
    authorized_by: str = ""
    disposal_method: str = ""
    notes: str = ""


class ScrapWastageOut(ScrapWastageCreate):
    id: int
    model_config = {"from_attributes": True}


class CycleCountCreate(BaseModel):
    sku: str
    description: str = ""
    location: str = ""
    count_date: date = Field(default_factory=date.today)
    counted_by: str = ""
    system_quantity: Decimal = Field(default=0, max_digits=18, decimal_places=2)
    physical_quantity: Decimal = Field(default=0, max_digits=18, decimal_places=2)
    variance_qty: Decimal = Field(default=0, max_digits=18, decimal_places=2)
    accuracy_pct: Decimal = Field(default=100, max_digits=5, decimal_places=2)
    cycle_group: str = "A"
    adjusted: bool = False
    notes: str = ""


class CycleCountOut(CycleCountCreate):
    id: int
    model_config = {"from_attributes": True}


class ProvisionAdequacyCreate(BaseModel):
    sku: str
    description: str = ""
    quantity: Decimal = Field(default=0, max_digits=18, decimal_places=2)
    unit_cost: Decimal = Field(default=0, max_digits=18, decimal_places=2)
    total_cost: Decimal = Field(default=0, max_digits=18, decimal_places=2)
    net_realizable_value: Decimal = Field(default=0, max_digits=18, decimal_places=2)
    nrv_per_unit: Decimal = Field(default=0, max_digits=18, decimal_places=2)
    provision_required: Decimal = Field(default=0, max_digits=18, decimal_places=2)
    existing_provision: Decimal = Field(default=0, max_digits=18, decimal_places=2)
    shortfall_excess: Decimal = Field(default=0, max_digits=18, decimal_places=2)
    impairment_pct: Decimal = Field(default=0, max_digits=5, decimal_places=2)
    review_date: date = Field(default_factory=date.today)
    notes: str = ""


class ProvisionAdequacyOut(ProvisionAdequacyCreate):
    id: int
    model_config = {"from_attributes": True}


class DashboardConfigCreate(BaseModel):
    risk_score: Decimal = Field(default=0, max_digits=5, decimal_places=2)
    open_exceptions: int = 0
    coverage_pct: Decimal = Field(default=0, max_digits=5, decimal_places=2)
    trend: str = "Stable"
    last_updated: Optional[datetime] = None
    notes: str = ""


class DashboardConfigOut(DashboardConfigCreate):
    id: int
    model_config = {"from_attributes": True}


class ScopeAuditCreate(BaseModel):
    entity: str = ""
    process: str = ""
    location: str = ""
    auditable: bool = True
    risk_rating: str = "Medium"
    notes: str = ""


class ScopeAuditOut(ScopeAuditCreate):
    id: int
    model_config = {"from_attributes": True}


class RCMCreate(BaseModel):
    risk_description: str = ""
    control_description: str = ""
    assertion: str = ""
    control_owner: str = ""
    control_type: str = "Preventive"
    frequency: str = "Monthly"
    effectiveness: str = "Not Tested"
    notes: str = ""


class RCMOut(RCMCreate):
    id: int
    model_config = {"from_attributes": True}


class TestRuleCreate(BaseModel):
    rule_name: str = ""
    description: str = ""
    threshold: str = ""
    severity: str = "Medium"
    active: bool = True
    notes: str = ""


class TestRuleOut(TestRuleCreate):
    id: int
    model_config = {"from_attributes": True}


class DataSourceCreate(BaseModel):
    source_name: str = ""
    source_type: str = "ERP"
    connection_string: str = ""
    table_or_query: str = ""
    active: bool = True
    last_synced: Optional[datetime] = None
    notes: str = ""


class DataSourceOut(DataSourceCreate):
    id: int
    model_config = {"from_attributes": True}


class SamplingPopulationCreate(BaseModel):
    population_name: str = ""
    population_size: int = 0
    sample_size: int = 0
    sampling_method: str = "Statistical"
    confidence_level: Decimal = Field(default=95, max_digits=5, decimal_places=2)
    materiality: Decimal = Field(default=0, max_digits=18, decimal_places=2)
    notes: str = ""


class SamplingPopulationOut(SamplingPopulationCreate):
    id: int
    model_config = {"from_attributes": True}


class ExceptionQueueCreate(BaseModel):
    exception_type: str = ""
    description: str = ""
    severity: str = "Medium"
    status: str = "Open"
    assigned_to: str = ""
    disposition: str = ""
    notes: str = ""


class ExceptionQueueOut(ExceptionQueueCreate):
    id: int
    model_config = {"from_attributes": True}


class DashboardSummaryResponse(BaseModel):
    risk_score: float = 0
    open_exceptions: int = 0
    coverage_pct: float = 0
    trend: str = "Stable"
    total_records: int = 0
    resolved_exceptions: int = 0
    last_updated: Optional[datetime] = None


class TestConnectionResponse(BaseModel):
    ok: bool
    message: str


class SamplingGenerateRequest(BaseModel):
    pass


class SamplingGenerateResponse(BaseModel):
    message: str
    sample_count: int = 0


class WorkingPaperCreate(BaseModel):
    title: str = ""
    reference: str = ""
    evidence_type: str = "Document"
    file_path: str = ""
    tick_marks: str = ""
    reviewed_by: str = ""
    reviewed_date: Optional[date] = None
    status: str = "Draft"
    notes: str = ""


class WorkingPaperOut(WorkingPaperCreate):
    id: int
    model_config = {"from_attributes": True}


class ObservationFindingCreate(BaseModel):
    finding_title: str = ""
    description: str = ""
    severity: str = "Medium"
    category: str = "Process"
    status: str = "Open"
    raised_by: str = ""
    raised_date: date = Field(default_factory=date.today)
    notes: str = ""


class ObservationFindingOut(ObservationFindingCreate):
    id: int
    model_config = {"from_attributes": True}


class RemediationActionCreate(BaseModel):
    action_title: str = ""
    description: str = ""
    finding_ref: str = ""
    owner: str = ""
    due_date: Optional[date] = None
    status: str = "Open"
    priority: str = "Medium"
    retest_status: str = "Pending"
    notes: str = ""


class RemediationActionOut(RemediationActionCreate):
    id: int
    model_config = {"from_attributes": True}
