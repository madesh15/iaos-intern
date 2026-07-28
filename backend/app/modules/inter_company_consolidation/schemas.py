from typing import Optional
from pydantic import BaseModel


# --- Registry ---
class RegistryCreate(BaseModel):
    title: str
    identifier: Optional[str] = ""
    status: Optional[str] = "Pending"
    date_value: Optional[str] = ""
    remarks: Optional[str] = ""


class RegistryUpdate(BaseModel):
    title: Optional[str] = None
    identifier: Optional[str] = None
    status: Optional[str] = None
    date_value: Optional[str] = None
    remarks: Optional[str] = None


class RegistryOut(BaseModel):
    id: int
    registry_type: str
    title: str
    identifier: str
    status: str
    date_value: str
    remarks: str

    model_config = {"from_attributes": True}


# --- Transactions ---
class TransactionCreate(BaseModel):
    entity_a: str
    entity_b: Optional[str] = ""
    amount_a: Optional[float] = 0.0
    amount_b: Optional[float] = 0.0
    currency: Optional[str] = "INR"
    variance: Optional[float] = 0.0
    rate: Optional[float] = 1.0
    status: Optional[str] = "Open"


class TransactionUpdate(BaseModel):
    entity_a: Optional[str] = None
    entity_b: Optional[str] = None
    amount_a: Optional[float] = None
    amount_b: Optional[float] = None
    currency: Optional[str] = None
    variance: Optional[float] = None
    rate: Optional[float] = None
    status: Optional[str] = None


class TransactionOut(BaseModel):
    id: int
    sub_page: str
    entity_a: str
    entity_b: str
    amount_a: float
    amount_b: float
    currency: str
    variance: float
    rate: float
    status: str

    model_config = {"from_attributes": True}


# --- Exceptions ---
class ExceptionCreate(BaseModel):
    sub_page: str
    rule_violated: str
    severity: Optional[str] = "Medium"
    status: Optional[str] = "Open"
    notes: Optional[str] = ""


class ExceptionUpdate(BaseModel):
    sub_page: Optional[str] = None
    rule_violated: Optional[str] = None
    severity: Optional[str] = None
    status: Optional[str] = None
    notes: Optional[str] = None


class ExceptionOut(BaseModel):
    id: int
    sub_page: str
    rule_violated: str
    severity: str
    status: str
    notes: str

    model_config = {"from_attributes": True}


# --- Group Structure ---
class GroupStructureCreate(BaseModel):
    parent_id: Optional[int] = None
    entity_name: str
    entity_type: str
    ownership_pct: Optional[float] = 100.0
    consolidation_method: Optional[str] = "Full"


class GroupStructureUpdate(BaseModel):
    parent_id: Optional[int] = None
    entity_name: Optional[str] = None
    entity_type: Optional[str] = None
    ownership_pct: Optional[float] = None
    consolidation_method: Optional[str] = None


class GroupStructureOut(BaseModel):
    id: int
    parent_id: Optional[int]
    entity_name: str
    entity_type: str
    ownership_pct: float
    consolidation_method: str

    model_config = {"from_attributes": True}


# --- Audit Logs ---
class AuditLogOut(BaseModel):
    id: int
    user_email: str
    action: str
    entity_type: str
    entity_id: Optional[int]
    details: str

    model_config = {"from_attributes": True}


# --- Dashboard Summary ---
class DashboardSummary(BaseModel):
    risk_index: float
    matched_balances: float
    open_differences: int
    closed_issues: int
    pending_eliminations: int
    currency_exposure: float
    nci_summary: float
    goodwill_summary: float
