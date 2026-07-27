from datetime import date

from pydantic import BaseModel, Field

# All data in this module is now generated automatically from an uploaded
# payroll register CSV — there are no more manual "add a row" forms. The
# schemas below are trimmed to that model: *Out schemas for reading
# auto-generated records, and small *Update schemas only where a follow-up
# workflow action (closing an exception, reassigning an action, etc.)
# still makes sense.


# ── Scope & Audit Universe (auto-derived from the CSV's department column)
class ScopeUnitOut(BaseModel):
    id: int
    name: str
    unit_type: str
    headcount: int
    risk_rating: str
    in_scope: bool
    notes: str
    model_config = {"from_attributes": True}


# ── Employee roster (from the last upload — powers owner pickers) ──────
class EmployeeOut(BaseModel):
    id: int
    employee_id: str
    name: str
    department: str
    model_config = {"from_attributes": True}


# ── Signature Test Library (fixed catalogue; enable/disable only) ──────
class RuleUpdate(BaseModel):
    enabled: bool | None = None


class RuleOut(BaseModel):
    id: int
    code: str
    name: str
    category: str
    description: str
    threshold: str
    enabled: bool
    model_config = {"from_attributes": True}


# ── Data Source log (one row auto-logged per CSV upload) ───────────────
class DataSourceOut(BaseModel):
    id: int
    name: str
    source_type: str
    status: str
    notes: str
    model_config = {"from_attributes": True}


# ── Exception / Red-Flag Queue (auto-raised by the CSV analysis) ───────
class ExceptionUpdate(BaseModel):
    status: str | None = None
    disposition: str | None = None


class ExceptionOut(BaseModel):
    id: int
    rule_id: int | None
    rule_name: str
    reference: str
    detail: str
    severity: str
    status: str
    disposition: str
    model_config = {"from_attributes": True}


# ── Finding Log (auto-promoted from High/Critical exceptions) ──────────
class FindingUpdate(BaseModel):
    status: str | None = None
    owner: str | None = None


class FindingOut(BaseModel):
    id: int
    title: str
    rule_id: int | None
    severity: str
    status: str
    owner: str
    description: str
    model_config = {"from_attributes": True}


# ── Remediation / Action Tracker (auto-created one per new finding) ────
class ActionUpdate(BaseModel):
    owner: str | None = None
    due_date: date | None = None
    status: str | None = None
    notes: str | None = None


class ActionOut(BaseModel):
    id: int
    finding_id: int | None
    finding_title: str
    owner: str
    due_date: date | None
    status: str
    notes: str
    model_config = {"from_attributes": True}


# ── Payroll Register CSV Upload & Analysis ──────────────────────────────
class UploadResultOut(BaseModel):
    filename: str
    rows_processed: int
    rows_skipped: int
    exceptions_raised: int
    findings_raised: int
    actions_created: int
    by_rule: dict[str, int] = Field(description="Exceptions raised per rule code, e.g. {'PHR-01': 3}")
    warnings: list[str] = Field(default_factory=list, description="Non-fatal issues, e.g. missing optional columns")


class DashboardOut(BaseModel):
    scope_units: int
    scope_in_scope: int
    coverage_pct: float
    rules_enabled: int
    rules_total: int
    open_exceptions: int
    exceptions_by_severity: dict[str, int]
    open_findings: int
    findings_by_status: dict[str, int]
    actions_open: int
    actions_overdue: int
    risk_score: int = Field(description="0-100 composite risk score for this module")
