"""Pydantic schemas for Treasury & Banking module.

Request schemas for mutations, response schemas with ORM serialization.
All response schemas use model_config = {"from_attributes": True}.
"""
from datetime import date, datetime
from pydantic import BaseModel


# ── Bank Account ─────────────────────────────────────────────────────

class BankAccountCreate(BaseModel):
    account_number: str
    account_name: str
    bank_name: str
    branch: str = ""
    ifsc_swift: str = ""
    account_type: str  # current/savings/loan/escrow/sweep/fd
    currency: str = "INR"
    entity_name: str = ""
    authorized_signatories_count: int = 1
    mandate_limit: float = 0
    sweep_eligible: bool = False
    is_escrow: bool = False
    permitted_use: str = ""
    status: str = "active"


class BankAccountOut(BaseModel):
    id: int
    account_number: str
    account_name: str
    bank_name: str
    branch: str
    ifsc_swift: str
    account_type: str
    currency: str
    entity_name: str
    authorized_signatories_count: int
    mandate_limit: float
    sweep_eligible: bool
    is_escrow: bool
    permitted_use: str
    status: str
    created_at: datetime
    model_config = {"from_attributes": True}


# ── Bank Statement Lines ────────────────────────────────────────────

class BankStatementLineCreate(BaseModel):
    bank_account_id: int
    statement_date: date
    value_date: date
    transaction_ref: str
    description: str = ""
    narration: str = ""
    debit: float = 0
    credit: float = 0
    balance: float = 0
    category: str = "other"


class BankStatementLineOut(BaseModel):
    id: int
    bank_account_id: int
    statement_date: date
    value_date: date
    transaction_ref: str
    description: str
    narration: str
    debit: float
    credit: float
    balance: float
    category: str
    reconciled: bool
    reconciled_date: date | None
    created_at: datetime
    model_config = {"from_attributes": True}


# ── Book Ledger ─────────────────────────────────────────────────────

class BookLedgerEntryCreate(BaseModel):
    account_number: str
    entry_date: date
    reference: str
    description: str = ""
    debit: float = 0
    credit: float = 0


class BookLedgerEntryOut(BaseModel):
    id: int
    account_number: str
    entry_date: date
    reference: str
    description: str
    debit: float
    credit: float
    reconciled: bool
    reconciled_date: date | None
    created_at: datetime
    model_config = {"from_attributes": True}


# ── Reconciliation Items (Test 1) ──────────────────────────────────

class ReconciliationItemOut(BaseModel):
    id: int
    bank_account_id: int
    bank_line_id: int | None
    book_entry_id: int | None
    amount: float
    direction: str
    outstanding_days: int
    ageing_bucket: str
    flagged: bool
    flag_reason: str
    created_at: datetime
    model_config = {"from_attributes": True}


class ReconciliationSummary(BaseModel):
    total_items: int
    total_amount: float
    bucket_0_30: dict  # {count, amount}
    bucket_31_60: dict
    bucket_61_90: dict
    bucket_90_plus: dict
    flagged_count: int
    risk_score: float


# ── Round-Tripping (Test 2) ─────────────────────────────────────────

class RoundTrippingClusterOut(BaseModel):
    id: int
    cluster_ref: str
    detected_at: datetime
    accounts_involved: str
    total_amount: float
    time_span_hours: float
    risk_rating: str
    flagged: bool
    links: list["RoundTrippingLinkOut"] = []
    model_config = {"from_attributes": True}


class RoundTrippingLinkOut(BaseModel):
    id: int
    cluster_id: int
    from_account_id: int
    to_account_id: int
    amount: float
    transfer_date: datetime
    transaction_ref: str
    narration: str
    model_config = {"from_attributes": True}


# ── Bank Charges (Test 3) ───────────────────────────────────────────

class BankChargeCreate(BaseModel):
    bank_account_id: int
    charge_date: date
    charge_type: str
    description: str = ""
    amount: float
    currency: str = "INR"


class BankChargeOut(BaseModel):
    id: int
    bank_account_id: int
    charge_date: date
    charge_type: str
    description: str
    amount: float
    currency: str
    recomputed_amount: float | None
    variance: float | None
    variance_pct: float | None
    flagged: bool
    flag_reason: str
    created_at: datetime
    model_config = {"from_attributes": True}


class SanctionLetterCreate(BaseModel):
    bank_account_id: int
    fee_type: str
    contracted_rate: float
    cap_amount: float = 0
    min_amount: float = 0
    effective_from: date
    effective_to: date | None = None
    description: str = ""


class SanctionLetterOut(BaseModel):
    id: int
    bank_account_id: int
    fee_type: str
    contracted_rate: float
    cap_amount: float
    min_amount: float
    effective_from: date
    effective_to: date | None
    description: str
    model_config = {"from_attributes": True}


# ── Idle Balance & Sweep (Test 4) ───────────────────────────────────

class SweepConfigCreate(BaseModel):
    source_account_id: int
    target_account_id: int
    threshold_amount: float
    sweep_frequency: str  # daily/weekly/monthly


class SweepConfigOut(BaseModel):
    id: int
    source_account_id: int
    target_account_id: int
    threshold_amount: float
    sweep_frequency: str
    last_sweep_date: date | None
    is_active: bool
    model_config = {"from_attributes": True}


class IdleBalanceAlertOut(BaseModel):
    id: int
    bank_account_id: int
    as_of_date: date
    balance: float
    idle_days: int
    expected_yield: float
    actual_yield: float
    yield_gap: float
    sweep_configured: bool
    sweep_due: bool
    flagged: bool
    flag_reason: str
    created_at: datetime
    model_config = {"from_attributes": True}


# ── Signatory Controls (Test 5) ────────────────────────────────────

class SignatoryCreate(BaseModel):
    bank_account_id: int
    signatory_name: str
    designation: str = ""
    mandate_type: str  # single / joint
    effective_from: date
    effective_to: date | None = None
    is_active: bool = True


class SignatoryOut(BaseModel):
    id: int
    bank_account_id: int
    signatory_name: str
    designation: str
    mandate_type: str
    effective_from: date
    effective_to: date | None
    is_active: bool
    model_config = {"from_attributes": True}


class TransactionApprovalCreate(BaseModel):
    transaction_ref: str
    bank_account_id: int
    amount: float
    approver_name: str
    initiator_name: str = ""
    approval_date: date


class TransactionApprovalOut(BaseModel):
    id: int
    transaction_ref: str
    bank_account_id: int
    amount: float
    approver_name: str
    initiator_name: str
    approval_date: date
    is_authorized: bool | None
    flag_reason: str
    created_at: datetime
    model_config = {"from_attributes": True}


# ── Cash Position (Test 6) ──────────────────────────────────────────

class CashPositionCreate(BaseModel):
    bank_account_id: int
    position_date: date
    opening_balance: float = 0
    total_receipts: float = 0
    total_payments: float = 0
    closing_balance: float = 0
    expected_closing: float | None = None


class CashPositionOut(BaseModel):
    id: int
    bank_account_id: int
    position_date: date
    opening_balance: float
    total_receipts: float
    total_payments: float
    closing_balance: float
    expected_closing: float | None
    variance: float | None
    flagged: bool
    flag_reason: str
    created_at: datetime
    model_config = {"from_attributes": True}


# ── Fixed Deposits (Test 7) ────────────────────────────────────────

class FixedDepositCreate(BaseModel):
    bank_account_id: int
    fd_number: str
    principal: float
    contracted_rate: float
    booking_date: date
    maturity_date: date
    renewal_auto: bool = True
    status: str = "active"


class FixedDepositOut(BaseModel):
    id: int
    bank_account_id: int
    fd_number: str
    principal: float
    contracted_rate: float
    booking_date: date
    maturity_date: date
    renewal_auto: bool
    status: str
    premature_closure_date: date | None
    premature_penalty: float
    actual_rate: float | None
    rate_variance: float | None
    flagged: bool
    flag_reason: str
    created_at: datetime
    model_config = {"from_attributes": True}


# ── FX Deals (Test 8) ──────────────────────────────────────────────

class FxDealCreate(BaseModel):
    deal_number: str
    bank_account_id: int
    deal_date: date
    value_date: date
    buy_currency: str
    sell_currency: str
    deal_rate: float
    deal_amount: float
    counterparty: str = ""
    authorized_by: str = ""
    market_rate_at_booking: float | None = None


class FxDealOut(BaseModel):
    id: int
    deal_number: str
    bank_account_id: int
    deal_date: date
    value_date: date
    buy_currency: str
    sell_currency: str
    deal_rate: float
    deal_amount: float
    counterparty: str
    authorized_by: str
    market_rate_at_booking: float | None
    rate_deviation_pct: float | None
    is_authorized: bool | None
    flagged: bool
    flag_reason: str
    created_at: datetime
    model_config = {"from_attributes": True}


# ── BG / LC (Test 9) ──────────────────────────────────────────────

class BankGuaranteeLCCreate(BaseModel):
    bg_lc_number: str
    bank_account_id: int
    type: str  # bg / lc
    beneficiary: str
    amount: float
    issuance_date: date
    expiry_date: date
    commission_rate: float = 0
    status: str = "active"


class BankGuaranteeLCOut(BaseModel):
    id: int
    bg_lc_number: str
    bank_account_id: int
    type: str
    beneficiary: str
    amount: float
    issuance_date: date
    expiry_date: date
    commission_rate: float
    status: str
    renewal_date: date | None
    utilization_pct: float
    flagged: bool
    flag_reason: str
    created_at: datetime
    model_config = {"from_attributes": True}


# ── Standing Instructions (Test 10) ────────────────────────────────

class StandingInstructionCreate(BaseModel):
    bank_account_id: int
    mandate_id: str
    payee_name: str
    purpose: str = ""
    max_amount: float
    frequency: str
    start_date: date
    end_date: date | None = None
    approved_by: str = ""
    is_active: bool = True


class StandingInstructionOut(BaseModel):
    id: int
    bank_account_id: int
    mandate_id: str
    payee_name: str
    purpose: str
    max_amount: float
    frequency: str
    start_date: date
    end_date: date | None
    approved_by: str
    is_active: bool
    in_vendor_master: bool | None
    flagged: bool
    flag_reason: str
    created_at: datetime
    model_config = {"from_attributes": True}


# ── Instruments / Cheques (Test 11) ────────────────────────────────

class InstrumentCreate(BaseModel):
    instrument_number: str
    type: str  # cheque / dd
    bank_account_id: int
    issue_date: date
    amount: float
    payee: str = ""
    status: str = "outstanding"
    validity_expiry: date


class InstrumentOut(BaseModel):
    id: int
    instrument_number: str
    type: str
    bank_account_id: int
    issue_date: date
    amount: float
    payee: str
    status: str
    presentation_date: date | None
    validity_expiry: date
    days_outstanding: int
    flagged: bool
    flag_reason: str
    created_at: datetime
    model_config = {"from_attributes": True}


# ── Inter-Bank Transfers (Test 12) ────────────────────────────────

class InterBankTransferCreate(BaseModel):
    from_account_id: int
    to_account_id: int
    amount: float
    transfer_date: date
    purpose: str = ""
    approved_by: str = ""
    rationale: str = ""


class InterBankTransferOut(BaseModel):
    id: int
    from_account_id: int
    to_account_id: int
    amount: float
    transfer_date: date
    purpose: str
    approved_by: str
    rationale: str
    has_approval: bool | None
    flagged: bool
    flag_reason: str
    created_at: datetime
    model_config = {"from_attributes": True}


# ── Fee Benchmarking (Test 13) ────────────────────────────────────

class BenchmarkRateCreate(BaseModel):
    fee_type: str
    benchmark_rate: float
    source: str = ""
    currency: str = "INR"
    effective_date: date


class BenchmarkRateOut(BaseModel):
    id: int
    fee_type: str
    benchmark_rate: float
    source: str
    currency: str
    effective_date: date
    model_config = {"from_attributes": True}


class BankFeeComparisonOut(BaseModel):
    id: int
    bank_account_id: int
    fee_type: str
    charged_rate: float
    benchmark_rate: float
    variance_pct: float
    annual_impact: float
    flagged: bool
    flag_reason: str
    model_config = {"from_attributes": True}


# ── Positive Pay (Test 14) ────────────────────────────────────────

class PositivePayInstructionCreate(BaseModel):
    instrument_number: str
    bank_account_id: int
    payee: str = ""
    amount: float
    registered_date: date


class PositivePayInstructionOut(BaseModel):
    id: int
    instrument_number: str
    bank_account_id: int
    payee: str
    amount: float
    registered_date: date
    match_status: str
    presented_amount: float | None
    presented_payee: str
    flagged: bool
    flag_reason: str
    created_at: datetime
    model_config = {"from_attributes": True}


# ── Escrow Movements (Test 15) ────────────────────────────────────

class EscrowMovementCreate(BaseModel):
    bank_account_id: int
    movement_date: date
    transaction_ref: str
    description: str = ""
    debit: float = 0
    credit: float = 0
    running_balance: float = 0
    permitted_use: str = ""


class EscrowMovementOut(BaseModel):
    id: int
    bank_account_id: int
    movement_date: date
    transaction_ref: str
    description: str
    debit: float
    credit: float
    running_balance: float
    permitted_use: str
    compliance_status: str
    flagged: bool
    flag_reason: str
    created_at: datetime
    model_config = {"from_attributes": True}


# ── Shared Exception & Test Result ──────────────────────────────────

class ExceptionOut(BaseModel):
    id: int
    test_id: str
    test_name: str
    entity: str
    account_number: str
    transaction_ref: str
    amount: float
    exception_reason: str
    risk_rating: str
    date_flagged: date
    status: str
    assigned_to: str
    resolution_notes: str
    created_at: datetime
    model_config = {"from_attributes": True}


class ExceptionUpdate(BaseModel):
    status: str | None = None
    assigned_to: str | None = None
    resolution_notes: str | None = None


class TestResultOut(BaseModel):
    id: int
    test_id: str
    test_name: str
    execution_date: date
    total_items_reviewed: int
    exceptions_count: int
    risk_score: float
    status: str
    notes: str
    created_at: datetime
    model_config = {"from_attributes": True}


# ── Test Rule Config ────────────────────────────────────────────────

class TestRuleConfigCreate(BaseModel):
    test_id: str
    parameter_name: str
    parameter_value: str
    data_type: str = "number"
    description: str = ""


class TestRuleConfigOut(BaseModel):
    id: int
    test_id: str
    parameter_name: str
    parameter_value: str
    data_type: str
    description: str
    last_modified: datetime
    model_config = {"from_attributes": True}


class TestRuleConfigUpdate(BaseModel):
    parameter_value: str
    description: str | None = None


# ── Dashboard / Aggregation ─────────────────────────────────────────

class ModuleDashboard(BaseModel):
    total_bank_accounts: int
    total_exceptions_open: int
    total_exceptions_resolved: int
    test_coverage_pct: float
    overall_risk_score: float
    risk_by_test: list[dict]  # [{test_id, test_name, risk_score, exceptions}]
    ageing_bucket_summary: dict
    top_exceptions: list[ExceptionOut]


class RunTestRequest(BaseModel):
    test_id: str  # e.g. "TB-001" through "TB-015"
    bank_account_id: int | None = None  # optional: scope to single account
    as_of_date: date | None = None
