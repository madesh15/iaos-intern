"""Treasury & Banking data models.

All tables prefixed mod_tb_ to avoid collisions in the shared database.
Every tenant-scoped model inherits TenantMixin for row-level isolation.
"""
from datetime import date, datetime
from enum import Enum as PyEnum

from sqlalchemy import (
    Boolean,
    Date,
    DateTime,
    Enum,
    Float,
    ForeignKey,
    Index,
    Integer,
    Numeric,
    String,
    Text,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base
from app.core.tenancy import TenantMixin


# ── Enums ────────────────────────────────────────────────────────────

class AccountType(str, PyEnum):
    CURRENT = "current"
    SAVINGS = "savings"
    LOAN = "loan"
    ESCROW = "escrow"
    SWEEP = "sweep"
    FD = "fd"


class AccountStatus(str, PyEnum):
    ACTIVE = "active"
    DORMANT = "dormant"
    CLOSED = "closed"


class AgeingBucket(str, PyEnum):
    BUCKET_0_30 = "0-30"
    BUCKET_31_60 = "31-60"
    BUCKET_61_90 = "61-90"
    BUCKET_90_PLUS = "90+"


class RiskRating(str, PyEnum):
    LOW = "low"
    MEDIUM = "medium"
    HIGH = "high"
    CRITICAL = "critical"


class ExceptionStatus(str, PyEnum):
    OPEN = "open"
    ACKNOWLEDGED = "acknowledged"
    IN_PROGRESS = "in_progress"
    RESOLVED = "resolved"
    DISMISSED = "dismissed"


class TestRunStatus(str, PyEnum):
    PASS = "pass"
    WARNING = "warning"
    FAIL = "fail"


class InstrumentType(str, PyEnum):
    CHEQUE = "cheque"
    DD = "dd"


class InstrumentStatus(str, PyEnum):
    OUTSTANDING = "outstanding"
    PRESENTED = "presented"
    CLEARED = "cleared"
    STALE = "stale"
    CANCELLED = "cancelled"


class BgLcType(str, PyEnum):
    BG = "bg"
    LC = "lc"


class BgLcStatus(str, PyEnum):
    ACTIVE = "active"
    EXPIRED = "expired"
    CALLED = "called"
    CANCELLED = "cancelled"
    RENEWED = "renewed"


class FdStatus(str, PyEnum):
    ACTIVE = "active"
    MATURED = "matured"
    RENEWED = "renewed"
    PREMATURE_CLOSURE = "premature_closure"


class SweepFrequency(str, PyEnum):
    DAILY = "daily"
    WEEKLY = "weekly"
    MONTHLY = "monthly"


class MatchStatus(str, PyEnum):
    MATCHED = "matched"
    MISMATCHED = "mismatched"
    PENDING = "pending"


class EscrowCompliance(str, PyEnum):
    COMPLIANT = "compliant"
    NON_COMPLIANT = "non_compliant"
    UNDER_REVIEW = "under_review"


class TxCategory(str, PyEnum):
    TRANSFER = "transfer"
    PAYMENT = "payment"
    RECEIPT = "receipt"
    CHARGE = "charge"
    INTEREST = "interest"
    OTHER = "other"


# ── Core Master Tables ───────────────────────────────────────────────

class BankAccount(Base, TenantMixin):
    """Bank account master — shared across multiple signature tests."""
    __tablename__ = "mod_tb_bank_accounts"

    id: Mapped[int] = mapped_column(primary_key=True)
    account_number: Mapped[str] = mapped_column(String(50))
    account_name: Mapped[str] = mapped_column(String(255))
    bank_name: Mapped[str] = mapped_column(String(255))
    branch: Mapped[str] = mapped_column(String(255), default="")
    ifsc_swift: Mapped[str] = mapped_column(String(20), default="")
    account_type: Mapped[AccountType] = mapped_column(Enum(AccountType))
    currency: Mapped[str] = mapped_column(String(10), default="INR")
    entity_name: Mapped[str] = mapped_column(String(255), default="")
    authorized_signatories_count: Mapped[int] = mapped_column(Integer, default=1)
    mandate_limit: Mapped[float] = mapped_column(Float, default=0)
    sweep_eligible: Mapped[bool] = mapped_column(Boolean, default=False)
    is_escrow: Mapped[bool] = mapped_column(Boolean, default=False)
    permitted_use: Mapped[str] = mapped_column(Text, default="")
    status: Mapped[AccountStatus] = mapped_column(
        Enum(AccountStatus), default=AccountStatus.ACTIVE
    )

    __table_args__ = (
        Index("ix_mod_tb_bank_acct_tenant", "tenant_id"),
    )


class BankStatementLine(Base, TenantMixin):
    """Individual bank statement transaction lines."""
    __tablename__ = "mod_tb_bank_statement_lines"

    id: Mapped[int] = mapped_column(primary_key=True)
    bank_account_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("mod_tb_bank_accounts.id", ondelete="CASCADE")
    )
    statement_date: Mapped[date] = mapped_column(Date)
    value_date: Mapped[date] = mapped_column(Date)
    transaction_ref: Mapped[str] = mapped_column(String(100))
    description: Mapped[str] = mapped_column(Text, default="")
    narration: Mapped[str] = mapped_column(Text, default="")
    debit: Mapped[float] = mapped_column(Float, default=0)
    credit: Mapped[float] = mapped_column(Float, default=0)
    balance: Mapped[float] = mapped_column(Float, default=0)
    category: Mapped[TxCategory] = mapped_column(
        Enum(TxCategory), default=TxCategory.OTHER
    )
    reconciled: Mapped[bool] = mapped_column(Boolean, default=False)
    reconciled_date: Mapped[date | None] = mapped_column(Date, nullable=True)

    __table_args__ = (
        Index("ix_mod_tb_stmt_acct_date", "bank_account_id", "statement_date"),
    )


class BookLedgerEntry(Base, TenantMixin):
    """ERP/book ledger entries for reconciliation."""
    __tablename__ = "mod_tb_book_ledger"

    id: Mapped[int] = mapped_column(primary_key=True)
    account_number: Mapped[str] = mapped_column(String(50))
    entry_date: Mapped[date] = mapped_column(Date)
    reference: Mapped[str] = mapped_column(String(100))
    description: Mapped[str] = mapped_column(Text, default="")
    debit: Mapped[float] = mapped_column(Float, default=0)
    credit: Mapped[float] = mapped_column(Float, default=0)
    reconciled: Mapped[bool] = mapped_column(Boolean, default=False)
    reconciled_date: Mapped[date | None] = mapped_column(Date, nullable=True)

    __table_args__ = (
        Index("ix_mod_tb_book_acct_date", "account_number", "entry_date"),
    )


# ── Test 1: Bank Reconciliation Ageing ──────────────────────────────

class ReconciliationItem(Base, TenantMixin):
    """Unreconciled items between bank and books."""
    __tablename__ = "mod_tb_reconciliation_items"

    id: Mapped[int] = mapped_column(primary_key=True)
    bank_account_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("mod_tb_bank_accounts.id", ondelete="CASCADE")
    )
    bank_line_id: Mapped[int | None] = mapped_column(
        Integer, ForeignKey("mod_tb_bank_statement_lines.id", ondelete="SET NULL"),
        nullable=True,
    )
    book_entry_id: Mapped[int | None] = mapped_column(
        Integer, ForeignKey("mod_tb_book_ledger.id", ondelete="SET NULL"),
        nullable=True,
    )
    amount: Mapped[float] = mapped_column(Float)
    direction: Mapped[str] = mapped_column(String(10))  # debit / credit
    outstanding_days: Mapped[int] = mapped_column(Integer, default=0)
    ageing_bucket: Mapped[AgeingBucket] = mapped_column(Enum(AgeingBucket))
    flagged: Mapped[bool] = mapped_column(Boolean, default=False)
    flag_reason: Mapped[str] = mapped_column(Text, default="")


# ── Test 2: Round-Tripping Detection ────────────────────────────────

class RoundTrippingCluster(Base, TenantMixin):
    """Detected round-tripping clusters (groups of related transfers)."""
    __tablename__ = "mod_tb_roundtrip_clusters"

    id: Mapped[int] = mapped_column(primary_key=True)
    cluster_ref: Mapped[str] = mapped_column(String(100))
    detected_at: Mapped[datetime] = mapped_column(DateTime)
    accounts_involved: Mapped[str] = mapped_column(Text)  # JSON list of account IDs
    total_amount: Mapped[float] = mapped_column(Float)
    time_span_hours: Mapped[float] = mapped_column(Float)
    risk_rating: Mapped[RiskRating] = mapped_column(Enum(RiskRating))
    flagged: Mapped[bool] = mapped_column(Boolean, default=True)


class RoundTrippingLink(Base, TenantMixin):
    """Individual transfers within a round-tripping cluster."""
    __tablename__ = "mod_tb_roundtrip_links"

    id: Mapped[int] = mapped_column(primary_key=True)
    cluster_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("mod_tb_roundtrip_clusters.id", ondelete="CASCADE")
    )
    from_account_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("mod_tb_bank_accounts.id")
    )
    to_account_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("mod_tb_bank_accounts.id")
    )
    amount: Mapped[float] = mapped_column(Float)
    transfer_date: Mapped[datetime] = mapped_column(DateTime)
    transaction_ref: Mapped[str] = mapped_column(String(100))
    narration: Mapped[str] = mapped_column(Text, default="")


# ── Test 3: Bank Charge Recomputation ───────────────────────────────

class BankCharge(Base, TenantMixin):
    """Charges billed by the bank."""
    __tablename__ = "mod_tb_bank_charges"

    id: Mapped[int] = mapped_column(primary_key=True)
    bank_account_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("mod_tb_bank_accounts.id")
    )
    charge_date: Mapped[date] = mapped_column(Date)
    charge_type: Mapped[str] = mapped_column(String(100))
    description: Mapped[str] = mapped_column(Text, default="")
    amount: Mapped[float] = mapped_column(Float)
    currency: Mapped[str] = mapped_column(String(10), default="INR")
    recomputed_amount: Mapped[float | None] = mapped_column(Float, nullable=True)
    variance: Mapped[float | None] = mapped_column(Float, nullable=True)
    variance_pct: Mapped[float | None] = mapped_column(Float, nullable=True)
    flagged: Mapped[bool] = mapped_column(Boolean, default=False)
    flag_reason: Mapped[str] = mapped_column(Text, default="")


class SanctionLetter(Base, TenantMixin):
    """Contracted/sanctioned terms for fee computation."""
    __tablename__ = "mod_tb_sanction_letters"

    id: Mapped[int] = mapped_column(primary_key=True)
    bank_account_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("mod_tb_bank_accounts.id")
    )
    fee_type: Mapped[str] = mapped_column(String(100))
    contracted_rate: Mapped[float] = mapped_column(Float)
    cap_amount: Mapped[float] = mapped_column(Float, default=0)
    min_amount: Mapped[float] = mapped_column(Float, default=0)
    effective_from: Mapped[date] = mapped_column(Date)
    effective_to: Mapped[date | None] = mapped_column(Date, nullable=True)
    description: Mapped[str] = mapped_column(Text, default="")


# ── Test 4: Idle Balance & Sweep Review ─────────────────────────────

class SweepConfig(Base, TenantMixin):
    """Sweep rules configured for bank accounts."""
    __tablename__ = "mod_tb_sweep_configs"

    id: Mapped[int] = mapped_column(primary_key=True)
    source_account_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("mod_tb_bank_accounts.id")
    )
    target_account_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("mod_tb_bank_accounts.id")
    )
    threshold_amount: Mapped[float] = mapped_column(Float)
    sweep_frequency: Mapped[SweepFrequency] = mapped_column(Enum(SweepFrequency))
    last_sweep_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)


class IdleBalanceAlert(Base, TenantMixin):
    """Detected idle/surplus balances."""
    __tablename__ = "mod_tb_idle_balance_alerts"

    id: Mapped[int] = mapped_column(primary_key=True)
    bank_account_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("mod_tb_bank_accounts.id")
    )
    as_of_date: Mapped[date] = mapped_column(Date)
    balance: Mapped[float] = mapped_column(Float)
    idle_days: Mapped[int] = mapped_column(Integer, default=0)
    expected_yield: Mapped[float] = mapped_column(Float, default=0)
    actual_yield: Mapped[float] = mapped_column(Float, default=0)
    yield_gap: Mapped[float] = mapped_column(Float, default=0)
    sweep_configured: Mapped[bool] = mapped_column(Boolean, default=False)
    sweep_due: Mapped[bool] = mapped_column(Boolean, default=False)
    flagged: Mapped[bool] = mapped_column(Boolean, default=False)
    flag_reason: Mapped[str] = mapped_column(Text, default="")


# ── Test 5: Signatory vs Actual Approver ────────────────────────────

class AuthorizedSignatory(Base, TenantMixin):
    """Bank-authorized signatories per account."""
    __tablename__ = "mod_tb_signatories"

    id: Mapped[int] = mapped_column(primary_key=True)
    bank_account_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("mod_tb_bank_accounts.id")
    )
    signatory_name: Mapped[str] = mapped_column(String(255))
    designation: Mapped[str] = mapped_column(String(100), default="")
    mandate_type: Mapped[str] = mapped_column(String(50))  # single / joint
    effective_from: Mapped[date] = mapped_column(Date)
    effective_to: Mapped[date | None] = mapped_column(Date, nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)


class TransactionApproval(Base, TenantMixin):
    """Actual approver/initiator of each transaction."""
    __tablename__ = "mod_tb_transaction_approvals"

    id: Mapped[int] = mapped_column(primary_key=True)
    transaction_ref: Mapped[str] = mapped_column(String(100))
    bank_account_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("mod_tb_bank_accounts.id")
    )
    amount: Mapped[float] = mapped_column(Float)
    approver_name: Mapped[str] = mapped_column(String(255))
    initiator_name: Mapped[str] = mapped_column(String(255), default="")
    approval_date: Mapped[date] = mapped_column(Date)
    is_authorized: Mapped[bool | None] = mapped_column(Boolean, nullable=True)
    flag_reason: Mapped[str] = mapped_column(Text, default="")


# ── Test 6: Fund-Flow & Cash Positioning ────────────────────────────

class CashPosition(Base, TenantMixin):
    """Daily/periodic cash position across accounts."""
    __tablename__ = "mod_tb_cash_positions"

    id: Mapped[int] = mapped_column(primary_key=True)
    bank_account_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("mod_tb_bank_accounts.id")
    )
    position_date: Mapped[date] = mapped_column(Date)
    opening_balance: Mapped[float] = mapped_column(Float, default=0)
    total_receipts: Mapped[float] = mapped_column(Float, default=0)
    total_payments: Mapped[float] = mapped_column(Float, default=0)
    closing_balance: Mapped[float] = mapped_column(Float, default=0)
    expected_closing: Mapped[float | None] = mapped_column(Float, nullable=True)
    variance: Mapped[float | None] = mapped_column(Float, nullable=True)
    flagged: Mapped[bool] = mapped_column(Boolean, default=False)
    flag_reason: Mapped[str] = mapped_column(Text, default="")


# ── Test 7: Fixed Deposit & Placement ───────────────────────────────

class FixedDeposit(Base, TenantMixin):
    """Fixed deposits and placements."""
    __tablename__ = "mod_tb_fixed_deposits"

    id: Mapped[int] = mapped_column(primary_key=True)
    bank_account_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("mod_tb_bank_accounts.id")
    )
    fd_number: Mapped[str] = mapped_column(String(100))
    principal: Mapped[float] = mapped_column(Float)
    contracted_rate: Mapped[float] = mapped_column(Float)
    booking_date: Mapped[date] = mapped_column(Date)
    maturity_date: Mapped[date] = mapped_column(Date)
    renewal_auto: Mapped[bool] = mapped_column(Boolean, default=True)
    status: Mapped[FdStatus] = mapped_column(Enum(FdStatus), default=FdStatus.ACTIVE)
    premature_closure_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    premature_penalty: Mapped[float] = mapped_column(Float, default=0)
    actual_rate: Mapped[float | None] = mapped_column(Float, nullable=True)
    rate_variance: Mapped[float | None] = mapped_column(Float, nullable=True)
    flagged: Mapped[bool] = mapped_column(Boolean, default=False)
    flag_reason: Mapped[str] = mapped_column(Text, default="")


# ── Test 8: Forex Dealing Controls ──────────────────────────────────

class FxDeal(Base, TenantMixin):
    """Foreign exchange deal records."""
    __tablename__ = "mod_tb_fx_deals"

    id: Mapped[int] = mapped_column(primary_key=True)
    deal_number: Mapped[str] = mapped_column(String(100))
    bank_account_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("mod_tb_bank_accounts.id")
    )
    deal_date: Mapped[date] = mapped_column(Date)
    value_date: Mapped[date] = mapped_column(Date)
    buy_currency: Mapped[str] = mapped_column(String(10))
    sell_currency: Mapped[str] = mapped_column(String(10))
    deal_rate: Mapped[float] = mapped_column(Float)
    deal_amount: Mapped[float] = mapped_column(Float)
    counterparty: Mapped[str] = mapped_column(String(255), default="")
    authorized_by: Mapped[str] = mapped_column(String(255), default="")
    market_rate_at_booking: Mapped[float | None] = mapped_column(Float, nullable=True)
    rate_deviation_pct: Mapped[float | None] = mapped_column(Float, nullable=True)
    is_authorized: Mapped[bool | None] = mapped_column(Boolean, nullable=True)
    flagged: Mapped[bool] = mapped_column(Boolean, default=False)
    flag_reason: Mapped[str] = mapped_column(Text, default="")


# ── Test 9: Bank Guarantee & LC Register ────────────────────────────

class BankGuaranteeLC(Base, TenantMixin):
    """Bank guarantees and letters of credit."""
    __tablename__ = "mod_tb_bg_lc"

    id: Mapped[int] = mapped_column(primary_key=True)
    bg_lc_number: Mapped[str] = mapped_column(String(100))
    bank_account_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("mod_tb_bank_accounts.id")
    )
    type: Mapped[BgLcType] = mapped_column(Enum(BgLcType))
    beneficiary: Mapped[str] = mapped_column(String(255))
    amount: Mapped[float] = mapped_column(Float)
    issuance_date: Mapped[date] = mapped_column(Date)
    expiry_date: Mapped[date] = mapped_column(Date)
    commission_rate: Mapped[float] = mapped_column(Float, default=0)
    status: Mapped[BgLcStatus] = mapped_column(
        Enum(BgLcStatus), default=BgLcStatus.ACTIVE
    )
    renewal_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    utilization_pct: Mapped[float] = mapped_column(Float, default=0)
    flagged: Mapped[bool] = mapped_column(Boolean, default=False)
    flag_reason: Mapped[str] = mapped_column(Text, default="")


# ── Test 10: Auto-Debit / Standing Instruction ──────────────────────

class StandingInstruction(Base, TenantMixin):
    """Recurring bank mandates (ECS/NACH/standing instructions)."""
    __tablename__ = "mod_tb_standing_instructions"

    id: Mapped[int] = mapped_column(primary_key=True)
    bank_account_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("mod_tb_bank_accounts.id")
    )
    mandate_id: Mapped[str] = mapped_column(String(100))
    payee_name: Mapped[str] = mapped_column(String(255))
    purpose: Mapped[str] = mapped_column(String(255), default="")
    max_amount: Mapped[float] = mapped_column(Float)
    frequency: Mapped[str] = mapped_column(String(50))  # monthly / quarterly / weekly
    start_date: Mapped[date] = mapped_column(Date)
    end_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    approved_by: Mapped[str] = mapped_column(String(255), default="")
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    in_vendor_master: Mapped[bool | None] = mapped_column(Boolean, nullable=True)
    flagged: Mapped[bool] = mapped_column(Boolean, default=False)
    flag_reason: Mapped[str] = mapped_column(Text, default="")


# ── Test 11: Cheque & DD Controls ───────────────────────────────────

class Instrument(Base, TenantMixin):
    """Cheques and demand drafts."""
    __tablename__ = "mod_tb_instruments"

    id: Mapped[int] = mapped_column(primary_key=True)
    instrument_number: Mapped[str] = mapped_column(String(100))
    type: Mapped[InstrumentType] = mapped_column(Enum(InstrumentType))
    bank_account_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("mod_tb_bank_accounts.id")
    )
    issue_date: Mapped[date] = mapped_column(Date)
    amount: Mapped[float] = mapped_column(Float)
    payee: Mapped[str] = mapped_column(String(255), default="")
    status: Mapped[InstrumentStatus] = mapped_column(
        Enum(InstrumentStatus), default=InstrumentStatus.OUTSTANDING
    )
    presentation_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    validity_expiry: Mapped[date] = mapped_column(Date)
    days_outstanding: Mapped[int] = mapped_column(Integer, default=0)
    flagged: Mapped[bool] = mapped_column(Boolean, default=False)
    flag_reason: Mapped[str] = mapped_column(Text, default="")


# ── Test 12: Inter-Bank Transfer Review ─────────────────────────────

class InterBankTransfer(Base, TenantMixin):
    """Transfers between entity's own bank accounts."""
    __tablename__ = "mod_tb_inter_bank_transfers"

    id: Mapped[int] = mapped_column(primary_key=True)
    from_account_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("mod_tb_bank_accounts.id")
    )
    to_account_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("mod_tb_bank_accounts.id")
    )
    amount: Mapped[float] = mapped_column(Float)
    transfer_date: Mapped[date] = mapped_column(Date)
    purpose: Mapped[str] = mapped_column(Text, default="")
    approved_by: Mapped[str] = mapped_column(String(255), default="")
    rationale: Mapped[str] = mapped_column(Text, default="")
    has_approval: Mapped[bool | None] = mapped_column(Boolean, nullable=True)
    flagged: Mapped[bool] = mapped_column(Boolean, default=False)
    flag_reason: Mapped[str] = mapped_column(Text, default="")


# ── Test 13: Banking Fee Benchmarking ───────────────────────────────

class BenchmarkRate(Base, TenantMixin):
    """Market benchmark rates/fees for comparison."""
    __tablename__ = "mod_tb_benchmark_rates"

    id: Mapped[int] = mapped_column(primary_key=True)
    fee_type: Mapped[str] = mapped_column(String(100))
    benchmark_rate: Mapped[float] = mapped_column(Float)
    source: Mapped[str] = mapped_column(String(255), default="")
    currency: Mapped[str] = mapped_column(String(10), default="INR")
    effective_date: Mapped[date] = mapped_column(Date)


class BankFeeComparison(Base, TenantMixin):
    """Per-bank fee comparison records."""
    __tablename__ = "mod_tb_fee_comparisons"

    id: Mapped[int] = mapped_column(primary_key=True)
    bank_account_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("mod_tb_bank_accounts.id")
    )
    fee_type: Mapped[str] = mapped_column(String(100))
    charged_rate: Mapped[float] = mapped_column(Float)
    benchmark_rate: Mapped[float] = mapped_column(Float)
    variance_pct: Mapped[float] = mapped_column(Float, default=0)
    annual_impact: Mapped[float] = mapped_column(Float, default=0)
    flagged: Mapped[bool] = mapped_column(Boolean, default=False)
    flag_reason: Mapped[str] = mapped_column(Text, default="")


# ── Test 14: Positive-Pay & Fraud Controls ──────────────────────────

class PositivePayInstruction(Base, TenantMixin):
    """Positive-pay instructions registered with bank."""
    __tablename__ = "mod_tb_positive_pay"

    id: Mapped[int] = mapped_column(primary_key=True)
    instrument_number: Mapped[str] = mapped_column(String(100))
    bank_account_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("mod_tb_bank_accounts.id")
    )
    payee: Mapped[str] = mapped_column(String(255), default="")
    amount: Mapped[float] = mapped_column(Float)
    registered_date: Mapped[date] = mapped_column(Date)
    match_status: Mapped[MatchStatus] = mapped_column(
        Enum(MatchStatus), default=MatchStatus.PENDING
    )
    presented_amount: Mapped[float | None] = mapped_column(Float, nullable=True)
    presented_payee: Mapped[str] = mapped_column(String(255), default="")
    flagged: Mapped[bool] = mapped_column(Boolean, default=False)
    flag_reason: Mapped[str] = mapped_column(Text, default="")


# ── Test 15: Escrow & Restricted Account ────────────────────────────

class EscrowMovement(Base, TenantMixin):
    """Movements in escrow/restricted accounts."""
    __tablename__ = "mod_tb_escrow_movements"

    id: Mapped[int] = mapped_column(primary_key=True)
    bank_account_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("mod_tb_bank_accounts.id")
    )
    movement_date: Mapped[date] = mapped_column(Date)
    transaction_ref: Mapped[str] = mapped_column(String(100))
    description: Mapped[str] = mapped_column(Text, default="")
    debit: Mapped[float] = mapped_column(Float, default=0)
    credit: Mapped[float] = mapped_column(Float, default=0)
    running_balance: Mapped[float] = mapped_column(Float, default=0)
    permitted_use: Mapped[str] = mapped_column(Text, default="")
    compliance_status: Mapped[EscrowCompliance] = mapped_column(
        Enum(EscrowCompliance), default=EscrowCompliance.COMPLIANT
    )
    flagged: Mapped[bool] = mapped_column(Boolean, default=False)
    flag_reason: Mapped[str] = mapped_column(Text, default="")


# ── Shared Exception & Test Result Tables ────────────────────────────

class TestException(Base, TenantMixin):
    """Unified exception output — feeds Shell #22 Exception Queue."""
    __tablename__ = "mod_tb_exceptions"

    id: Mapped[int] = mapped_column(primary_key=True)
    test_id: Mapped[str] = mapped_column(String(50))  # e.g. "TB-001"
    test_name: Mapped[str] = mapped_column(String(255))
    entity: Mapped[str] = mapped_column(String(255), default="")
    account_number: Mapped[str] = mapped_column(String(50), default="")
    transaction_ref: Mapped[str] = mapped_column(String(100), default="")
    amount: Mapped[float] = mapped_column(Float, default=0)
    exception_reason: Mapped[str] = mapped_column(Text)
    risk_rating: Mapped[RiskRating] = mapped_column(Enum(RiskRating))
    date_flagged: Mapped[date] = mapped_column(Date)
    status: Mapped[ExceptionStatus] = mapped_column(
        Enum(ExceptionStatus), default=ExceptionStatus.OPEN
    )
    assigned_to: Mapped[str] = mapped_column(String(255), default="")
    resolution_notes: Mapped[str] = mapped_column(Text, default="")

    __table_args__ = (
        Index("ix_mod_tb_exc_test", "test_id"),
        Index("ix_mod_tb_exc_status", "status"),
    )


class TestResult(Base, TenantMixin):
    """Test execution summary with risk scores — feeds Shell #16 Dashboard."""
    __tablename__ = "mod_tb_test_results"

    id: Mapped[int] = mapped_column(primary_key=True)
    test_id: Mapped[str] = mapped_column(String(50))
    test_name: Mapped[str] = mapped_column(String(255))
    execution_date: Mapped[date] = mapped_column(Date)
    total_items_reviewed: Mapped[int] = mapped_column(Integer, default=0)
    exceptions_count: Mapped[int] = mapped_column(Integer, default=0)
    risk_score: Mapped[float] = mapped_column(Float, default=0)  # 0-100
    status: Mapped[TestRunStatus] = mapped_column(Enum(TestRunStatus))
    notes: Mapped[str] = mapped_column(Text, default="")

    __table_args__ = (
        Index("ix_mod_tb_result_date", "execution_date"),
    )


class TestRuleConfig(Base, TenantMixin):
    """Configurable thresholds for each test — feeds Shell #19 Rule Library."""
    __tablename__ = "mod_tb_test_rules"

    id: Mapped[int] = mapped_column(primary_key=True)
    test_id: Mapped[str] = mapped_column(String(50))
    parameter_name: Mapped[str] = mapped_column(String(100))
    parameter_value: Mapped[str] = mapped_column(String(255))
    data_type: Mapped[str] = mapped_column(String(20), default="number")
    description: Mapped[str] = mapped_column(Text, default="")
    last_modified: Mapped[datetime] = mapped_column(DateTime)
