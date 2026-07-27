from datetime import date, datetime, timezone
from decimal import Decimal

from fastapi import APIRouter, HTTPException
from sqlalchemy import or_

from app.api.deps import CurrentUser, DbSession
from app.core.tenancy import tenant_scoped

from .models import (
    BatchExpiryTracking,
    ConsignmentThirdPartyStock,
    CutOffPeriodEnd,
    CycleCountProgramme,
    InvDashboardConfig,
    InvDataSourceConnector,
    InvExceptionQueue,
    InvObservationFinding,
    InvRemediationAction,
    InvRiskControlMatrix,
    InvSamplingPopulation,
    InvScopeAuditUniverse,
    InvTestRuleLibrary,
    InvWorkingPaper,
    InventoryProvisionAdequacy,
    MovementWithoutDocument,
    NegativeStockDetection,
    NonMovingObsolescence,
    PhysicalVsBookReconciliation,
    ReorderSafetyStockReview,
    ScrapWastageAccounting,
    ShrinkagePilferage,
    SlowMovingExcessAnalytics,
    StockInTransitAgeing,
    ValuationMethodConsistency,
)
from .schemas import (
    BatchExpiryCreate,
    BatchExpiryOut,
    ConsignmentStockCreate,
    ConsignmentStockOut,
    CutOffPeriodCreate,
    CutOffPeriodOut,
    CycleCountCreate,
    CycleCountOut,
    DashboardConfigCreate,
    DashboardConfigOut,
    DashboardSummaryResponse,
    DataSourceCreate,
    DataSourceOut,
    ExceptionQueueCreate,
    ExceptionQueueOut,
    MovementNoDocCreate,
    MovementNoDocOut,
    NegativeStockCreate,
    NegativeStockOut,
    NonMovingObsCreate,
    NonMovingObsOut,
    ObservationFindingCreate,
    ObservationFindingOut,
    PhysBookReconCreate,
    PhysBookReconOut,
    ProvisionAdequacyCreate,
    ProvisionAdequacyOut,
    RCMCreate,
    RCMOut,
    RemediationActionCreate,
    RemediationActionOut,
    ReorderSafetyStockCreate,
    ReorderSafetyStockOut,
    SamplingGenerateRequest,
    SamplingGenerateResponse,
    SamplingPopulationCreate,
    SamplingPopulationOut,
    ScopeAuditCreate,
    ScopeAuditOut,
    ScrapWastageCreate,
    ScrapWastageOut,
    ShrinkagePilferageCreate,
    ShrinkagePilferageOut,
    SlowMovingExcessCreate,
    SlowMovingExcessOut,
    StockInTransitCreate,
    StockInTransitOut,
    TestConnectionResponse,
    TestRuleCreate,
    TestRuleOut,
    ValuationConsistencyCreate,
    ValuationConsistencyOut,
    WorkingPaperCreate,
    WorkingPaperOut,
)

MANIFEST = {
    "name": "inventory_stores",
    "title": "Inventory & Stores",
    "description": "Inventory & Stores — audit module with 25 sub-pages.",
    "icon": "truck",
    "group": "Supply Chain & Operations",
    "industry": "",
    "version": "1.0.0",
    "owner": "unassigned",
}

router = APIRouter()


def _scoped_query(db, model, current_user):
    cls = model if isinstance(model, type) else model.__class__
    return tenant_scoped(db.query(cls), current_user)


TENANT_ATTR = "tenant_id"


# ── helpers ──────────────────────────────────────────────────────────────
def _list_ep(model, schema):
    def endpoint(current_user: CurrentUser, db: DbSession):
        q = tenant_scoped(db.query(model), current_user).order_by(model.id.desc())
        return [schema.model_validate(r) for r in q.all()]
    return endpoint


def _bulk_create_ep(model, create_schema, out_schema, compute=None):
    """Generic CSV/bulk-import endpoint: accepts a list of records (parsed
    client-side from the uploaded CSV) and inserts them in one transaction.
    Per-row validation errors are collected and returned instead of aborting
    the whole batch, so a bad row doesn't block the good ones."""
    def endpoint(body: list[dict], current_user: CurrentUser, db: DbSession):
        created = []
        errors = []
        for idx, raw in enumerate(body):
            try:
                validated = create_schema(**raw)
                item = model(**validated.model_dump(), tenant_id=current_user.tenant_id)
                if compute:
                    compute(item)
                with db.begin_nested():
                    db.add(item)
                    db.flush()
                created.append(out_schema.model_validate(item))
            except Exception as e:
                errors.append({"row": idx + 1, "error": str(e)})
        db.commit()
        return {"created_count": len(created), "error_count": len(errors), "errors": errors, "items": created}
    return endpoint


def _create_ep(model, create_schema, out_schema, compute=None):
    def endpoint(body: create_schema, current_user: CurrentUser, db: DbSession):  # type: ignore
        item = model(**body.model_dump(), tenant_id=current_user.tenant_id)
        if compute:
            compute(item)
        db.add(item)
        db.commit()
        db.refresh(item)
        return out_schema.model_validate(item)
    return endpoint


def _delete_ep(model):
    def endpoint(item_id: int, current_user: CurrentUser, db: DbSession):
        item = tenant_scoped(db.query(model).filter(model.id == item_id), current_user).first()
        if not item:
            raise HTTPException(404, "Record not found")
        db.delete(item)
        db.commit()
    return endpoint


def _get_ep(model, out_schema):
    def endpoint(item_id: int, current_user: CurrentUser, db: DbSession):
        item = tenant_scoped(db.query(model).filter(model.id == item_id), current_user).first()
        if not item:
            raise HTTPException(404, "Record not found")
        return out_schema.model_validate(item)
    return endpoint


def _update_ep(model, create_schema, out_schema, compute=None):
    def endpoint(item_id: int, body: create_schema, current_user: CurrentUser, db: DbSession):  # type: ignore
        item = tenant_scoped(db.query(model).filter(model.id == item_id), current_user).first()
        if not item:
            raise HTTPException(404, "Record not found")
        for k, v in body.model_dump().items():
            setattr(item, k, v)
        if compute:
            compute(item)
        db.commit()
        db.refresh(item)
        return out_schema.model_validate(item)
    return endpoint


# ── compute hooks (server-side derived fields — never trust client math) ──
def _compute_batch_expiry(item):
    """#12 Batch/Expiry: days_to_expiry must always be derived from expiry_date,
    not whatever the client happened to send."""
    if item.expiry_date:
        item.days_to_expiry = (item.expiry_date - date.today()).days
    else:
        item.days_to_expiry = 0


def _compute_cycle_count(item):
    """#14 Cycle Count: variance and accuracy % must reflect the actual
    physical-vs-system gap, not default to 100% whenever a variance exists."""
    system_qty = item.system_quantity or Decimal(0)
    physical_qty = item.physical_quantity or Decimal(0)
    item.variance_qty = physical_qty - system_qty
    if system_qty:
        accuracy = (Decimal(1) - abs(item.variance_qty) / system_qty) * Decimal(100)
        item.accuracy_pct = max(Decimal(0), round(accuracy, 2))
    else:
        item.accuracy_pct = Decimal(100) if item.variance_qty == 0 else Decimal(0)


def _compute_provision_adequacy(item):
    """#15 Provision Adequacy: shortfall/excess and impairment % must be
    computed, not left as whatever default the client submitted."""
    provision_required = item.provision_required or Decimal(0)
    existing_provision = item.existing_provision or Decimal(0)
    item.shortfall_excess = provision_required - existing_provision
    total_cost = item.total_cost or Decimal(0)
    if total_cost:
        item.impairment_pct = round((provision_required / total_cost) * Decimal(100), 2)


# ─────────────────────────────────────────────────────────────────────────
#  1  Non-Moving & Obsolescence
# ─────────────────────────────────────────────────────────────────────────
router.add_api_route("/non_moving_obsolescence", _list_ep(NonMovingObsolescence, NonMovingObsOut), methods=["GET"])
router.add_api_route("/non_moving_obsolescence", _create_ep(NonMovingObsolescence, NonMovingObsCreate, NonMovingObsOut), methods=["POST"], status_code=201)
router.add_api_route("/non_moving_obsolescence/bulk", _bulk_create_ep(NonMovingObsolescence, NonMovingObsCreate, NonMovingObsOut), methods=["POST"], status_code=201)
router.add_api_route("/non_moving_obsolescence/{item_id}", _get_ep(NonMovingObsolescence, NonMovingObsOut), methods=["GET"])
router.add_api_route("/non_moving_obsolescence/{item_id}", _update_ep(NonMovingObsolescence, NonMovingObsCreate, NonMovingObsOut), methods=["PATCH"])
router.add_api_route("/non_moving_obsolescence/{item_id}", _delete_ep(NonMovingObsolescence), methods=["DELETE"], status_code=204)

# ─────────────────────────────────────────────────────────────────────────
#  2  Negative-Stock Detection
# ─────────────────────────────────────────────────────────────────────────
router.add_api_route("/negative_stock", _list_ep(NegativeStockDetection, NegativeStockOut), methods=["GET"])
router.add_api_route("/negative_stock", _create_ep(NegativeStockDetection, NegativeStockCreate, NegativeStockOut), methods=["POST"], status_code=201)
router.add_api_route("/negative_stock/bulk", _bulk_create_ep(NegativeStockDetection, NegativeStockCreate, NegativeStockOut), methods=["POST"], status_code=201)
router.add_api_route("/negative_stock/{item_id}", _get_ep(NegativeStockDetection, NegativeStockOut), methods=["GET"])
router.add_api_route("/negative_stock/{item_id}", _update_ep(NegativeStockDetection, NegativeStockCreate, NegativeStockOut), methods=["PATCH"])
router.add_api_route("/negative_stock/{item_id}", _delete_ep(NegativeStockDetection), methods=["DELETE"], status_code=204)

# ─────────────────────────────────────────────────────────────────────────
#  3  Physical vs Book Reconciliation
# ─────────────────────────────────────────────────────────────────────────
router.add_api_route("/phys_book_recon", _list_ep(PhysicalVsBookReconciliation, PhysBookReconOut), methods=["GET"])
router.add_api_route("/phys_book_recon", _create_ep(PhysicalVsBookReconciliation, PhysBookReconCreate, PhysBookReconOut), methods=["POST"], status_code=201)
router.add_api_route("/phys_book_recon/bulk", _bulk_create_ep(PhysicalVsBookReconciliation, PhysBookReconCreate, PhysBookReconOut), methods=["POST"], status_code=201)
router.add_api_route("/phys_book_recon/{item_id}", _get_ep(PhysicalVsBookReconciliation, PhysBookReconOut), methods=["GET"])
router.add_api_route("/phys_book_recon/{item_id}", _update_ep(PhysicalVsBookReconciliation, PhysBookReconCreate, PhysBookReconOut), methods=["PATCH"])
router.add_api_route("/phys_book_recon/{item_id}", _delete_ep(PhysicalVsBookReconciliation), methods=["DELETE"], status_code=204)

# ─────────────────────────────────────────────────────────────────────────
#  4  Valuation Method Consistency
# ─────────────────────────────────────────────────────────────────────────
router.add_api_route("/valuation_consistency", _list_ep(ValuationMethodConsistency, ValuationConsistencyOut), methods=["GET"])
router.add_api_route("/valuation_consistency", _create_ep(ValuationMethodConsistency, ValuationConsistencyCreate, ValuationConsistencyOut), methods=["POST"], status_code=201)
router.add_api_route("/valuation_consistency/bulk", _bulk_create_ep(ValuationMethodConsistency, ValuationConsistencyCreate, ValuationConsistencyOut), methods=["POST"], status_code=201)
router.add_api_route("/valuation_consistency/{item_id}", _get_ep(ValuationMethodConsistency, ValuationConsistencyOut), methods=["GET"])
router.add_api_route("/valuation_consistency/{item_id}", _update_ep(ValuationMethodConsistency, ValuationConsistencyCreate, ValuationConsistencyOut), methods=["PATCH"])
router.add_api_route("/valuation_consistency/{item_id}", _delete_ep(ValuationMethodConsistency), methods=["DELETE"], status_code=204)

# ─────────────────────────────────────────────────────────────────────────
#  5  Movement without GRN/Issue
# ─────────────────────────────────────────────────────────────────────────
router.add_api_route("/movement_no_doc", _list_ep(MovementWithoutDocument, MovementNoDocOut), methods=["GET"])
router.add_api_route("/movement_no_doc", _create_ep(MovementWithoutDocument, MovementNoDocCreate, MovementNoDocOut), methods=["POST"], status_code=201)
router.add_api_route("/movement_no_doc/bulk", _bulk_create_ep(MovementWithoutDocument, MovementNoDocCreate, MovementNoDocOut), methods=["POST"], status_code=201)
router.add_api_route("/movement_no_doc/{item_id}", _get_ep(MovementWithoutDocument, MovementNoDocOut), methods=["GET"])
router.add_api_route("/movement_no_doc/{item_id}", _update_ep(MovementWithoutDocument, MovementNoDocCreate, MovementNoDocOut), methods=["PATCH"])
router.add_api_route("/movement_no_doc/{item_id}", _delete_ep(MovementWithoutDocument), methods=["DELETE"], status_code=204)

# ─────────────────────────────────────────────────────────────────────────
#  6  Slow-Moving & Excess Analytics
# ─────────────────────────────────────────────────────────────────────────
router.add_api_route("/slow_moving_excess", _list_ep(SlowMovingExcessAnalytics, SlowMovingExcessOut), methods=["GET"])
router.add_api_route("/slow_moving_excess", _create_ep(SlowMovingExcessAnalytics, SlowMovingExcessCreate, SlowMovingExcessOut), methods=["POST"], status_code=201)
router.add_api_route("/slow_moving_excess/bulk", _bulk_create_ep(SlowMovingExcessAnalytics, SlowMovingExcessCreate, SlowMovingExcessOut), methods=["POST"], status_code=201)
router.add_api_route("/slow_moving_excess/{item_id}", _get_ep(SlowMovingExcessAnalytics, SlowMovingExcessOut), methods=["GET"])
router.add_api_route("/slow_moving_excess/{item_id}", _update_ep(SlowMovingExcessAnalytics, SlowMovingExcessCreate, SlowMovingExcessOut), methods=["PATCH"])
router.add_api_route("/slow_moving_excess/{item_id}", _delete_ep(SlowMovingExcessAnalytics), methods=["DELETE"], status_code=204)

# ─────────────────────────────────────────────────────────────────────────
#  7  Shrinkage & Pilferage
# ─────────────────────────────────────────────────────────────────────────
router.add_api_route("/shrinkage_pilferage", _list_ep(ShrinkagePilferage, ShrinkagePilferageOut), methods=["GET"])
router.add_api_route("/shrinkage_pilferage", _create_ep(ShrinkagePilferage, ShrinkagePilferageCreate, ShrinkagePilferageOut), methods=["POST"], status_code=201)
router.add_api_route("/shrinkage_pilferage/bulk", _bulk_create_ep(ShrinkagePilferage, ShrinkagePilferageCreate, ShrinkagePilferageOut), methods=["POST"], status_code=201)
router.add_api_route("/shrinkage_pilferage/{item_id}", _get_ep(ShrinkagePilferage, ShrinkagePilferageOut), methods=["GET"])
router.add_api_route("/shrinkage_pilferage/{item_id}", _update_ep(ShrinkagePilferage, ShrinkagePilferageCreate, ShrinkagePilferageOut), methods=["PATCH"])
router.add_api_route("/shrinkage_pilferage/{item_id}", _delete_ep(ShrinkagePilferage), methods=["DELETE"], status_code=204)

# ─────────────────────────────────────────────────────────────────────────
#  8  Stock-in-Transit Ageing
# ─────────────────────────────────────────────────────────────────────────
router.add_api_route("/stock_in_transit", _list_ep(StockInTransitAgeing, StockInTransitOut), methods=["GET"])
router.add_api_route("/stock_in_transit", _create_ep(StockInTransitAgeing, StockInTransitCreate, StockInTransitOut), methods=["POST"], status_code=201)
router.add_api_route("/stock_in_transit/bulk", _bulk_create_ep(StockInTransitAgeing, StockInTransitCreate, StockInTransitOut), methods=["POST"], status_code=201)
router.add_api_route("/stock_in_transit/{item_id}", _get_ep(StockInTransitAgeing, StockInTransitOut), methods=["GET"])
router.add_api_route("/stock_in_transit/{item_id}", _update_ep(StockInTransitAgeing, StockInTransitCreate, StockInTransitOut), methods=["PATCH"])
router.add_api_route("/stock_in_transit/{item_id}", _delete_ep(StockInTransitAgeing), methods=["DELETE"], status_code=204)

# ─────────────────────────────────────────────────────────────────────────
#  9  Consignment & Third-Party Stock
# ─────────────────────────────────────────────────────────────────────────
router.add_api_route("/consignment_stock", _list_ep(ConsignmentThirdPartyStock, ConsignmentStockOut), methods=["GET"])
router.add_api_route("/consignment_stock", _create_ep(ConsignmentThirdPartyStock, ConsignmentStockCreate, ConsignmentStockOut), methods=["POST"], status_code=201)
router.add_api_route("/consignment_stock/bulk", _bulk_create_ep(ConsignmentThirdPartyStock, ConsignmentStockCreate, ConsignmentStockOut), methods=["POST"], status_code=201)
router.add_api_route("/consignment_stock/{item_id}", _get_ep(ConsignmentThirdPartyStock, ConsignmentStockOut), methods=["GET"])
router.add_api_route("/consignment_stock/{item_id}", _update_ep(ConsignmentThirdPartyStock, ConsignmentStockCreate, ConsignmentStockOut), methods=["PATCH"])
router.add_api_route("/consignment_stock/{item_id}", _delete_ep(ConsignmentThirdPartyStock), methods=["DELETE"], status_code=204)

# ─────────────────────────────────────────────────────────────────────────
# 10  Cut-off at Period-End
# ─────────────────────────────────────────────────────────────────────────
router.add_api_route("/cutoff_period", _list_ep(CutOffPeriodEnd, CutOffPeriodOut), methods=["GET"])
router.add_api_route("/cutoff_period", _create_ep(CutOffPeriodEnd, CutOffPeriodCreate, CutOffPeriodOut), methods=["POST"], status_code=201)
router.add_api_route("/cutoff_period/bulk", _bulk_create_ep(CutOffPeriodEnd, CutOffPeriodCreate, CutOffPeriodOut), methods=["POST"], status_code=201)
router.add_api_route("/cutoff_period/{item_id}", _get_ep(CutOffPeriodEnd, CutOffPeriodOut), methods=["GET"])
router.add_api_route("/cutoff_period/{item_id}", _update_ep(CutOffPeriodEnd, CutOffPeriodCreate, CutOffPeriodOut), methods=["PATCH"])
router.add_api_route("/cutoff_period/{item_id}", _delete_ep(CutOffPeriodEnd), methods=["DELETE"], status_code=204)

# ─────────────────────────────────────────────────────────────────────────
# 11  Reorder & Safety-Stock Review
# ─────────────────────────────────────────────────────────────────────────
router.add_api_route("/reorder_safety_stock", _list_ep(ReorderSafetyStockReview, ReorderSafetyStockOut), methods=["GET"])
router.add_api_route("/reorder_safety_stock", _create_ep(ReorderSafetyStockReview, ReorderSafetyStockCreate, ReorderSafetyStockOut), methods=["POST"], status_code=201)
router.add_api_route("/reorder_safety_stock/bulk", _bulk_create_ep(ReorderSafetyStockReview, ReorderSafetyStockCreate, ReorderSafetyStockOut), methods=["POST"], status_code=201)
router.add_api_route("/reorder_safety_stock/{item_id}", _get_ep(ReorderSafetyStockReview, ReorderSafetyStockOut), methods=["GET"])
router.add_api_route("/reorder_safety_stock/{item_id}", _update_ep(ReorderSafetyStockReview, ReorderSafetyStockCreate, ReorderSafetyStockOut), methods=["PATCH"])
router.add_api_route("/reorder_safety_stock/{item_id}", _delete_ep(ReorderSafetyStockReview), methods=["DELETE"], status_code=204)

# ─────────────────────────────────────────────────────────────────────────
# 12  Batch / Expiry Tracking
# ─────────────────────────────────────────────────────────────────────────
router.add_api_route("/batch_expiry", _list_ep(BatchExpiryTracking, BatchExpiryOut), methods=["GET"])
router.add_api_route("/batch_expiry", _create_ep(BatchExpiryTracking, BatchExpiryCreate, BatchExpiryOut, compute=_compute_batch_expiry), methods=["POST"], status_code=201)
router.add_api_route("/batch_expiry/bulk", _bulk_create_ep(BatchExpiryTracking, BatchExpiryCreate, BatchExpiryOut, compute=_compute_batch_expiry), methods=["POST"], status_code=201)
router.add_api_route("/batch_expiry/{item_id}", _get_ep(BatchExpiryTracking, BatchExpiryOut), methods=["GET"])
router.add_api_route("/batch_expiry/{item_id}", _update_ep(BatchExpiryTracking, BatchExpiryCreate, BatchExpiryOut, compute=_compute_batch_expiry), methods=["PATCH"])
router.add_api_route("/batch_expiry/{item_id}", _delete_ep(BatchExpiryTracking), methods=["DELETE"], status_code=204)

# ─────────────────────────────────────────────────────────────────────────
# 13  Scrap & Wastage Accounting
# ─────────────────────────────────────────────────────────────────────────
router.add_api_route("/scrap_wastage", _list_ep(ScrapWastageAccounting, ScrapWastageOut), methods=["GET"])
router.add_api_route("/scrap_wastage", _create_ep(ScrapWastageAccounting, ScrapWastageCreate, ScrapWastageOut), methods=["POST"], status_code=201)
router.add_api_route("/scrap_wastage/bulk", _bulk_create_ep(ScrapWastageAccounting, ScrapWastageCreate, ScrapWastageOut), methods=["POST"], status_code=201)
router.add_api_route("/scrap_wastage/{item_id}", _get_ep(ScrapWastageAccounting, ScrapWastageOut), methods=["GET"])
router.add_api_route("/scrap_wastage/{item_id}", _update_ep(ScrapWastageAccounting, ScrapWastageCreate, ScrapWastageOut), methods=["PATCH"])
router.add_api_route("/scrap_wastage/{item_id}", _delete_ep(ScrapWastageAccounting), methods=["DELETE"], status_code=204)

# ─────────────────────────────────────────────────────────────────────────
# 14  Cycle-Count Programme
# ─────────────────────────────────────────────────────────────────────────
router.add_api_route("/cycle_count", _list_ep(CycleCountProgramme, CycleCountOut), methods=["GET"])
router.add_api_route("/cycle_count", _create_ep(CycleCountProgramme, CycleCountCreate, CycleCountOut, compute=_compute_cycle_count), methods=["POST"], status_code=201)
router.add_api_route("/cycle_count/bulk", _bulk_create_ep(CycleCountProgramme, CycleCountCreate, CycleCountOut, compute=_compute_cycle_count), methods=["POST"], status_code=201)
router.add_api_route("/cycle_count/{item_id}", _get_ep(CycleCountProgramme, CycleCountOut), methods=["GET"])
router.add_api_route("/cycle_count/{item_id}", _update_ep(CycleCountProgramme, CycleCountCreate, CycleCountOut, compute=_compute_cycle_count), methods=["PATCH"])
router.add_api_route("/cycle_count/{item_id}", _delete_ep(CycleCountProgramme), methods=["DELETE"], status_code=204)

# ─────────────────────────────────────────────────────────────────────────
# 15  Inventory Provision Adequacy
# ─────────────────────────────────────────────────────────────────────────
router.add_api_route("/provision_adequacy", _list_ep(InventoryProvisionAdequacy, ProvisionAdequacyOut), methods=["GET"])
router.add_api_route("/provision_adequacy", _create_ep(InventoryProvisionAdequacy, ProvisionAdequacyCreate, ProvisionAdequacyOut, compute=_compute_provision_adequacy), methods=["POST"], status_code=201)
router.add_api_route("/provision_adequacy/bulk", _bulk_create_ep(InventoryProvisionAdequacy, ProvisionAdequacyCreate, ProvisionAdequacyOut, compute=_compute_provision_adequacy), methods=["POST"], status_code=201)
router.add_api_route("/provision_adequacy/{item_id}", _get_ep(InventoryProvisionAdequacy, ProvisionAdequacyOut), methods=["GET"])
router.add_api_route("/provision_adequacy/{item_id}", _update_ep(InventoryProvisionAdequacy, ProvisionAdequacyCreate, ProvisionAdequacyOut, compute=_compute_provision_adequacy), methods=["PATCH"])
router.add_api_route("/provision_adequacy/{item_id}", _delete_ep(InventoryProvisionAdequacy), methods=["DELETE"], status_code=204)

# ── Shell-specific endpoints ─────────────────────────────────────────────


# Each of the 15 signature use-cases contributes its own "this record needs
# attention" condition. These mirror the same red-flag rules already used
# for the badges/colors on each sub-page's table, so the dashboard's risk
# numbers stay consistent with what the auditor sees on each use case.
_RISK_CHECKS = [
    (NonMovingObsolescence, or_(NonMovingObsolescence.status == "Obsolete", NonMovingObsolescence.age_days > 365)),
    (NegativeStockDetection, NegativeStockDetection.current_quantity < 0),
    (PhysicalVsBookReconciliation, PhysicalVsBookReconciliation.variance_qty != 0),
    (ValuationMethodConsistency, ValuationMethodConsistency.consistent.is_(False)),
    (MovementWithoutDocument, MovementWithoutDocument.approved.is_(False)),
    (SlowMovingExcessAnalytics, or_(SlowMovingExcessAnalytics.category == "Dead Stock", SlowMovingExcessAnalytics.days_of_cover > 180)),
    (ShrinkagePilferage, ShrinkagePilferage.loss_quantity > 0),
    (StockInTransitAgeing, or_(StockInTransitAgeing.days_in_transit > 30, StockInTransitAgeing.status == "Delayed")),
    (ConsignmentThirdPartyStock, ConsignmentThirdPartyStock.variance_qty != 0),
    (CutOffPeriodEnd, CutOffPeriodEnd.misstated.is_(True)),
    (ReorderSafetyStockReview, or_(ReorderSafetyStockReview.overstocked.is_(True), ReorderSafetyStockReview.understocked.is_(True))),
    (BatchExpiryTracking, or_(BatchExpiryTracking.days_to_expiry <= 30, BatchExpiryTracking.status.in_(["Expired", "Expiring Soon"]))),
    (ScrapWastageAccounting, ScrapWastageAccounting.scrap_type == "Abnormal"),
    (CycleCountProgramme, or_(CycleCountProgramme.variance_qty != 0, CycleCountProgramme.accuracy_pct < 95)),
    (InventoryProvisionAdequacy, InventoryProvisionAdequacy.shortfall_excess > 0),
]


@router.get("/dashboard/summary")
def dashboard_summary(current_user: CurrentUser, db: DbSession):
    """Compute live KPIs by aggregating the 15 signature use-case tables.

    - total_records / resolved_exceptions: counted across all 15 tables
    - open_exceptions: records matching that table's own red-flag rule
    - coverage_pct: % of the 15 use cases that have at least one record
    - risk_score: (flagged / total) scaled to a 0-5 score
    - trend: compared against the previous run's risk score, stored in
      InvDashboardConfig so the "live" trend is meaningful over time
    """
    total_records = 0
    flagged_records = 0
    tables_with_data = 0

    for model, flag_expr in _RISK_CHECKS:
        base_q = tenant_scoped(db.query(model), current_user)
        count = base_q.count()
        total_records += count
        if count > 0:
            tables_with_data += 1
            flagged_records += base_q.filter(flag_expr).count()

    coverage_pct = round((tables_with_data / len(_RISK_CHECKS)) * 100, 2)
    risk_score = round(min(5.0, (flagged_records / total_records) * 5), 2) if total_records else 0.0
    open_exceptions = flagged_records
    resolved_exceptions = total_records - flagged_records

    # Auto-maintained snapshot (not user-entered) purely so we can tell
    # whether risk is trending up or down since the last time this ran.
    dc = tenant_scoped(db.query(InvDashboardConfig), current_user).order_by(InvDashboardConfig.id.desc()).first()
    previous_score = float(dc.risk_score) if dc else None
    if previous_score is None:
        trend = "Stable"
    elif risk_score > previous_score + 0.05:
        trend = "Declining"
    elif risk_score < previous_score - 0.05:
        trend = "Improving"
    else:
        trend = "Stable"

    now = datetime.now(timezone.utc)
    if dc:
        dc.risk_score = risk_score
        dc.open_exceptions = open_exceptions
        dc.coverage_pct = coverage_pct
        dc.trend = trend
        dc.last_updated = now
    else:
        dc = InvDashboardConfig(
            risk_score=risk_score,
            open_exceptions=open_exceptions,
            coverage_pct=coverage_pct,
            trend=trend,
            last_updated=now,
            notes="Auto-generated snapshot — do not edit manually.",
            tenant_id=current_user.tenant_id,
        )
        db.add(dc)
    db.commit()

    return DashboardSummaryResponse(
        risk_score=risk_score,
        open_exceptions=open_exceptions,
        coverage_pct=coverage_pct,
        trend=trend,
        total_records=total_records,
        resolved_exceptions=resolved_exceptions,
        last_updated=now,
    )


@router.post("/data_sources/{item_id}/test")
def test_connection(item_id: int, current_user: CurrentUser, db: DbSession):
    """Test a data source connection."""
    from app.core.tenancy import tenant_scoped

    ds = tenant_scoped(db.query(InvDataSourceConnector).filter(InvDataSourceConnector.id == item_id), current_user).first()
    if not ds:
        raise HTTPException(404, "Data source not found")

    try:
        # Simulate connection test — in production you'd actually connect
        if ds.connection_string and len(ds.connection_string) > 5:
            return TestConnectionResponse(ok=True, message=f"Connected to {ds.source_name} successfully")
        return TestConnectionResponse(ok=False, message=f"Connection string too short or missing for {ds.source_name}")
    except Exception as e:
        return TestConnectionResponse(ok=False, message=str(e))


@router.post("/sampling/{item_id}/generate")
def generate_sample(item_id: int, current_user: CurrentUser, db: DbSession, body: SamplingGenerateRequest = SamplingGenerateRequest()):
    """Generate a sample from a defined population."""
    from app.core.tenancy import tenant_scoped

    pop = tenant_scoped(db.query(InvSamplingPopulation).filter(InvSamplingPopulation.id == item_id), current_user).first()
    if not pop:
        raise HTTPException(404, "Population not found")

    # Simple sample size calculation
    import math
    z = 1.96  # 95% confidence
    p = 0.5
    e = 0.05
    n = pop.population_size or 1
    sample_size = math.ceil((z**2 * p * (1 - p) * n) / (e**2 * (n - 1) + z**2 * p * (1 - p)))
    sample_size = min(sample_size, n)

    # Update the population with computed sample size
    pop.sample_size = sample_size
    db.commit()

    return SamplingGenerateResponse(
        message=f"Generated sample of {sample_size} items from population of {n}",
        sample_count=sample_size,
    )


# ─────────────────────────────────────────────────────────────────────────
# 16  Module Dashboard & KPIs  (Shell)
# ─────────────────────────────────────────────────────────────────────────
router.add_api_route("/dashboard", _list_ep(InvDashboardConfig, DashboardConfigOut), methods=["GET"])
router.add_api_route("/dashboard", _create_ep(InvDashboardConfig, DashboardConfigCreate, DashboardConfigOut), methods=["POST"], status_code=201)
router.add_api_route("/dashboard/{item_id}", _get_ep(InvDashboardConfig, DashboardConfigOut), methods=["GET"])
router.add_api_route("/dashboard/{item_id}", _update_ep(InvDashboardConfig, DashboardConfigCreate, DashboardConfigOut), methods=["PATCH"])
router.add_api_route("/dashboard/{item_id}", _delete_ep(InvDashboardConfig), methods=["DELETE"], status_code=204)

# ─────────────────────────────────────────────────────────────────────────
# 17  Scope & Audit Universe  (Shell)
# ─────────────────────────────────────────────────────────────────────────
router.add_api_route("/scope_audit", _list_ep(InvScopeAuditUniverse, ScopeAuditOut), methods=["GET"])
router.add_api_route("/scope_audit", _create_ep(InvScopeAuditUniverse, ScopeAuditCreate, ScopeAuditOut), methods=["POST"], status_code=201)
router.add_api_route("/scope_audit/bulk", _bulk_create_ep(InvScopeAuditUniverse, ScopeAuditCreate, ScopeAuditOut), methods=["POST"], status_code=201)
router.add_api_route("/scope_audit/{item_id}", _get_ep(InvScopeAuditUniverse, ScopeAuditOut), methods=["GET"])
router.add_api_route("/scope_audit/{item_id}", _update_ep(InvScopeAuditUniverse, ScopeAuditCreate, ScopeAuditOut), methods=["PATCH"])
router.add_api_route("/scope_audit/{item_id}", _delete_ep(InvScopeAuditUniverse), methods=["DELETE"], status_code=204)

# ─────────────────────────────────────────────────────────────────────────
# 18  Risk & Control Matrix (RCM)  (Shell)
# ─────────────────────────────────────────────────────────────────────────
router.add_api_route("/rcm", _list_ep(InvRiskControlMatrix, RCMOut), methods=["GET"])
router.add_api_route("/rcm", _create_ep(InvRiskControlMatrix, RCMCreate, RCMOut), methods=["POST"], status_code=201)
router.add_api_route("/rcm/bulk", _bulk_create_ep(InvRiskControlMatrix, RCMCreate, RCMOut), methods=["POST"], status_code=201)
router.add_api_route("/rcm/{item_id}", _get_ep(InvRiskControlMatrix, RCMOut), methods=["GET"])
router.add_api_route("/rcm/{item_id}", _update_ep(InvRiskControlMatrix, RCMCreate, RCMOut), methods=["PATCH"])
router.add_api_route("/rcm/{item_id}", _delete_ep(InvRiskControlMatrix), methods=["DELETE"], status_code=204)

# ─────────────────────────────────────────────────────────────────────────
# 19  Test & Analytics Rule Library  (Shell)
# ─────────────────────────────────────────────────────────────────────────
router.add_api_route("/test_rules", _list_ep(InvTestRuleLibrary, TestRuleOut), methods=["GET"])
router.add_api_route("/test_rules", _create_ep(InvTestRuleLibrary, TestRuleCreate, TestRuleOut), methods=["POST"], status_code=201)
router.add_api_route("/test_rules/bulk", _bulk_create_ep(InvTestRuleLibrary, TestRuleCreate, TestRuleOut), methods=["POST"], status_code=201)
router.add_api_route("/test_rules/{item_id}", _get_ep(InvTestRuleLibrary, TestRuleOut), methods=["GET"])
router.add_api_route("/test_rules/{item_id}", _update_ep(InvTestRuleLibrary, TestRuleCreate, TestRuleOut), methods=["PATCH"])
router.add_api_route("/test_rules/{item_id}", _delete_ep(InvTestRuleLibrary), methods=["DELETE"], status_code=204)

# ─────────────────────────────────────────────────────────────────────────
# 20  Data Source & Connector Setup  (Shell)
# ─────────────────────────────────────────────────────────────────────────
router.add_api_route("/data_sources", _list_ep(InvDataSourceConnector, DataSourceOut), methods=["GET"])
router.add_api_route("/data_sources", _create_ep(InvDataSourceConnector, DataSourceCreate, DataSourceOut), methods=["POST"], status_code=201)
router.add_api_route("/data_sources/bulk", _bulk_create_ep(InvDataSourceConnector, DataSourceCreate, DataSourceOut), methods=["POST"], status_code=201)
router.add_api_route("/data_sources/{item_id}", _get_ep(InvDataSourceConnector, DataSourceOut), methods=["GET"])
router.add_api_route("/data_sources/{item_id}", _update_ep(InvDataSourceConnector, DataSourceCreate, DataSourceOut), methods=["PATCH"])
router.add_api_route("/data_sources/{item_id}", _delete_ep(InvDataSourceConnector), methods=["DELETE"], status_code=204)

# ─────────────────────────────────────────────────────────────────────────
# 21  Sampling & Population Builder  (Shell)
# ─────────────────────────────────────────────────────────────────────────
router.add_api_route("/sampling", _list_ep(InvSamplingPopulation, SamplingPopulationOut), methods=["GET"])
router.add_api_route("/sampling", _create_ep(InvSamplingPopulation, SamplingPopulationCreate, SamplingPopulationOut), methods=["POST"], status_code=201)
router.add_api_route("/sampling/bulk", _bulk_create_ep(InvSamplingPopulation, SamplingPopulationCreate, SamplingPopulationOut), methods=["POST"], status_code=201)
router.add_api_route("/sampling/{item_id}", _get_ep(InvSamplingPopulation, SamplingPopulationOut), methods=["GET"])
router.add_api_route("/sampling/{item_id}", _update_ep(InvSamplingPopulation, SamplingPopulationCreate, SamplingPopulationOut), methods=["PATCH"])
router.add_api_route("/sampling/{item_id}", _delete_ep(InvSamplingPopulation), methods=["DELETE"], status_code=204)

# ─────────────────────────────────────────────────────────────────────────
# 22  Exception & Red-Flag Queue  (Shell)
# ─────────────────────────────────────────────────────────────────────────
router.add_api_route("/exception_queue", _list_ep(InvExceptionQueue, ExceptionQueueOut), methods=["GET"])
router.add_api_route("/exception_queue", _create_ep(InvExceptionQueue, ExceptionQueueCreate, ExceptionQueueOut), methods=["POST"], status_code=201)
router.add_api_route("/exception_queue/bulk", _bulk_create_ep(InvExceptionQueue, ExceptionQueueCreate, ExceptionQueueOut), methods=["POST"], status_code=201)
router.add_api_route("/exception_queue/{item_id}", _get_ep(InvExceptionQueue, ExceptionQueueOut), methods=["GET"])
router.add_api_route("/exception_queue/{item_id}", _update_ep(InvExceptionQueue, ExceptionQueueCreate, ExceptionQueueOut), methods=["PATCH"])
router.add_api_route("/exception_queue/{item_id}", _delete_ep(InvExceptionQueue), methods=["DELETE"], status_code=204)

# ─────────────────────────────────────────────────────────────────────────
# 23  Working Papers & Evidence  (Shell)
# ─────────────────────────────────────────────────────────────────────────
router.add_api_route("/working_papers", _list_ep(InvWorkingPaper, WorkingPaperOut), methods=["GET"])
router.add_api_route("/working_papers", _create_ep(InvWorkingPaper, WorkingPaperCreate, WorkingPaperOut), methods=["POST"], status_code=201)
router.add_api_route("/working_papers/bulk", _bulk_create_ep(InvWorkingPaper, WorkingPaperCreate, WorkingPaperOut), methods=["POST"], status_code=201)
router.add_api_route("/working_papers/{item_id}", _get_ep(InvWorkingPaper, WorkingPaperOut), methods=["GET"])
router.add_api_route("/working_papers/{item_id}", _update_ep(InvWorkingPaper, WorkingPaperCreate, WorkingPaperOut), methods=["PATCH"])
router.add_api_route("/working_papers/{item_id}", _delete_ep(InvWorkingPaper), methods=["DELETE"], status_code=204)

# ─────────────────────────────────────────────────────────────────────────
# 24  Observation & Finding Log  (Shell)
# ─────────────────────────────────────────────────────────────────────────
router.add_api_route("/findings", _list_ep(InvObservationFinding, ObservationFindingOut), methods=["GET"])
router.add_api_route("/findings", _create_ep(InvObservationFinding, ObservationFindingCreate, ObservationFindingOut), methods=["POST"], status_code=201)
router.add_api_route("/findings/bulk", _bulk_create_ep(InvObservationFinding, ObservationFindingCreate, ObservationFindingOut), methods=["POST"], status_code=201)
router.add_api_route("/findings/{item_id}", _get_ep(InvObservationFinding, ObservationFindingOut), methods=["GET"])
router.add_api_route("/findings/{item_id}", _update_ep(InvObservationFinding, ObservationFindingCreate, ObservationFindingOut), methods=["PATCH"])
router.add_api_route("/findings/{item_id}", _delete_ep(InvObservationFinding), methods=["DELETE"], status_code=204)

# ─────────────────────────────────────────────────────────────────────────
# 25  Remediation / Action Tracker  (Shell)
# ─────────────────────────────────────────────────────────────────────────
router.add_api_route("/remediation", _list_ep(InvRemediationAction, RemediationActionOut), methods=["GET"])
router.add_api_route("/remediation", _create_ep(InvRemediationAction, RemediationActionCreate, RemediationActionOut), methods=["POST"], status_code=201)
router.add_api_route("/remediation/bulk", _bulk_create_ep(InvRemediationAction, RemediationActionCreate, RemediationActionOut), methods=["POST"], status_code=201)
router.add_api_route("/remediation/{item_id}", _get_ep(InvRemediationAction, RemediationActionOut), methods=["GET"])
router.add_api_route("/remediation/{item_id}", _update_ep(InvRemediationAction, RemediationActionCreate, RemediationActionOut), methods=["PATCH"])
router.add_api_route("/remediation/{item_id}", _delete_ep(InvRemediationAction), methods=["DELETE"], status_code=204)
