"""Payroll & HR Audit module.

Mounted at /api/modules/payroll_hr. Everything in this module is generated
from one action: uploading a payroll register CSV (`POST /upload`). That
single call:

  1. derives Scope & Audit Universe from the file's `department` column,
  2. runs the 5 signature tests that can be computed from register data
     and raises real Exceptions referencing the actual employee IDs found,
  3. promotes any High/Critical exception to a Finding,
  4. opens a remediation Action for each new Finding,
  5. logs the upload itself as a Data Source row.

There are no manual "add a row" forms left — Scope, Exceptions, Findings,
and Actions are all read + status-update only. Screens that had no
CSV-derivable equivalent (Risk & Control Matrix, Sampling & Population,
Working Papers & Evidence) have been removed rather than left as empty
manual-entry shells.
"""
import csv
import io
import statistics
from datetime import date, datetime

from fastapi import APIRouter, File, HTTPException, UploadFile

from app.api.deps import CurrentUser, DbSession
from app.core.tenancy import tenant_scoped

from . import models as m
from . import schemas as s

MANIFEST = {
    "name": "payroll_hr",
    "title": "Payroll & HR Audit",
    "description": "Upload a payroll register CSV and get ghost-employee, overtime, duplicate-bank-account, "
    "outlier, and new-joiner/exit red-flag testing — with scope, exceptions, findings and actions "
    "generated automatically from the data.",
    "icon": "wallet",
    "group": "Finance & Close",
    "industry": "",
    "version": "1.0.0",
    "owner": "unassigned",
}

router = APIRouter()

# ── Signature test catalogue (seeded once per tenant) ──────────────────
# Only the tests marked COMPUTED can actually be evaluated from a payroll
# register CSV — the rest need source systems (leave management, exit
# settlement records, etc.) this module doesn't ingest, so they're kept in
# the catalogue for reference but never fire.
SIGNATURE_RULES: list[dict] = [
    {"code": "PHR-01", "name": "Ghost-Employee Detection",
     "description": "Flags employees with no attendance and no PAN on file.",
     "threshold": "No attendance in period AND missing PAN", "computed": True},
    {"code": "PHR-03", "name": "Overtime Abnormality",
     "description": "Flags excess overtime against policy norms.",
     "threshold": "OT hours > 25% of regular hours", "computed": True},
    {"code": "PHR-05", "name": "Reimbursement vs Entitlement",
     "description": "Validates expense/claim amounts against each employee's policy entitlement limit.",
     "threshold": "Claim amount > claim limit", "computed": True},
    {"code": "PHR-06", "name": "Duplicate Bank Accounts",
     "description": "Detects the same bank account used across multiple employee records.",
     "threshold": "Account number shared by 2+ employee IDs", "computed": True},
    {"code": "PHR-08", "name": "Statutory Deduction Accuracy",
     "description": "Recomputes PF (12% of basic) and ESI (0.75% of gross, if gross ≤ ₹21,000) from the salary slip and compares to amounts actually deducted.",
     "threshold": "Computed vs deducted variance > 1%", "computed": True},
    {"code": "PHR-10", "name": "Payroll Register Analytics",
     "description": "Statistical outlier detection on gross pay across the register.",
     "threshold": "Pay > mean + 3 std. dev.", "computed": True},
    {"code": "PHR-11", "name": "New-Joiner / Exit Controls",
     "description": "Checks timely addition of employees to payroll after joining.",
     "threshold": "Payroll entry >7 days after joining date", "computed": True},
    {"code": "PHR-02", "name": "Attendance-to-Pay Reconciliation",
     "description": "Compares paid days against biometric/attendance logs. Needs a biometric system feed this module doesn't ingest.",
     "threshold": "Paid days > logged days", "computed": False},
    {"code": "PHR-04", "name": "Full-and-Final Settlement",
     "description": "Checks dues recovery and correctness on employee exit. Needs exit-settlement records this module doesn't ingest.",
     "threshold": "F&F not settled within 45 days of exit", "computed": False},
]


def _seed_rules_if_empty(db, current_user):
    exists = tenant_scoped(db.query(m.Rule), current_user).first()
    if exists:
        return
    for r in SIGNATURE_RULES:
        db.add(m.Rule(
            code=r["code"], name=r["name"], category="Signature",
            description=r["description"], threshold=r["threshold"],
            enabled=r["computed"], tenant_id=current_user.tenant_id,
        ))
    db.commit()


# ── Scope & Audit Universe (read-only — derived from uploaded data) ────
@router.get("/scope", response_model=list[s.ScopeUnitOut])
def list_scope(current_user: CurrentUser, db: DbSession):
    q = tenant_scoped(db.query(m.ScopeUnit), current_user).order_by(m.ScopeUnit.name)
    return [s.ScopeUnitOut.model_validate(x) for x in q.all()]


# ── Employee roster (read-only — powers owner pickers elsewhere) ───────
@router.get("/employees", response_model=list[s.EmployeeOut])
def list_employees(current_user: CurrentUser, db: DbSession):
    q = tenant_scoped(db.query(m.EmployeeRecord), current_user).order_by(m.EmployeeRecord.name)
    return [s.EmployeeOut.model_validate(x) for x in q.all()]


# ── Signature Test Library (fixed catalogue — enable/disable only) ─────
@router.get("/rules", response_model=list[s.RuleOut])
def list_rules(current_user: CurrentUser, db: DbSession):
    _seed_rules_if_empty(db, current_user)
    q = tenant_scoped(db.query(m.Rule), current_user).order_by(m.Rule.code, m.Rule.id)
    return [s.RuleOut.model_validate(x) for x in q.all()]


@router.patch("/rules/{rule_id}", response_model=s.RuleOut)
def update_rule(rule_id: int, body: s.RuleUpdate, current_user: CurrentUser, db: DbSession):
    row = tenant_scoped(db.query(m.Rule).filter(m.Rule.id == rule_id), current_user).first()
    if not row:
        raise HTTPException(404, "Rule not found")
    for k, v in body.model_dump(exclude_unset=True).items():
        setattr(row, k, v)
    db.commit()
    db.refresh(row)
    return s.RuleOut.model_validate(row)


# ── Data Source log (read-only — one row auto-logged per upload) ───────
@router.get("/sources", response_model=list[s.DataSourceOut])
def list_sources(current_user: CurrentUser, db: DbSession):
    q = tenant_scoped(db.query(m.DataSource), current_user).order_by(m.DataSource.id.desc())
    return [s.DataSourceOut.model_validate(x) for x in q.all()]


@router.delete("/sources/{row_id}", status_code=204)
def delete_source(row_id: int, current_user: CurrentUser, db: DbSession):
    row = tenant_scoped(db.query(m.DataSource).filter(m.DataSource.id == row_id), current_user).first()
    if not row:
        raise HTTPException(404, "Data source not found")
    db.delete(row)
    db.commit()


# ── Exception / Red-Flag Queue (auto-raised — status/disposition only) ─
@router.get("/exceptions", response_model=list[s.ExceptionOut])
def list_exceptions(current_user: CurrentUser, db: DbSession):
    q = tenant_scoped(db.query(m.Exception_), current_user).order_by(m.Exception_.id.desc())
    return [s.ExceptionOut.model_validate(x) for x in q.all()]


@router.patch("/exceptions/{row_id}", response_model=s.ExceptionOut)
def update_exception(row_id: int, body: s.ExceptionUpdate, current_user: CurrentUser, db: DbSession):
    row = tenant_scoped(db.query(m.Exception_).filter(m.Exception_.id == row_id), current_user).first()
    if not row:
        raise HTTPException(404, "Exception not found")
    for k, v in body.model_dump(exclude_unset=True).items():
        setattr(row, k, v)
    db.commit()
    db.refresh(row)
    return s.ExceptionOut.model_validate(row)


# ── Finding Log (auto-promoted — status/owner only) ────────────────────
@router.get("/findings", response_model=list[s.FindingOut])
def list_findings(current_user: CurrentUser, db: DbSession):
    q = tenant_scoped(db.query(m.Finding), current_user).order_by(m.Finding.id.desc())
    return [s.FindingOut.model_validate(x) for x in q.all()]


@router.patch("/findings/{row_id}", response_model=s.FindingOut)
def update_finding(row_id: int, body: s.FindingUpdate, current_user: CurrentUser, db: DbSession):
    row = tenant_scoped(db.query(m.Finding).filter(m.Finding.id == row_id), current_user).first()
    if not row:
        raise HTTPException(404, "Finding not found")
    for k, v in body.model_dump(exclude_unset=True).items():
        setattr(row, k, v)
    db.commit()
    db.refresh(row)
    return s.FindingOut.model_validate(row)


# ── Remediation / Action Tracker (auto-created — owner/due/status only) ─
@router.get("/actions", response_model=list[s.ActionOut])
def list_actions(current_user: CurrentUser, db: DbSession):
    q = tenant_scoped(db.query(m.ActionItem), current_user).order_by(m.ActionItem.id.desc())
    return [s.ActionOut.model_validate(x) for x in q.all()]


@router.patch("/actions/{row_id}", response_model=s.ActionOut)
def update_action(row_id: int, body: s.ActionUpdate, current_user: CurrentUser, db: DbSession):
    row = tenant_scoped(db.query(m.ActionItem).filter(m.ActionItem.id == row_id), current_user).first()
    if not row:
        raise HTTPException(404, "Action not found")
    for k, v in body.model_dump(exclude_unset=True).items():
        setattr(row, k, v)
    db.commit()
    db.refresh(row)
    return s.ActionOut.model_validate(row)


# ── Payroll Register CSV Upload & Analysis ─────────────────────────────
# Recognised columns (all optional except employee_id — a check is simply
# skipped if the columns it needs aren't present in the uploaded file):
#   employee_id, name, department, pan, bank_account,
#   attendance_days, paid_days, regular_hours, ot_hours,
#   basic_pay, hra, gross_pay, pf_deducted, esi_deducted, net_pay,
#   claim_amount, claim_limit,
#   joining_date, exit_date, payroll_entry_date
UPLOAD_DATE_FORMATS = ["%Y-%m-%d", "%d-%m-%Y", "%d/%m/%Y", "%m/%d/%Y"]


def _parse_upload_date(raw: str) -> date | None:
    raw = (raw or "").strip()
    if not raw:
        return None
    for fmt in UPLOAD_DATE_FORMATS:
        try:
            return datetime.strptime(raw, fmt).date()
        except ValueError:
            continue
    return None


def _parse_upload_number(raw: str) -> float | None:
    raw = (raw or "").strip().replace(",", "")
    if not raw:
        return None
    try:
        return float(raw)
    except ValueError:
        return None


@router.post("/upload", response_model=s.UploadResultOut, status_code=201)
async def upload_payroll_csv(
    current_user: CurrentUser,
    db: DbSession,
    file: UploadFile = File(...),
):
    """Upload a payroll register CSV. This is the only way data enters the
    module — it derives Scope, runs the 5 computable signature tests,
    raises real Exceptions against the employee IDs found, promotes
    High/Critical exceptions to Findings, opens an Action per new Finding,
    and logs the upload as a Data Source.
    """
    if not file.filename or not file.filename.lower().endswith(".csv"):
        raise HTTPException(400, "Please upload a .csv file.")

    raw = await file.read()
    try:
        text = raw.decode("utf-8-sig")
    except UnicodeDecodeError:
        raise HTTPException(400, "Could not read file — please export as UTF-8 CSV.")

    reader = csv.DictReader(io.StringIO(text))
    if not reader.fieldnames:
        raise HTTPException(400, "The CSV has no header row.")
    columns = {c.strip().lower() for c in reader.fieldnames}
    if "employee_id" not in columns:
        raise HTTPException(400, "The CSV must include an 'employee_id' column.")

    _seed_rules_if_empty(db, current_user)
    rules_by_code = {r.code: r for r in tenant_scoped(db.query(m.Rule), current_user).all()}

    rows_processed = 0
    rows_skipped = 0
    warnings: list[str] = []
    exceptions_to_add: list[m.Exception_] = []
    by_rule: dict[str, int] = {}
    bank_accounts: dict[str, list[str]] = {}
    gross_pays: list[tuple[str, float]] = []
    parsed_rows: list[dict] = []
    dept_counts: dict[str, int] = {}

    for raw_row in reader:
        row = {(k or "").strip().lower(): (v or "").strip() for k, v in raw_row.items()}
        emp_id = row.get("employee_id", "")
        if not emp_id:
            rows_skipped += 1
            continue
        rows_processed += 1
        parsed_rows.append(row)

        dept = row.get("department") or "Unassigned"
        dept_counts[dept] = dept_counts.get(dept, 0) + 1

        if row.get("bank_account"):
            bank_accounts.setdefault(row["bank_account"], []).append(emp_id)

        gross_pay = _parse_upload_number(row.get("gross_pay", ""))
        if gross_pay is not None:
            gross_pays.append((emp_id, gross_pay))

    def raise_exception(code: str, reference: str, detail: str, severity: str):
        rule = rules_by_code.get(code)
        exceptions_to_add.append(m.Exception_(
            rule_id=rule.id if rule else None,
            rule_name=rule.name if rule else code,
            reference=reference, detail=detail, severity=severity,
            status="Open", disposition="",
            tenant_id=current_user.tenant_id,
        ))
        by_rule[code] = by_rule.get(code, 0) + 1

    # PHR-01 — Ghost-Employee Detection: no attendance AND missing PAN.
    if {"attendance_days", "pan"} <= columns:
        for row in parsed_rows:
            attendance = _parse_upload_number(row.get("attendance_days", ""))
            if (attendance is None or attendance == 0) and not row.get("pan"):
                raise_exception(
                    "PHR-01", row["employee_id"],
                    f"Employee {row['employee_id']} has no attendance on file and no PAN recorded — possible ghost employee.",
                    "High",
                )
    else:
        warnings.append("Skipped PHR-01 (Ghost-Employee Detection) — needs 'attendance_days' and 'pan' columns.")

    # PHR-03 — Overtime Abnormality: OT hours > 25% of regular hours.
    if {"regular_hours", "ot_hours"} <= columns:
        for row in parsed_rows:
            regular = _parse_upload_number(row.get("regular_hours", ""))
            ot = _parse_upload_number(row.get("ot_hours", ""))
            if regular and ot and ot > 0.25 * regular:
                pct = round((ot / regular) * 100, 1)
                raise_exception(
                    "PHR-03", row["employee_id"],
                    f"Employee {row['employee_id']} logged {ot:g} OT hours against {regular:g} regular hours ({pct}%), exceeding the 25% policy threshold.",
                    "Medium",
                )
    else:
        warnings.append("Skipped PHR-03 (Overtime Abnormality) — needs 'regular_hours' and 'ot_hours' columns.")

    # PHR-06 — Duplicate Bank Accounts: same account used by 2+ employees.
    if "bank_account" in columns:
        for account, emp_ids in bank_accounts.items():
            unique_ids = sorted(set(emp_ids))
            if len(unique_ids) > 1:
                raise_exception(
                    "PHR-06", ", ".join(unique_ids),
                    f"Bank account {account} is shared across employee IDs {', '.join(unique_ids)}.",
                    "High",
                )
    else:
        warnings.append("Skipped PHR-06 (Duplicate Bank Accounts) — needs a 'bank_account' column.")

    # PHR-05 — Reimbursement vs Entitlement: claim amount exceeds policy limit.
    if {"claim_amount", "claim_limit"} <= columns:
        for row in parsed_rows:
            claim = _parse_upload_number(row.get("claim_amount", ""))
            limit = _parse_upload_number(row.get("claim_limit", ""))
            if claim is not None and limit is not None and claim > limit:
                over_by = claim - limit
                raise_exception(
                    "PHR-05", row["employee_id"],
                    f"Employee {row['employee_id']} claimed {claim:,.2f} against a policy limit of {limit:,.2f} (over by {over_by:,.2f}).",
                    "Medium",
                )
    else:
        warnings.append("Skipped PHR-05 (Reimbursement vs Entitlement) — needs 'claim_amount' and 'claim_limit' columns.")

    # PHR-08 — Statutory Deduction Accuracy: recompute PF (12% of basic) and
    # ESI (0.75% of gross, only when gross <= 21,000) from the salary slip
    # and compare to what was actually deducted.
    if "basic_pay" in columns and "pf_deducted" in columns:
        for row in parsed_rows:
            basic = _parse_upload_number(row.get("basic_pay", ""))
            pf_deducted = _parse_upload_number(row.get("pf_deducted", ""))
            if basic is not None and pf_deducted is not None and basic > 0:
                expected_pf = round(basic * 0.12, 2)
                variance_pct = abs(pf_deducted - expected_pf) / expected_pf * 100 if expected_pf else 0
                if variance_pct > 1:
                    raise_exception(
                        "PHR-08", row["employee_id"],
                        f"Employee {row['employee_id']}: PF deducted was {pf_deducted:,.2f} but 12% of basic pay ({basic:,.2f}) computes to {expected_pf:,.2f} — a {variance_pct:.1f}% variance.",
                        "Medium",
                    )
    else:
        warnings.append("Skipped PHR-08 (Statutory Deduction Accuracy) — needs 'basic_pay' and 'pf_deducted' columns.")
    if "gross_pay" in columns and "esi_deducted" in columns:
        for row in parsed_rows:
            gross = _parse_upload_number(row.get("gross_pay", ""))
            esi_deducted = _parse_upload_number(row.get("esi_deducted", ""))
            if gross is not None and esi_deducted is not None and 0 < gross <= 21000:
                expected_esi = round(gross * 0.0075, 2)
                variance_pct = abs(esi_deducted - expected_esi) / expected_esi * 100 if expected_esi else 0
                if variance_pct > 1:
                    raise_exception(
                        "PHR-08", row["employee_id"],
                        f"Employee {row['employee_id']}: ESI deducted was {esi_deducted:,.2f} but 0.75% of gross pay ({gross:,.2f}) computes to {expected_esi:,.2f} — a {variance_pct:.1f}% variance.",
                        "Medium",
                    )

    # PHR-10 — Payroll Register Analytics: statistical outliers on gross pay.
    if "gross_pay" in columns:
        if len(gross_pays) >= 3:
            values = [v for _, v in gross_pays]
            mean = statistics.mean(values)
            stdev = statistics.pstdev(values)
            if stdev > 0:
                for emp_id, pay in gross_pays:
                    if pay > mean + 3 * stdev:
                        raise_exception(
                            "PHR-10", emp_id,
                            f"Employee {emp_id}'s gross pay of {pay:,.2f} is more than 3 standard deviations above the register mean ({mean:,.2f}).",
                            "Medium",
                        )
        else:
            warnings.append("Skipped PHR-10 (Payroll Register Analytics) — needs at least 3 rows with 'gross_pay' to compute outliers.")
    else:
        warnings.append("Skipped PHR-10 (Payroll Register Analytics) — needs a 'gross_pay' column.")

    # PHR-11 — New-Joiner / Exit Controls: payroll entry >7 days after joining.
    if {"joining_date", "payroll_entry_date"} <= columns:
        for row in parsed_rows:
            joined = _parse_upload_date(row.get("joining_date", ""))
            entered = _parse_upload_date(row.get("payroll_entry_date", ""))
            if joined and entered and (entered - joined).days > 7:
                raise_exception(
                    "PHR-11", row["employee_id"],
                    f"Employee {row['employee_id']} joined on {joined.isoformat()} but was only added to payroll on {entered.isoformat()} ({(entered - joined).days} days later).",
                    "Medium",
                )
    else:
        warnings.append("Skipped PHR-11 (New-Joiner / Exit Controls) — needs 'joining_date' and 'payroll_entry_date' columns.")

    for row in exceptions_to_add:
        db.add(row)

    # ── Derive Scope from the department breakdown ──────────────────────
    # Replace the prior scope snapshot with one reflecting this upload, so
    # Scope always mirrors the most recently uploaded register.
    for old in tenant_scoped(db.query(m.ScopeUnit), current_user).all():
        db.delete(old)
    dept_exception_counts: dict[str, int] = {}
    dept_by_emp = {row["employee_id"]: (row.get("department") or "Unassigned") for row in parsed_rows}
    for exc in exceptions_to_add:
        for emp_id in exc.reference.split(", "):
            dept = dept_by_emp.get(emp_id)
            if dept:
                dept_exception_counts[dept] = dept_exception_counts.get(dept, 0) + 1
    for dept, headcount in dept_counts.items():
        flags = dept_exception_counts.get(dept, 0)
        risk_rating = "High" if flags >= 3 else "Medium" if flags >= 1 else "Low"
        db.add(m.ScopeUnit(
            name=dept, unit_type="Department", headcount=headcount,
            risk_rating=risk_rating, in_scope=True,
            notes=f"{flags} exception(s) raised in this upload." if flags else "No exceptions raised.",
            tenant_id=current_user.tenant_id,
        ))

    # ── Replace the employee roster with this upload's rows ─────────────
    # Powers the owner/assignee dropdowns on Findings and Actions — so
    # "who owns this" is picked from real people in the file, not typed in.
    for old in tenant_scoped(db.query(m.EmployeeRecord), current_user).all():
        db.delete(old)
    seen_emp_ids: set[str] = set()
    for row in parsed_rows:
        emp_id = row["employee_id"]
        if emp_id in seen_emp_ids:
            continue
        seen_emp_ids.add(emp_id)
        db.add(m.EmployeeRecord(
            employee_id=emp_id, name=row.get("name") or emp_id,
            department=row.get("department") or "Unassigned",
            tenant_id=current_user.tenant_id,
        ))

    # ── Promote High/Critical exceptions to Findings + open an Action ──
    findings_raised = 0
    actions_created = 0
    for exc in exceptions_to_add:
        if exc.severity not in ("High", "Critical"):
            continue
        finding_title = f"{exc.rule_name}: {exc.detail[:120]}"
        finding = m.Finding(
            title=finding_title, rule_id=exc.rule_id, severity=exc.severity,
            status="Open", owner="Unassigned", description=exc.detail,
            tenant_id=current_user.tenant_id,
        )
        db.add(finding)
        db.flush()  # get finding.id before creating the linked action
        findings_raised += 1
        db.add(m.ActionItem(
            finding_id=finding.id, finding_title=finding.title,
            owner="Unassigned", due_date=None, status="Pending",
            notes="Auto-opened from an audit finding raised by this upload.",
            tenant_id=current_user.tenant_id,
        ))
        actions_created += 1

    # ── Log the upload itself as a Data Source ──────────────────────────
    db.add(m.DataSource(
        name=file.filename, source_type="File upload", status="Connected",
        notes=f"{rows_processed} rows processed, {len(exceptions_to_add)} exceptions raised.",
        tenant_id=current_user.tenant_id,
    ))

    db.commit()

    return s.UploadResultOut(
        filename=file.filename,
        rows_processed=rows_processed,
        rows_skipped=rows_skipped,
        exceptions_raised=len(exceptions_to_add),
        findings_raised=findings_raised,
        actions_created=actions_created,
        by_rule=by_rule,
        warnings=warnings,
    )


# ── Module Dashboard & KPIs ─────────────────────────────────────────────
@router.post("/reset", status_code=204)
def reset_module_data(current_user: CurrentUser, db: DbSession):
    """Wipe every row generated from uploads — Scope, employee roster,
    Exceptions, Findings, Actions, and the Data Source upload log — so the
    module is back to its empty state. The signature test catalogue itself
    (Rule Library) is left alone since it's reference configuration, not
    upload-derived data.
    """
    for model in (m.Exception_, m.Finding, m.ActionItem, m.ScopeUnit, m.EmployeeRecord, m.DataSource):
        for row in tenant_scoped(db.query(model), current_user).all():
            db.delete(row)
    db.commit()


@router.get("/dashboard", response_model=s.DashboardOut)
def dashboard(current_user: CurrentUser, db: DbSession):
    _seed_rules_if_empty(db, current_user)

    scope = tenant_scoped(db.query(m.ScopeUnit), current_user).all()
    rules = tenant_scoped(db.query(m.Rule), current_user).all()
    exceptions = tenant_scoped(db.query(m.Exception_), current_user).all()
    findings = tenant_scoped(db.query(m.Finding), current_user).all()
    actions = tenant_scoped(db.query(m.ActionItem), current_user).all()

    in_scope = [u for u in scope if u.in_scope]
    open_exc = [e for e in exceptions if e.status == "Open"]
    sev_counts = {"Low": 0, "Medium": 0, "High": 0, "Critical": 0}
    for e in open_exc:
        sev_counts[e.severity] = sev_counts.get(e.severity, 0) + 1

    open_findings = [f for f in findings if f.status != "Closed"]
    status_counts: dict[str, int] = {}
    for f in findings:
        status_counts[f.status] = status_counts.get(f.status, 0) + 1

    open_actions = [a for a in actions if a.status != "Completed"]
    overdue = 0
    today = date.today()
    for a in open_actions:
        if a.due_date and a.due_date < today:
            overdue += 1

    coverage_pct = round((len(in_scope) / len(scope) * 100), 1) if scope else 0.0
    rules_enabled = len([r for r in rules if r.enabled])

    # Simple composite risk score: weighted open high/critical exceptions +
    # open findings + overdue actions, capped at 100.
    risk_score = min(
        100,
        sev_counts.get("Critical", 0) * 15
        + sev_counts.get("High", 0) * 8
        + len(open_findings) * 5
        + overdue * 6,
    )

    return s.DashboardOut(
        scope_units=len(scope),
        scope_in_scope=len(in_scope),
        coverage_pct=coverage_pct,
        rules_enabled=rules_enabled,
        rules_total=len(rules),
        open_exceptions=len(open_exc),
        exceptions_by_severity=sev_counts,
        open_findings=len(open_findings),
        findings_by_status=status_counts,
        actions_open=len(open_actions),
        actions_overdue=overdue,
        risk_score=risk_score,
    )
