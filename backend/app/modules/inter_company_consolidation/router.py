from typing import Optional
from fastapi import APIRouter, HTTPException, Query
from sqlalchemy import desc, asc

from app.api.deps import CurrentUser, DbSession
from app.core.tenancy import tenant_scoped

from .models import (
    InterCompanyConsolidationRegistry,
    InterCompanyTransaction,
    InterCompanyException,
    InterCompanyGroupStructure,
    InterCompanyAuditLog
)
from .schemas import (
    RegistryCreate, RegistryUpdate, RegistryOut,
    TransactionCreate, TransactionUpdate, TransactionOut,
    ExceptionCreate, ExceptionUpdate, ExceptionOut,
    GroupStructureCreate, GroupStructureUpdate, GroupStructureOut,
    DashboardSummary
)

MANIFEST = {
    "name": "inter_company_consolidation",
    "title": "Inter-Company & Consolidation",
    "description": "Ensure inter-company balances eliminate correctly and consolidation is accurate across entities, currencies, and ownership structures.",
    "icon": "wallet",
    "group": "Finance & Close",
    "industry": "",
    "version": "1.0.0",
    "owner": "unassigned",
}

router = APIRouter()


def log_audit(db: DbSession, current_user: CurrentUser, action: str, entity_type: str, entity_id: Optional[int], details: str):
    log = InterCompanyAuditLog(
        user_email=current_user.email,
        action=action,
        entity_type=entity_type,
        entity_id=entity_id,
        details=details,
        tenant_id=current_user.tenant_id
    )
    db.add(log)
    db.commit()


# --- Group Structure Endpoints ---
@router.get("/group-structure", response_model=list[GroupStructureOut])
def list_group_structure(
    current_user: CurrentUser,
    db: DbSession,
    search: Optional[str] = None,
    sort_by: Optional[str] = "id",
    sort_order: Optional[str] = "asc",
    page: int = 1,
    limit: int = 50
):
    q = tenant_scoped(db.query(InterCompanyGroupStructure), current_user).filter(
        InterCompanyGroupStructure.is_deleted == False
    )

    if search:
        q = q.filter(InterCompanyGroupStructure.entity_name.ilike(f"%{search}%"))

    # Sorting
    col = getattr(InterCompanyGroupStructure, sort_by, InterCompanyGroupStructure.id)
    order_func = desc if sort_order == "desc" else asc
    q = q.order_by(order_func(col))

    # Pagination
    q = q.offset((page - 1) * limit).limit(limit)
    return [GroupStructureOut.model_validate(x) for x in q.all()]


@router.post("/group-structure", response_model=GroupStructureOut, status_code=201)
def create_group_structure(body: GroupStructureCreate, current_user: CurrentUser, db: DbSession):
    item = InterCompanyGroupStructure(
        parent_id=body.parent_id,
        entity_name=body.entity_name,
        entity_type=body.entity_type,
        ownership_pct=body.ownership_pct,
        consolidation_method=body.consolidation_method,
        tenant_id=current_user.tenant_id
    )
    db.add(item)
    db.commit()
    db.refresh(item)
    log_audit(db, current_user, "CREATE", "GroupStructure", item.id, f"Created group structure: {item.entity_name}")
    return GroupStructureOut.model_validate(item)


@router.put("/group-structure/{item_id}", response_model=GroupStructureOut)
def update_group_structure(item_id: int, body: GroupStructureUpdate, current_user: CurrentUser, db: DbSession):
    item = tenant_scoped(
        db.query(InterCompanyGroupStructure).filter(
            InterCompanyGroupStructure.id == item_id,
            InterCompanyGroupStructure.is_deleted == False
        ),
        current_user
    ).first()
    if not item:
        raise HTTPException(404, "Group structure entity not found")

    for k, v in body.model_dump(exclude_unset=True).items():
        setattr(item, k, v)

    db.commit()
    db.refresh(item)
    log_audit(db, current_user, "UPDATE", "GroupStructure", item.id, f"Updated group structure: {item.entity_name}")
    return GroupStructureOut.model_validate(item)


@router.delete("/group-structure/{item_id}", status_code=204)
def delete_group_structure(item_id: int, current_user: CurrentUser, db: DbSession):
    item = tenant_scoped(
        db.query(InterCompanyGroupStructure).filter(
            InterCompanyGroupStructure.id == item_id,
            InterCompanyGroupStructure.is_deleted == False
        ),
        current_user
    ).first()
    if not item:
        raise HTTPException(404, "Group structure entity not found")

    item.is_deleted = True
    db.commit()
    log_audit(db, current_user, "DELETE", "GroupStructure", item.id, f"Soft deleted group structure: {item.entity_name}")


# --- Registry Endpoints ---
@router.get("/registry/{registry_type}", response_model=list[RegistryOut])
def list_registry(
    registry_type: str,
    current_user: CurrentUser,
    db: DbSession,
    search: Optional[str] = None,
    sort_by: Optional[str] = "id",
    sort_order: Optional[str] = "asc",
    filter_status: Optional[str] = None,
    page: int = 1,
    limit: int = 50
):
    reg_type = registry_type.upper()
    q = tenant_scoped(db.query(InterCompanyConsolidationRegistry), current_user).filter(
        InterCompanyConsolidationRegistry.registry_type == reg_type,
        InterCompanyConsolidationRegistry.is_deleted == False
    )

    if search:
        q = q.filter(
            (InterCompanyConsolidationRegistry.title.ilike(f"%{search}%")) |
            (InterCompanyConsolidationRegistry.identifier.ilike(f"%{search}%")) |
            (InterCompanyConsolidationRegistry.remarks.ilike(f"%{search}%"))
        )

    if filter_status:
        q = q.filter(InterCompanyConsolidationRegistry.status == filter_status)

    # Sorting
    col = getattr(InterCompanyConsolidationRegistry, sort_by, InterCompanyConsolidationRegistry.id)
    order_func = desc if sort_order == "desc" else asc
    q = q.order_by(order_func(col))

    # Pagination
    q = q.offset((page - 1) * limit).limit(limit)
    return [RegistryOut.model_validate(x) for x in q.all()]


@router.post("/registry/{registry_type}", response_model=RegistryOut, status_code=201)
def create_registry(registry_type: str, body: RegistryCreate, current_user: CurrentUser, db: DbSession):
    reg_type = registry_type.upper()
    item = InterCompanyConsolidationRegistry(
        registry_type=reg_type,
        title=body.title,
        identifier=body.identifier,
        status=body.status,
        date_value=body.date_value,
        remarks=body.remarks,
        tenant_id=current_user.tenant_id
    )
    db.add(item)
    db.commit()
    db.refresh(item)
    log_audit(db, current_user, "CREATE", f"Registry:{reg_type}", item.id, f"Created registry: {item.title}")
    return RegistryOut.model_validate(item)


@router.put("/registry/{registry_type}/{item_id}", response_model=RegistryOut)
def update_registry(registry_type: str, item_id: int, body: RegistryUpdate, current_user: CurrentUser, db: DbSession):
    reg_type = registry_type.upper()
    item = tenant_scoped(
        db.query(InterCompanyConsolidationRegistry).filter(
            InterCompanyConsolidationRegistry.id == item_id,
            InterCompanyConsolidationRegistry.registry_type == reg_type,
            InterCompanyConsolidationRegistry.is_deleted == False
        ),
        current_user
    ).first()
    if not item:
        raise HTTPException(404, "Registry item not found")

    for k, v in body.model_dump(exclude_unset=True).items():
        setattr(item, k, v)

    db.commit()
    db.refresh(item)
    log_audit(db, current_user, "UPDATE", f"Registry:{reg_type}", item.id, f"Updated registry: {item.title}")
    return RegistryOut.model_validate(item)


@router.delete("/registry/{registry_type}/{item_id}", status_code=204)
def delete_registry(registry_type: str, item_id: int, current_user: CurrentUser, db: DbSession):
    reg_type = registry_type.upper()
    item = tenant_scoped(
        db.query(InterCompanyConsolidationRegistry).filter(
            InterCompanyConsolidationRegistry.id == item_id,
            InterCompanyConsolidationRegistry.registry_type == reg_type,
            InterCompanyConsolidationRegistry.is_deleted == False
        ),
        current_user
    ).first()
    if not item:
        raise HTTPException(404, "Registry item not found")

    item.is_deleted = True
    db.commit()
    log_audit(db, current_user, "DELETE", f"Registry:{reg_type}", item.id, f"Soft deleted registry: {item.title}")


# --- Transaction Endpoints ---
@router.get("/transactions/{sub_page}", response_model=list[TransactionOut])
def list_transactions(
    sub_page: str,
    current_user: CurrentUser,
    db: DbSession,
    search: Optional[str] = None,
    sort_by: Optional[str] = "id",
    sort_order: Optional[str] = "asc",
    page: int = 1,
    limit: int = 50
):
    q = tenant_scoped(db.query(InterCompanyTransaction), current_user).filter(
        InterCompanyTransaction.sub_page == sub_page,
        InterCompanyTransaction.is_deleted == False
    )

    if search:
        q = q.filter(
            (InterCompanyTransaction.entity_a.ilike(f"%{search}%")) |
            (InterCompanyTransaction.entity_b.ilike(f"%{search}%"))
        )

    # Sorting
    col = getattr(InterCompanyTransaction, sort_by, InterCompanyTransaction.id)
    order_func = desc if sort_order == "desc" else asc
    q = q.order_by(order_func(col))

    # Pagination
    q = q.offset((page - 1) * limit).limit(limit)
    return [TransactionOut.model_validate(x) for x in q.all()]


@router.post("/transactions/{sub_page}", response_model=TransactionOut, status_code=201)
def create_transaction(sub_page: str, body: TransactionCreate, current_user: CurrentUser, db: DbSession):
    item = InterCompanyTransaction(
        sub_page=sub_page,
        entity_a=body.entity_a,
        entity_b=body.entity_b,
        amount_a=body.amount_a,
        amount_b=body.amount_b,
        currency=body.currency,
        variance=body.variance,
        rate=body.rate,
        status=body.status,
        tenant_id=current_user.tenant_id
    )
    db.add(item)
    db.commit()
    db.refresh(item)
    log_audit(db, current_user, "CREATE", f"Transaction:{sub_page}", item.id, f"Created transaction for {item.entity_a}")
    return TransactionOut.model_validate(item)


@router.put("/transactions/{sub_page}/{item_id}", response_model=TransactionOut)
def update_transaction(sub_page: str, item_id: int, body: TransactionUpdate, current_user: CurrentUser, db: DbSession):
    item = tenant_scoped(
        db.query(InterCompanyTransaction).filter(
            InterCompanyTransaction.id == item_id,
            InterCompanyTransaction.sub_page == sub_page,
            InterCompanyTransaction.is_deleted == False
        ),
        current_user
    ).first()
    if not item:
        raise HTTPException(404, "Transaction not found")

    for k, v in body.model_dump(exclude_unset=True).items():
        setattr(item, k, v)

    db.commit()
    db.refresh(item)
    log_audit(db, current_user, "UPDATE", f"Transaction:{sub_page}", item.id, f"Updated transaction for {item.entity_a}")
    return TransactionOut.model_validate(item)


@router.delete("/transactions/{sub_page}/{item_id}", status_code=204)
def delete_transaction(sub_page: str, item_id: int, current_user: CurrentUser, db: DbSession):
    item = tenant_scoped(
        db.query(InterCompanyTransaction).filter(
            InterCompanyTransaction.id == item_id,
            InterCompanyTransaction.sub_page == sub_page,
            InterCompanyTransaction.is_deleted == False
        ),
        current_user
    ).first()
    if not item:
        raise HTTPException(404, "Transaction not found")

    item.is_deleted = True
    db.commit()
    log_audit(db, current_user, "DELETE", f"Transaction:{sub_page}", item.id, f"Soft deleted transaction for {item.entity_a}")


# --- Exceptions Endpoints ---
@router.get("/exceptions", response_model=list[ExceptionOut])
def list_exceptions(
    current_user: CurrentUser,
    db: DbSession,
    search: Optional[str] = None,
    sort_by: Optional[str] = "id",
    sort_order: Optional[str] = "asc",
    page: int = 1,
    limit: int = 50
):
    q = tenant_scoped(db.query(InterCompanyException), current_user).filter(
        InterCompanyException.is_deleted == False
    )

    if search:
        q = q.filter(
            (InterCompanyException.sub_page.ilike(f"%{search}%")) |
            (InterCompanyException.rule_violated.ilike(f"%{search}%")) |
            (InterCompanyException.notes.ilike(f"%{search}%"))
        )

    # Sorting
    col = getattr(InterCompanyException, sort_by, InterCompanyException.id)
    order_func = desc if sort_order == "desc" else asc
    q = q.order_by(order_func(col))

    # Pagination
    q = q.offset((page - 1) * limit).limit(limit)
    return [ExceptionOut.model_validate(x) for x in q.all()]


@router.post("/exceptions", response_model=ExceptionOut, status_code=201)
def create_exception(body: ExceptionCreate, current_user: CurrentUser, db: DbSession):
    item = InterCompanyException(
        sub_page=body.sub_page,
        rule_violated=body.rule_violated,
        severity=body.severity,
        status=body.status,
        notes=body.notes,
        tenant_id=current_user.tenant_id
    )
    db.add(item)
    db.commit()
    db.refresh(item)
    log_audit(db, current_user, "CREATE", "Exception", item.id, f"Logged exception: {item.rule_violated}")
    return ExceptionOut.model_validate(item)


@router.put("/exceptions/{item_id}", response_model=ExceptionOut)
def update_exception(item_id: int, body: ExceptionUpdate, current_user: CurrentUser, db: DbSession):
    item = tenant_scoped(
        db.query(InterCompanyException).filter(
            InterCompanyException.id == item_id,
            InterCompanyException.is_deleted == False
        ),
        current_user
    ).first()
    if not item:
        raise HTTPException(404, "Exception not found")

    for k, v in body.model_dump(exclude_unset=True).items():
        setattr(item, k, v)

    db.commit()
    db.refresh(item)
    log_audit(db, current_user, "UPDATE", "Exception", item.id, f"Updated exception: {item.rule_violated}")
    return ExceptionOut.model_validate(item)


@router.delete("/exceptions/{item_id}", status_code=204)
def delete_exception(item_id: int, current_user: CurrentUser, db: DbSession):
    item = tenant_scoped(
        db.query(InterCompanyException).filter(
            InterCompanyException.id == item_id,
            InterCompanyException.is_deleted == False
        ),
        current_user
    ).first()
    if not item:
        raise HTTPException(404, "Exception not found")

    item.is_deleted = True
    db.commit()
    log_audit(db, current_user, "DELETE", "Exception", item.id, f"Soft deleted exception: {item.rule_violated}")


# --- Dashboard Summary ---
@router.get("/dashboard-summary", response_model=DashboardSummary)
def get_dashboard_summary(current_user: CurrentUser, db: DbSession):
    # Retrieve all non-deleted exceptions
    exceptions_list = tenant_scoped(db.query(InterCompanyException), current_user).filter(
        InterCompanyException.is_deleted == False
    ).all()

    open_exceptions = sum(1 for e in exceptions_list if e.status.lower() in ("open", "active"))
    closed_exceptions = sum(1 for e in exceptions_list if e.status.lower() == "resolved")

    # Match percentage based on registry balance matches
    balances = tenant_scoped(db.query(InterCompanyConsolidationRegistry), current_user).filter(
        InterCompanyConsolidationRegistry.registry_type == "BALANCE",
        InterCompanyConsolidationRegistry.is_deleted == False
    ).all()
    total_bal = len(balances)
    matched_bal = sum(1 for b in balances if b.status.lower() == "matched")
    matched_pct = (matched_bal / total_bal * 100.0) if total_bal > 0 else 100.0

    # Risk score based on severity of open exceptions
    # Low = 10, Medium = 25, High = 50
    risk_sum = 0
    for e in exceptions_list:
        if e.status.lower() in ("open", "active"):
            if e.severity.lower() == "high":
                risk_sum += 50
            elif e.severity.lower() == "medium":
                risk_sum += 25
            else:
                risk_sum += 10
    risk_index = min(max(risk_sum, 0.0), 100.0)

    # Mock parameters representing consolidation analytics summaries
    return DashboardSummary(
        risk_index=float(risk_index),
        matched_balances=float(matched_pct),
        open_differences=int(open_exceptions),
        closed_issues=int(closed_exceptions),
        pending_eliminations=5,
        currency_exposure=125000.0,
        nci_summary=450000.0,
        goodwill_summary=850000.0
    )
