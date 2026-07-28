"""Analytical engine for all 15 Treasury & Banking signature tests.

Each test function:
  1. Reads configurable thresholds from TestRuleConfig
  2. Queries source data
  3. Applies analytical rules
  4. Returns structured exceptions and a risk score (0-100)

Assumptions about upstream data:
  - Bank statement feed includes narration/description fields
  - ERP GL entries have a reference field matching bank transaction refs
  - Signatory mandates are maintained in mod_tb_signatories
  - Market/FX rates are available in the FxDeal.market_rate_at_booking field
  - Treasury policy thresholds are stored in mod_tb_test_rules

Test IDs follow the pattern TB-001 through TB-015.
"""
from datetime import date, datetime, timedelta

from sqlalchemy import or_
from sqlalchemy.orm import Session

from app.core.tenancy import tenant_scoped

from .models import (
    AgeingBucket,
    BankAccount,
    BankCharge,
    BankFeeComparison,
    BankGuaranteeLC,
    BankStatementLine,
    BenchmarkRate,
    BookLedgerEntry,
    CashPosition,
    EscrowCompliance,
    EscrowMovement,
    ExceptionStatus,
    FixedDeposit,
    FxDeal,
    IdleBalanceAlert,
    Instrument,
    InstrumentStatus,
    InterBankTransfer,
    MatchStatus,
    ReconciliationItem,
    RiskRating,
    RoundTrippingCluster,
    RoundTrippingLink,
    SanctionLetter,
    StandingInstruction,
    SweepConfig,
    TestException,
    TestResult,
    TestRuleConfig,
    TestRunStatus,
    TransactionApproval,
)


# ── Helper: read configurable threshold ──────────────────────────────

def _get_threshold(db: Session, tenant_id: int, test_id: str, param: str, default: str) -> str:
    rule = (
        db.query(TestRuleConfig)
        .filter(
            TestRuleConfig.tenant_id == tenant_id,
            TestRuleConfig.test_id == test_id,
            TestRuleConfig.parameter_name == param,
        )
        .first()
    )
    return rule.parameter_value if rule else default


def _get_threshold_float(db: Session, tenant_id: int, test_id: str, param: str, default: float) -> float:
    return float(_get_threshold(db, tenant_id, test_id, param, str(default)))


# ── Helper: create exception ────────────────────────────────────────

def _create_exception(
    db: Session,
    tenant_id: int,
    test_id: str,
    test_name: str,
    entity: str,
    account_number: str,
    transaction_ref: str,
    amount: float,
    exception_reason: str,
    risk_rating: RiskRating,
) -> TestException:
    exc = TestException(
        tenant_id=tenant_id,
        test_id=test_id,
        test_name=test_name,
        entity=entity,
        account_number=account_number,
        transaction_ref=transaction_ref,
        amount=amount,
        exception_reason=exception_reason,
        risk_rating=risk_rating,
        date_flagged=date.today(),
        status=ExceptionStatus.OPEN,
    )
    db.add(exc)
    return exc


def _compute_risk_score(exception_count: int, total_items: int, avg_severity: float) -> float:
    """Risk score 0-100. Higher = worse.
    Formula: (exception_rate * 60) + (severity * 40)
    """
    if total_items == 0:
        return 0.0
    exception_rate = min(exception_count / total_items, 1.0)
    return round((exception_rate * 60) + (avg_severity * 40), 1)


# ══════════════════════════════════════════════════════════════════════
# TEST TB-001: Bank Reconciliation Ageing
# ══════════════════════════════════════════════════════════════════════

TEST_TB001 = "TB-001"
TEST_TB001_NAME = "Bank Reconciliation Ageing"


def run_tb001(db: Session, tenant_id: int, as_of_date: date | None = None) -> dict:
    """Identify and bucket long-pending unreconciled items between bank and books.

    Flags items exceeding policy thresholds (configurable):
      - bucket_31_60_threshold_days: default 31
      - bucket_61_90_threshold_days: default 61
      - bucket_90_plus_threshold_days: default 90
      - flag_threshold_days: default 60 (flag items older than this)
    """
    cutoff = as_of_date or date.today()

    threshold_31 = int(_get_threshold_float(db, tenant_id, TEST_TB001, "bucket_31_60_threshold_days", 31))
    threshold_61 = int(_get_threshold_float(db, tenant_id, TEST_TB001, "bucket_61_90_threshold_days", 61))
    threshold_90 = int(_get_threshold_float(db, tenant_id, TEST_TB001, "bucket_90_plus_threshold_days", 90))
    flag_threshold = int(_get_threshold_float(db, tenant_id, TEST_TB001, "flag_threshold_days", 60))

    # Get unreconciled bank statement lines
    stmt_lines = (
        db.query(BankStatementLine)
        .filter(
            BankStatementLine.tenant_id == tenant_id,
            BankStatementLine.reconciled == False,
        )
        .all()
    )

    # Get unreconciled book entries
    book_entries = (
        db.query(BookLedgerEntry)
        .filter(
            BookLedgerEntry.tenant_id == tenant_id,
            BookLedgerEntry.reconciled == False,
        )
        .all()
    )

    items = []
    buckets = {
        "0-30": {"count": 0, "amount": 0.0},
        "31-60": {"count": 0, "amount": 0.0},
        "61-90": {"count": 0, "amount": 0.0},
        "90+": {"count": 0, "amount": 0.0},
    }

    # Process bank statement lines
    for line in stmt_lines:
        days = (cutoff - line.value_date).days
        if days <= 0:
            continue

        if days <= threshold_31:
            bucket = "0-30"
        elif days <= threshold_61:
            bucket = "31-60"
        elif days <= threshold_90:
            bucket = "61-90"
        else:
            bucket = "90+"

        flagged = days > flag_threshold
        amount = line.debit if line.debit > 0 else line.credit

        # Update or create reconciliation item
        existing = (
            db.query(ReconciliationItem)
            .filter(
                ReconciliationItem.tenant_id == tenant_id,
                ReconciliationItem.bank_line_id == line.id,
            )
            .first()
        )
        if existing:
            existing.outstanding_days = days
            existing.ageing_bucket = AgeingBucket(bucket)
            existing.flagged = flagged
            existing.flag_reason = f"Outstanding {days} days exceeds {flag_threshold} day threshold" if flagged else ""
        else:
            ri = ReconciliationItem(
                tenant_id=tenant_id,
                bank_account_id=line.bank_account_id,
                bank_line_id=line.id,
                book_entry_id=None,
                amount=amount,
                direction="debit" if line.debit > 0 else "credit",
                outstanding_days=days,
                ageing_bucket=AgeingBucket(bucket),
                flagged=flagged,
                flag_reason=f"Outstanding {days} days exceeds {flag_threshold} day threshold" if flagged else "",
            )
            db.add(ri)

        buckets[bucket]["count"] += 1
        buckets[bucket]["amount"] += amount

        if flagged:
            account = db.query(BankAccount).filter(BankAccount.id == line.bank_account_id).first()
            acct_num = account.account_number if account else ""
            entity = account.entity_name if account else ""

            severity = RiskRating.CRITICAL if days > 90 else (
                RiskRating.HIGH if days > 61 else RiskRating.MEDIUM
            )
            _create_exception(
                db, tenant_id, TEST_TB001, TEST_TB001_NAME,
                entity, acct_num, line.transaction_ref, amount,
                f"Unreconciled item aged {days} days ({bucket} bucket)", severity,
            )

    # Process book entries
    for entry in book_entries:
        days = (cutoff - entry.entry_date).days
        if days <= 0:
            continue

        if days <= threshold_31:
            bucket = "0-30"
        elif days <= threshold_61:
            bucket = "31-60"
        elif days <= threshold_90:
            bucket = "61-90"
        else:
            bucket = "90+"

        flagged = days > flag_threshold
        amount = entry.debit if entry.debit > 0 else entry.credit

        existing = (
            db.query(ReconciliationItem)
            .filter(
                ReconciliationItem.tenant_id == tenant_id,
                ReconciliationItem.book_entry_id == entry.id,
            )
            .first()
        )
        if existing:
            existing.outstanding_days = days
            existing.ageing_bucket = AgeingBucket(bucket)
            existing.flagged = flagged
            existing.flag_reason = f"Outstanding {days} days" if flagged else ""
        else:
            ri = ReconciliationItem(
                tenant_id=tenant_id,
                bank_account_id=0,
                bank_line_id=None,
                book_entry_id=entry.id,
                amount=amount,
                direction="debit" if entry.debit > 0 else "credit",
                outstanding_days=days,
                ageing_bucket=AgeingBucket(bucket),
                flagged=flagged,
                flag_reason=f"Outstanding {days} days" if flagged else "",
            )
            db.add(ri)

        buckets[bucket]["count"] += 1
        buckets[bucket]["amount"] += amount

        if flagged:
            severity = RiskRating.CRITICAL if days > 90 else (
                RiskRating.HIGH if days > 61 else RiskRating.MEDIUM
            )
            _create_exception(
                db, tenant_id, TEST_TB001, TEST_TB001_NAME,
                "", entry.account_number, entry.reference, amount,
                f"Book entry unreconciled for {days} days ({bucket})", severity,
            )

    total_items = sum(b["count"] for b in buckets.values())
    total_amount = sum(b["amount"] for b in buckets.values())
    flagged_items = sum(1 for ri in db.query(ReconciliationItem).filter(
        ReconciliationItem.tenant_id == tenant_id, ReconciliationItem.flagged == True
    ).all())

    severity_map = {RiskRating.CRITICAL: 1.0, RiskRating.HIGH: 0.75, RiskRating.MEDIUM: 0.5, RiskRating.LOW: 0.25}
    avg_sev = 0.5
    if total_items > 0:
        weighted = sum(
            buckets["90+"]["count"] * 1.0 + buckets["61-90"]["count"] * 0.75 +
            buckets["31-60"]["count"] * 0.5 + buckets["0-30"]["count"] * 0.25
        )
        avg_sev = weighted / total_items

    risk_score = _compute_risk_score(flagged_items, total_items, avg_sev)
    db.commit()

    return {
        "test_id": TEST_TB001,
        "test_name": TEST_TB001_NAME,
        "total_items": total_items,
        "total_amount": total_amount,
        "buckets": buckets,
        "flagged_count": flagged_items,
        "risk_score": risk_score,
    }


# ══════════════════════════════════════════════════════════════════════
# TEST TB-002: Round-Tripping Detection
# ══════════════════════════════════════════════════════════════════════

TEST_TB002 = "TB-002"
TEST_TB002_NAME = "Round-Tripping Detection"


def run_tb002(db: Session, tenant_id: int, as_of_date: date | None = None) -> dict:
    """Detect funds cycling between related/associated accounts within short windows.

    Assumptions:
      - Bank statement narration field contains counterparty info
      - Related-party accounts share the same entity_name or group
      - time_window_hours threshold is configurable (default 72 hours)
      - min_chain_length default is 3 (A->B->C->A)
    """
    cutoff = as_of_date or date.today()
    window_hours = _get_threshold_float(db, tenant_id, TEST_TB002, "time_window_hours", 72)
    min_chain = int(_get_threshold_float(db, tenant_id, TEST_TB002, "min_chain_length", 3))

    # Get all transfer-type transactions in the lookback window
    lookback = cutoff - timedelta(days=int(window_hours / 24) + 30)

    transfers = (
        db.query(BankStatementLine)
        .filter(
            BankStatementLine.tenant_id == tenant_id,
            BankStatementLine.category == "transfer",
            BankStatementLine.statement_date >= lookback,
        )
        .order_by(BankStatementLine.statement_date)
        .all()
    )

    # Group by account and build outgoing edges
    outgoing = {}  # account_id -> [(to_account_via_narration, amount, date, ref, narration)]
    for t in transfers:
        if t.bank_account_id not in outgoing:
            outgoing[t.bank_account_id] = []
        outgoing[t.bank_account_id].append(t)

    # Simple cycle detection: for each transfer, look for return transfers within window
    clusters_found = []
    processed_refs = set()

    for src_acct, src_txns in outgoing.items():
        for src_txn in src_txns:
            if src_txn.transaction_ref in processed_refs:
                continue

            # Find transfers OUT of the receiving account back to source
            chain = [src_txn]
            current_account = src_acct

            for _ in range(min_chain + 2):  # max chain length
                # Look for debits from any account that received money
                potential_returns = (
                    db.query(BankStatementLine)
                    .filter(
                        BankStatementLine.tenant_id == tenant_id,
                        BankStatementLine.category == "transfer",
                        BankStatementLine.debit > 0,
                        BankStatementLine.statement_date >= src_txn.statement_date,
                        BankStatementLine.statement_date <= src_txn.statement_date + timedelta(hours=window_hours),
                        BankStatementLine.bank_account_id != current_account,
                        BankStatementLine.transaction_ref.notin_(
                            [c.transaction_ref for c in chain]
                        ),
                    )
                    .all()
                )

                if not potential_returns:
                    break

                # Check if any return to original sender
                for ret in potential_returns:
                    if ret.bank_account_id == src_acct and len(chain) >= min_chain:
                        chain.append(ret)
                        clusters_found.append(chain)
                        for c in chain:
                            processed_refs.add(c.transaction_ref)
                        break
                else:
                    break

    # Persist clusters
    for chain in clusters_found:
        accounts = list({str(c.bank_account_id) for c in chain})
        total_amt = sum(c.debit + c.credit for c in chain)
        time_span = (chain[-1].statement_date - chain[0].statement_date).total_seconds() / 3600

        cluster = RoundTrippingCluster(
            tenant_id=tenant_id,
            cluster_ref=f"RT-{date.today().isoformat()}-{len(clusters_found)}",
            detected_at=datetime.now(),
            accounts_involved=str(accounts),
            total_amount=total_amt,
            time_span_hours=time_span,
            risk_rating=RiskRating.HIGH if time_span < 24 else RiskRating.MEDIUM,
            flagged=True,
        )
        db.add(cluster)
        db.flush()

        for txn in chain:
            link = RoundTrippingLink(
                tenant_id=tenant_id,
                cluster_id=cluster.id,
                from_account_id=txn.bank_account_id,
                to_account_id=0,  # inferred from narration
                amount=txn.debit + txn.credit,
                transfer_date=datetime.combine(txn.statement_date, datetime.min.time()),
                transaction_ref=txn.transaction_ref,
                narration=txn.narration,
            )
            db.add(link)

        _create_exception(
            db, tenant_id, TEST_TB002, TEST_TB002_NAME,
            "", "", chain[0].transaction_ref, total_amt,
            f"Round-tripping detected: {len(chain)} transfers within {time_span:.0f} hours across {len(accounts)} accounts",
            RiskRating.HIGH if time_span < 24 else RiskRating.MEDIUM,
        )

    risk_score = _compute_risk_score(len(clusters_found), max(len(transfers), 1), 0.75)
    db.commit()

    return {
        "test_id": TEST_TB002,
        "test_name": TEST_TB002_NAME,
        "clusters_found": len(clusters_found),
        "total_transfers_reviewed": len(transfers),
        "risk_score": risk_score,
    }


# ══════════════════════════════════════════════════════════════════════
# TEST TB-003: Bank Charge Recomputation
# ══════════════════════════════════════════════════════════════════════

TEST_TB003 = "TB-003"
TEST_TB003_NAME = "Bank Charge Recomputation"


def run_tb003(db: Session, tenant_id: int, as_of_date: date | None = None) -> dict:
    """Recompute bank charges against sanctioned terms.

    Assumptions:
      - SanctionLetter records exist with contracted_rate for each fee_type
      - variance_threshold_pct default 5% (flag if variance exceeds this)
      - charge_types to recompute are configurable
    """
    variance_threshold = _get_threshold_float(db, tenant_id, TEST_TB003, "variance_threshold_pct", 5.0)

    charges = (
        db.query(BankCharge)
        .filter(BankCharge.tenant_id == tenant_id)
        .all()
    )

    flagged_count = 0
    for charge in charges:
        sanction = (
            db.query(SanctionLetter)
            .filter(
                SanctionLetter.tenant_id == tenant_id,
                SanctionLetter.bank_account_id == charge.bank_account_id,
                SanctionLetter.fee_type == charge.charge_type,
                SanctionLetter.effective_from <= charge.charge_date,
                or_(
                    SanctionLetter.effective_to.is_(None),
                    SanctionLetter.effective_to >= charge.charge_date,
                ),
            )
            .first()
        )

        if not sanction:
            charge.flagged = True
            charge.flag_reason = f"No sanctioned term found for fee type '{charge.charge_type}'"
            flagged_count += 1
            continue

        # Recompute: rate * base (if rate-based) or flat cap check
        recomputed = charge.amount  # default: no variance
        if sanction.cap_amount > 0 and charge.amount > sanction.cap_amount:
            recomputed = sanction.cap_amount
        elif sanction.contracted_rate > 0 and charge.amount > sanction.contracted_rate * 100:
            recomputed = sanction.contracted_rate * 100

        variance = charge.amount - recomputed
        variance_pct = (variance / recomputed * 100) if recomputed > 0 else 0

        charge.recomputed_amount = recomputed
        charge.variance = variance
        charge.variance_pct = variance_pct

        if abs(variance_pct) > variance_threshold or abs(variance) > sanction.cap_amount * 0.01:
            charge.flagged = True
            charge.flag_reason = (
                f"Variance of {variance_pct:.1f}% (charged {charge.amount:,.2f} vs "
                f"recomputed {recomputed:,.2f})"
            )
            flagged_count += 1

            account = db.query(BankAccount).filter(BankAccount.id == charge.bank_account_id).first()
            _create_exception(
                db, tenant_id, TEST_TB003, TEST_TB003_NAME,
                account.entity_name if account else "",
                account.account_number if account else "",
                f"CHG-{charge.id}", charge.amount,
                charge.flag_reason,
                RiskRating.HIGH if abs(variance_pct) > 20 else RiskRating.MEDIUM,
            )
        else:
            charge.flagged = False
            charge.flag_reason = ""

    risk_score = _compute_risk_score(flagged_count, max(len(charges), 1), 0.6)
    db.commit()

    return {
        "test_id": TEST_TB003,
        "test_name": TEST_TB003_NAME,
        "total_charges": len(charges),
        "flagged_count": flagged_count,
        "risk_score": risk_score,
    }


# ══════════════════════════════════════════════════════════════════════
# TEST TB-004: Idle Balance & Sweep Review
# ══════════════════════════════════════════════════════════════════════

TEST_TB004 = "TB-004"
TEST_TB004_NAME = "Idle Balance & Sweep Review"


def run_tb004(db: Session, tenant_id: int, as_of_date: date | None = None) -> dict:
    """Identify surplus/idle balances not swept per treasury policy.

    Assumptions:
      - idle_threshold_days default 30 (balance unchanged for N days)
      - idle_balance_threshold default 100000 (minimum balance to flag)
      - yield_gap_threshold default 2% (expected vs actual yield gap)
    """
    cutoff = as_of_date or date.today()
    idle_days_threshold = int(_get_threshold_float(db, tenant_id, TEST_TB004, "idle_threshold_days", 30))
    balance_threshold = _get_threshold_float(db, tenant_id, TEST_TB004, "idle_balance_threshold", 100000)
    yield_gap_threshold = _get_threshold_float(db, tenant_id, TEST_TB004, "yield_gap_threshold", 2.0)

    # Get sweep-eligible accounts
    accounts = (
        db.query(BankAccount)
        .filter(
            BankAccount.tenant_id == tenant_id,
            BankAccount.sweep_eligible == True,
            BankAccount.status == "active",
        )
        .all()
    )

    flagged_count = 0
    for acct in accounts:
        # Get latest balance from statement
        latest_stmt = (
            db.query(BankStatementLine)
            .filter(
                BankStatementLine.tenant_id == tenant_id,
                BankStatementLine.bank_account_id == acct.id,
            )
            .order_by(BankStatementLine.statement_date.desc())
            .first()
        )

        if not latest_stmt or latest_stmt.balance <= 0:
            continue

        balance = latest_stmt.balance

        # Check sweep config
        sweep = (
            db.query(SweepConfig)
            .filter(
                SweepConfig.tenant_id == tenant_id,
                SweepConfig.source_account_id == acct.id,
                SweepConfig.is_active == True,
            )
            .first()
        )

        # Calculate idle days (days since last significant balance change)
        prev_stmts = (
            db.query(BankStatementLine)
            .filter(
                BankStatementLine.tenant_id == tenant_id,
                BankStatementLine.bank_account_id == acct.id,
                BankStatementLine.statement_date <= cutoff,
            )
            .order_by(BankStatementLine.statement_date.desc())
            .limit(idle_days_threshold + 5)
            .all()
        )

        idle_days = 0
        if len(prev_stmts) >= 2:
            base_balance = prev_stmts[-1].balance
            for i, s in enumerate(prev_stmts[:-1]):
                if abs(s.balance - base_balance) / max(base_balance, 1) < 0.02:
                    idle_days += 1
                else:
                    break

        expected_yield = balance * 0.06  # assume 6% annual yield
        actual_yield = 0  # assume current account earns nothing
        yield_gap = expected_yield - actual_yield

        sweep_due = sweep is not None and balance > sweep.threshold_amount
        flagged = balance > balance_threshold and idle_days > idle_days_threshold

        alert = IdleBalanceAlert(
            tenant_id=tenant_id,
            bank_account_id=acct.id,
            as_of_date=cutoff,
            balance=balance,
            idle_days=idle_days,
            expected_yield=expected_yield,
            actual_yield=actual_yield,
            yield_gap=yield_gap,
            sweep_configured=sweep is not None,
            sweep_due=sweep_due,
            flagged=flagged,
            flag_reason=(
                f"Idle balance of {balance:,.2f} for {idle_days} days. "
                f"Yield gap: {yield_gap:,.2f}. "
                f"{'Sweep overdue.' if sweep_due else 'No sweep configured.'}"
            ) if flagged else "",
        )
        db.add(alert)

        if flagged:
            flagged_count += 1
            _create_exception(
                db, tenant_id, TEST_TB004, TEST_TB004_NAME,
                acct.entity_name, acct.account_number, "", balance,
                alert.flag_reason,
                RiskRating.HIGH if balance > balance_threshold * 5 else RiskRating.MEDIUM,
            )

    risk_score = _compute_risk_score(flagged_count, max(len(accounts), 1), 0.5)
    db.commit()

    return {
        "test_id": TEST_TB004,
        "test_name": TEST_TB004_NAME,
        "accounts_reviewed": len(accounts),
        "flagged_count": flagged_count,
        "risk_score": risk_score,
    }


# ══════════════════════════════════════════════════════════════════════
# TEST TB-005: Signatory vs Actual Approver
# ══════════════════════════════════════════════════════════════════════

TEST_TB005 = "TB-005"
TEST_TB005_NAME = "Signatory vs Actual Approver"


def run_tb005(db: Session, tenant_id: int, as_of_date: date | None = None) -> dict:
    """Cross-check authorized signatories against actual transaction approvers.

    Assumptions:
      - AuthorizedSignatory records are current and complete
      - TransactionApproval records capture the actual approver
      - mismatch_threshold default 0 (flag all mismatches)
    """
    approvals = (
        db.query(TransactionApproval)
        .filter(TransactionApproval.tenant_id == tenant_id)
        .all()
    )

    flagged_count = 0
    for approval in approvals:
        # Get active signatories for this account at the time of approval
        signatories = (
            db.query(AuthorizedSignatory)
            .filter(
                AuthorizedSignatory.tenant_id == tenant_id,
                AuthorizedSignatory.bank_account_id == approval.bank_account_id,
                AuthorizedSignatory.is_active == True,
                AuthorizedSignatory.effective_from <= approval.approval_date,
                or_(
                    AuthorizedSignatory.effective_to.is_(None),
                    AuthorizedSignatory.effective_to >= approval.approval_date,
                ),
            )
            .all()
        )

        authorized_names = {s.signatory_name.lower().strip() for s in signatories}
        approver_lower = approval.approver_name.lower().strip()

        is_authorized = approver_lower in authorized_names

        if not is_authorized:
            approval.is_authorized = False
            approval.flag_reason = (
                f"Approver '{approval.approver_name}' is not an authorized signatory "
                f"for account. Active signatories: {[s.signatory_name for s in signatories]}"
            )
            flagged_count += 1

            account = db.query(BankAccount).filter(BankAccount.id == approval.bank_account_id).first()
            _create_exception(
                db, tenant_id, TEST_TB005, TEST_TB005_NAME,
                account.entity_name if account else "",
                account.account_number if account else "",
                approval.transaction_ref, approval.amount,
                approval.flag_reason,
                RiskRating.CRITICAL,
            )
        else:
            approval.is_authorized = True
            approval.flag_reason = ""

    risk_score = _compute_risk_score(flagged_count, max(len(approvals), 1), 0.9)
    db.commit()

    return {
        "test_id": TEST_TB005,
        "test_name": TEST_TB005_NAME,
        "total_approvals": len(approvals),
        "flagged_count": flagged_count,
        "risk_score": risk_score,
    }


# ══════════════════════════════════════════════════════════════════════
# TEST TB-006: Fund-Flow & Cash Positioning
# ══════════════════════════════════════════════════════════════════════

TEST_TB006 = "TB-006"
TEST_TB006_NAME = "Fund-Flow & Cash Positioning"


def run_tb006(db: Session, tenant_id: int, as_of_date: date | None = None) -> dict:
    """Daily liquidity position review; flag variances in expected vs actual.

    Assumptions:
      - CashPosition records are populated daily
      - variance_threshold_pct default 5%
    """
    cutoff = as_of_date or date.today()
    variance_threshold = _get_threshold_float(db, tenant_id, TEST_TB006, "variance_threshold_pct", 5.0)

    positions = (
        db.query(CashPosition)
        .filter(
            CashPosition.tenant_id == tenant_id,
            CashPosition.position_date == cutoff,
        )
        .all()
    )

    flagged_count = 0
    for pos in positions:
        if pos.expected_closing and pos.expected_closing != 0:
            variance = pos.closing_balance - pos.expected_closing
            variance_pct = (variance / abs(pos.expected_closing)) * 100

            pos.variance = variance

            if abs(variance_pct) > variance_threshold:
                pos.flagged = True
                pos.flag_reason = (
                    f"Cash position variance of {variance_pct:.1f}%: "
                    f"actual {pos.closing_balance:,.2f} vs expected {pos.expected_closing:,.2f}"
                )
                flagged_count += 1

                account = db.query(BankAccount).filter(BankAccount.id == pos.bank_account_id).first()
                _create_exception(
                    db, tenant_id, TEST_TB006, TEST_TB006_NAME,
                    account.entity_name if account else "",
                    account.account_number if account else "",
                    "", abs(variance),
                    pos.flag_reason,
                    RiskRating.HIGH if abs(variance_pct) > 10 else RiskRating.MEDIUM,
                )
            else:
                pos.flagged = False
                pos.flag_reason = ""

    risk_score = _compute_risk_score(flagged_count, max(len(positions), 1), 0.5)
    db.commit()

    return {
        "test_id": TEST_TB006,
        "test_name": TEST_TB006_NAME,
        "positions_reviewed": len(positions),
        "flagged_count": flagged_count,
        "risk_score": risk_score,
    }


# ══════════════════════════════════════════════════════════════════════
# TEST TB-007: Fixed Deposit & Placement
# ══════════════════════════════════════════════════════════════════════

TEST_TB007 = "TB-007"
TEST_TB007_NAME = "Fixed Deposit & Placement"


def run_tb007(db: Session, tenant_id: int, as_of_date: date | None = None) -> dict:
    """Track FD bookings, maturity, renewal, premature closure; flag variances.

    Assumptions:
      - rate_variance_threshold default 0.5% (flag if actual vs contracted differs)
      - maturity_advance_days default 30 (flag FDs maturing within N days without renewal plan)
    """
    cutoff = as_of_date or date.today()
    rate_threshold = _get_threshold_float(db, tenant_id, TEST_TB007, "rate_variance_threshold", 0.5)
    maturity_advance = int(_get_threshold_float(db, tenant_id, TEST_TB007, "maturity_advance_days", 30))

    fds = (
        db.query(FixedDeposit)
        .filter(FixedDeposit.tenant_id == tenant_id)
        .all()
    )

    flagged_count = 0
    for fd in fds:
        flags = []

        # Check rate variance
        if fd.actual_rate is not None:
            fd.rate_variance = abs(fd.actual_rate - fd.contracted_rate)
            if fd.rate_variance > rate_threshold:
                flags.append(f"Rate variance: actual {fd.actual_rate}% vs contracted {fd.contracted_rate}%")

        # Check premature closure
        if fd.status == "premature_closure":
            if fd.premature_closure_date and fd.premature_penalty == 0:
                flags.append("Premature closure without penalty deduction")

        # Check approaching maturity without renewal
        days_to_maturity = (fd.maturity_date - cutoff).days
        if 0 < days_to_maturity <= maturity_advance and fd.status == "active":
            flags.append(f"FD matures in {days_to_maturity} days — renewal plan needed")

        fd.flagged = len(flags) > 0
        fd.flag_reason = "; ".join(flags)

        if fd.flagged:
            flagged_count += 1
            account = db.query(BankAccount).filter(BankAccount.id == fd.bank_account_id).first()
            _create_exception(
                db, tenant_id, TEST_TB007, TEST_TB007_NAME,
                account.entity_name if account else "",
                account.account_number if account else "",
                fd.fd_number, fd.principal,
                fd.flag_reason,
                RiskRating.HIGH if fd.status == "premature_closure" else RiskRating.MEDIUM,
            )

    risk_score = _compute_risk_score(flagged_count, max(len(fds), 1), 0.5)
    db.commit()

    return {
        "test_id": TEST_TB007,
        "test_name": TEST_TB007_NAME,
        "total_fds": len(fds),
        "flagged_count": flagged_count,
        "risk_score": risk_score,
    }


# ══════════════════════════════════════════════════════════════════════
# TEST TB-008: Forex Dealing Controls
# ══════════════════════════════════════════════════════════════════════

TEST_TB008 = "TB-008"
TEST_TB008_NAME = "Forex Dealing Controls"


def run_tb008(db: Session, tenant_id: int, as_of_date: date | None = None) -> dict:
    """Validate FX deal rate vs market rate; flag deviations and unauthorized deals.

    Assumptions:
      - market_rate_deviation_threshold default 1.0% (flag if deal deviates from market)
      - deal_amount_threshold default 100000 (flag large deals regardless)
    """
    deviation_threshold = _get_threshold_float(db, tenant_id, TEST_TB008, "market_rate_deviation_threshold", 1.0)
    amount_threshold = _get_threshold_float(db, tenant_id, TEST_TB008, "deal_amount_threshold", 100000)

    deals = (
        db.query(FxDeal)
        .filter(FxDeal.tenant_id == tenant_id)
        .all()
    )

    flagged_count = 0
    for deal in deals:
        flags = []

        # Check market rate deviation
        if deal.market_rate_at_booking and deal.market_rate_at_booking != 0:
            deviation_pct = abs(deal.deal_rate - deal.market_rate_at_booking) / deal.market_rate_at_booking * 100
            deal.rate_deviation_pct = deviation_pct

            if deviation_pct > deviation_threshold:
                flags.append(
                    f"Deal rate {deal.deal_rate} deviates {deviation_pct:.2f}% from market {deal.market_rate_at_booking}"
                )

        # Check authorization
        if not deal.is_authorized:
            flags.append(f"Deal not authorized by authorized personnel")

        # Check large deal amount
        if deal.deal_amount > amount_threshold:
            flags.append(f"Large deal amount: {deal.deal_amount:,.2f}")

        deal.flagged = len(flags) > 0
        deal.flag_reason = "; ".join(flags)

        if deal.flagged:
            flagged_count += 1
            account = db.query(BankAccount).filter(BankAccount.id == deal.bank_account_id).first()
            _create_exception(
                db, tenant_id, TEST_TB008, TEST_TB008_NAME,
                account.entity_name if account else "",
                account.account_number if account else "",
                deal.deal_number, deal.deal_amount,
                deal.flag_reason,
                RiskRating.HIGH if deal.rate_deviation_pct and deal.rate_deviation_pct > 3 else RiskRating.MEDIUM,
            )

    risk_score = _compute_risk_score(flagged_count, max(len(deals), 1), 0.6)
    db.commit()

    return {
        "test_id": TEST_TB008,
        "test_name": TEST_TB008_NAME,
        "total_deals": len(deals),
        "flagged_count": flagged_count,
        "risk_score": risk_score,
    }


# ══════════════════════════════════════════════════════════════════════
# TEST TB-009: Bank Guarantee & LC Register
# ══════════════════════════════════════════════════════════════════════

TEST_TB009 = "TB-009"
TEST_TB009_NAME = "Bank Guarantee & LC Register"


def run_tb009(db: Session, tenant_id: int, as_of_date: date | None = None) -> dict:
    """Track BG/LC issuance, limits, expiry, and renewal/closure status.

    Assumptions:
      - expiry_warning_days default 30 (flag BG/LCs expiring within N days)
      - high_utilization_pct default 80% (flag high utilization)
    """
    cutoff = as_of_date or date.today()
    expiry_warning = int(_get_threshold_float(db, tenant_id, TEST_TB009, "expiry_warning_days", 30))
    utilization_threshold = _get_threshold_float(db, tenant_id, TEST_TB009, "high_utilization_pct", 80.0)

    bgs = (
        db.query(BankGuaranteeLC)
        .filter(BankGuaranteeLC.tenant_id == tenant_id)
        .all()
    )

    flagged_count = 0
    for bg in bgs:
        flags = []

        if bg.status == "active":
            days_to_expiry = (bg.expiry_date - cutoff).days

            if days_to_expiry <= 0:
                flags.append(f"BG/LC expired {abs(days_to_expiry)} days ago — status should be updated")
            elif days_to_expiry <= expiry_warning:
                flags.append(f"BG/LC expires in {days_to_expiry} days — renewal action needed")

            if bg.utilization_pct > utilization_threshold:
                flags.append(f"High utilization: {bg.utilization_pct:.1f}%")

        bg.flagged = len(flags) > 0
        bg.flag_reason = "; ".join(flags)

        if bg.flagged:
            flagged_count += 1
            account = db.query(BankAccount).filter(BankAccount.id == bg.bank_account_id).first()
            _create_exception(
                db, tenant_id, TEST_TB009, TEST_TB009_NAME,
                account.entity_name if account else "",
                account.account_number if account else "",
                bg.bg_lc_number, bg.amount,
                bg.flag_reason,
                RiskRating.HIGH if "expired" in bg.flag_reason.lower() else RiskRating.MEDIUM,
            )

    risk_score = _compute_risk_score(flagged_count, max(len(bgs), 1), 0.5)
    db.commit()

    return {
        "test_id": TEST_TB009,
        "test_name": TEST_TB009_NAME,
        "total_bgs": len(bgs),
        "flagged_count": flagged_count,
        "risk_score": risk_score,
    }


# ══════════════════════════════════════════════════════════════════════
# TEST TB-010: Auto-Debit / Standing Instruction
# ══════════════════════════════════════════════════════════════════════

TEST_TB010 = "TB-010"
TEST_TB010_NAME = "Auto-Debit / Standing Instruction"


def run_tb010(db: Session, tenant_id: int, as_of_date: date | None = None) -> dict:
    """Validate standing instructions against approved vendor/purpose master.

    Assumptions:
      - in_vendor_master flag is populated from ERP vendor master
      - orphaned_instruction_days default 365 (flag instructions active > N days without review)
    """
    cutoff = as_of_date or date.today()
    orphan_days = int(_get_threshold_float(db, tenant_id, TEST_TB010, "orphaned_instruction_days", 365))

    instructions = (
        db.query(StandingInstruction)
        .filter(StandingInstruction.tenant_id == tenant_id)
        .all()
    )

    flagged_count = 0
    for si in instructions:
        flags = []

        if si.in_vendor_master is False:
            flags.append(f"Payee '{si.payee_name}' not found in approved vendor master")

        if si.is_active:
            days_active = (cutoff - si.start_date).days
            if days_active > orphan_days:
                flags.append(f"Instruction active for {days_active} days without re-authorization review")

            if not si.approved_by:
                flags.append("No approval recorded for this standing instruction")

        si.flagged = len(flags) > 0
        si.flag_reason = "; ".join(flags)

        if si.flagged:
            flagged_count += 1
            account = db.query(BankAccount).filter(BankAccount.id == si.bank_account_id).first()
            _create_exception(
                db, tenant_id, TEST_TB010, TEST_TB010_NAME,
                account.entity_name if account else "",
                account.account_number if account else "",
                si.mandate_id, si.max_amount,
                si.flag_reason,
                RiskRating.CRITICAL if si.in_vendor_master is False else RiskRating.MEDIUM,
            )

    risk_score = _compute_risk_score(flagged_count, max(len(instructions), 1), 0.7)
    db.commit()

    return {
        "test_id": TEST_TB010,
        "test_name": TEST_TB010_NAME,
        "total_instructions": len(instructions),
        "flagged_count": flagged_count,
        "risk_score": risk_score,
    }


# ══════════════════════════════════════════════════════════════════════
# TEST TB-011: Cheque & DD Controls
# ══════════════════════════════════════════════════════════════════════

TEST_TB011 = "TB-011"
TEST_TB011_NAME = "Cheque & DD Controls"


def run_tb011(db: Session, tenant_id: int, as_of_date: date | None = None) -> dict:
    """Track stale, cancelled, and unpresented cheques/DDs.

    Assumptions:
      - stale_period_days default 180 (cheques outstanding > N days are stale)
      - validity_period_days default 90 (standard cheque validity)
    """
    cutoff = as_of_date or date.today()
    stale_days = int(_get_threshold_float(db, tenant_id, TEST_TB011, "stale_period_days", 180))

    instruments = (
        db.query(Instrument)
        .filter(Instrument.tenant_id == tenant_id)
        .all()
    )

    flagged_count = 0
    for inst in instruments:
        flags = []

        if inst.status == "outstanding":
            days_outstanding = (cutoff - inst.issue_date).days
            inst.days_outstanding = days_outstanding

            if days_outstanding > stale_days:
                inst.status = InstrumentStatus.STALE
                flags.append(f"Cheque/DD outstanding for {days_outstanding} days — now stale")
            elif inst.validity_expiry and inst.validity_expiry < cutoff:
                inst.status = InstrumentStatus.STALE
                flags.append(f"Cheque/DD passed validity expiry on {inst.validity_expiry}")

        inst.flagged = len(flags) > 0
        inst.flag_reason = "; ".join(flags)

        if inst.flagged:
            flagged_count += 1
            account = db.query(BankAccount).filter(BankAccount.id == inst.bank_account_id).first()
            _create_exception(
                db, tenant_id, TEST_TB011, TEST_TB011_NAME,
                account.entity_name if account else "",
                account.account_number if account else "",
                inst.instrument_number, inst.amount,
                inst.flag_reason,
                RiskRating.MEDIUM,
            )

    risk_score = _compute_risk_score(flagged_count, max(len(instruments), 1), 0.4)
    db.commit()

    return {
        "test_id": TEST_TB011,
        "test_name": TEST_TB011_NAME,
        "total_instruments": len(instruments),
        "flagged_count": flagged_count,
        "risk_score": risk_score,
    }


# ══════════════════════════════════════════════════════════════════════
# TEST TB-012: Inter-Bank Transfer Review
# ══════════════════════════════════════════════════════════════════════

TEST_TB012 = "TB-012"
TEST_TB012_NAME = "Inter-Bank Transfer Review"


def run_tb012(db: Session, tenant_id: int, as_of_date: date | None = None) -> dict:
    """Validate purpose, approval trail, and business rationale for inter-account transfers.

    Assumptions:
      - All transfers require documented approval and rationale
      - amount_threshold default 500000 (flag large transfers for extra scrutiny)
    """
    amount_threshold = _get_threshold_float(db, tenant_id, TEST_TB012, "amount_threshold", 500000)

    transfers = (
        db.query(InterBankTransfer)
        .filter(InterBankTransfer.tenant_id == tenant_id)
        .all()
    )

    flagged_count = 0
    for t in transfers:
        flags = []

        if not t.approved_by:
            flags.append("No approval recorded")
            t.has_approval = False
        else:
            t.has_approval = True

        if not t.purpose or len(t.purpose.strip()) < 5:
            flags.append("Missing or insufficient purpose documentation")

        if not t.rationale or len(t.rationale.strip()) < 5:
            flags.append("Missing or insufficient business rationale")

        if t.amount > amount_threshold:
            flags.append(f"Large transfer: {t.amount:,.2f} exceeds threshold {amount_threshold:,.2f}")

        t.flagged = len(flags) > 0
        t.flag_reason = "; ".join(flags)

        if t.flagged:
            flagged_count += 1
            from_acct = db.query(BankAccount).filter(BankAccount.id == t.from_account_id).first()
            _create_exception(
                db, tenant_id, TEST_TB012, TEST_TB012_NAME,
                from_acct.entity_name if from_acct else "",
                from_acct.account_number if from_acct else "",
                f"IBT-{t.id}", t.amount,
                t.flag_reason,
                RiskRating.HIGH if not t.has_approval else RiskRating.MEDIUM,
            )

    risk_score = _compute_risk_score(flagged_count, max(len(transfers), 1), 0.6)
    db.commit()

    return {
        "test_id": TEST_TB012,
        "test_name": TEST_TB012_NAME,
        "total_transfers": len(transfers),
        "flagged_count": flagged_count,
        "risk_score": risk_score,
    }


# ══════════════════════════════════════════════════════════════════════
# TEST TB-013: Banking Fee Benchmarking
# ══════════════════════════════════════════════════════════════════════

TEST_TB013 = "TB-013"
TEST_TB013_NAME = "Banking Fee Benchmarking"


def run_tb013(db: Session, tenant_id: int, as_of_date: date | None = None) -> dict:
    """Compare charges/fees across banking relationships to benchmark competitiveness.

    Assumptions:
      - BenchmarkRate records exist for each fee_type
      - variance_flag_threshold default 15% (flag fees N% above benchmark)
    """
    variance_threshold = _get_threshold_float(db, tenant_id, TEST_TB013, "variance_flag_threshold", 15.0)

    # Get all bank charges grouped by fee_type and bank
    charges = (
        db.query(BankCharge)
        .filter(BankCharge.tenant_id == tenant_id)
        .all()
    )

    benchmarks = (
        db.query(BenchmarkRate)
        .filter(BenchmarkRate.tenant_id == tenant_id)
        .all()
    )

    benchmark_map = {}
    for b in benchmarks:
        benchmark_map[b.fee_type] = b.benchmark_rate

    comparisons = []
    flagged_count = 0

    # Group charges by (account, fee_type)
    charge_groups = {}
    for c in charges:
        key = (c.bank_account_id, c.charge_type)
        if key not in charge_groups:
            charge_groups[key] = []
        charge_groups[key].append(c)

    for (acct_id, fee_type), group_charges in charge_groups.items():
        avg_charged = sum(c.amount for c in group_charges) / len(group_charges)
        benchmark = benchmark_map.get(fee_type, 0)

        if benchmark > 0:
            variance_pct = ((avg_charged - benchmark) / benchmark) * 100
        else:
            variance_pct = 0

        flagged = variance_pct > variance_threshold

        comp = BankFeeComparison(
            tenant_id=tenant_id,
            bank_account_id=acct_id,
            fee_type=fee_type,
            charged_rate=avg_charged,
            benchmark_rate=benchmark,
            variance_pct=variance_pct,
            annual_impact=variance_pct * 12,  # annualized
            flagged=flagged,
            flag_reason=f"Fee {variance_pct:.1f}% above benchmark" if flagged else "",
        )
        db.add(comp)
        comparisons.append(comp)

        if flagged:
            flagged_count += 1
            account = db.query(BankAccount).filter(BankAccount.id == acct_id).first()
            _create_exception(
                db, tenant_id, TEST_TB013, TEST_TB013_NAME,
                account.entity_name if account else "",
                account.account_number if account else "",
                f"FEE-{fee_type}", avg_charged,
                comp.flag_reason,
                RiskRating.MEDIUM if variance_pct < 30 else RiskRating.HIGH,
            )

    risk_score = _compute_risk_score(flagged_count, max(len(comparisons), 1), 0.4)
    db.commit()

    return {
        "test_id": TEST_TB013,
        "test_name": TEST_TB013_NAME,
        "fee_types_compared": len(comparisons),
        "flagged_count": flagged_count,
        "risk_score": risk_score,
    }


# ══════════════════════════════════════════════════════════════════════
# TEST TB-014: Positive-Pay & Fraud Controls
# ══════════════════════════════════════════════════════════════════════

TEST_TB014 = "TB-014"
TEST_TB014_NAME = "Positive-Pay & Fraud Controls"


def run_tb014(db: Session, tenant_id: int, as_of_date: date | None = None) -> dict:
    """Verify positive-pay instructions are registered and matched correctly.

    Assumptions:
      - PositivePayInstruction records exist for issued cheques
      - Mismatched payee or amount triggers fraud alert
    """
    instructions = (
        db.query(PositivePayInstruction)
        .filter(PositivePayInstruction.tenant_id == tenant_id)
        .all()
    )

    flagged_count = 0
    for pp in instructions:
        flags = []

        if pp.match_status == "mismatched":
            flags.append(
                f"Positive-pay mismatch: registered payee '{pp.payee}' / amount {pp.amount:,.2f} "
                f"vs presented payee '{pp.presented_payee}' / amount {pp.presented_amount or 0:,.2f}"
            )

        if pp.match_status == "pending" and pp.registered_date:
            days_pending = (date.today() - pp.registered_date).days
            if days_pending > 30:
                flags.append(f"Positive-pay instruction pending match for {days_pending} days")

        pp.flagged = len(flags) > 0
        pp.flag_reason = "; ".join(flags)

        if pp.flagged:
            flagged_count += 1
            account = db.query(BankAccount).filter(BankAccount.id == pp.bank_account_id).first()
            _create_exception(
                db, tenant_id, TEST_TB014, TEST_TB014_NAME,
                account.entity_name if account else "",
                account.account_number if account else "",
                pp.instrument_number, pp.amount,
                pp.flag_reason,
                RiskRating.CRITICAL if pp.match_status == "mismatched" else RiskRating.MEDIUM,
            )

    risk_score = _compute_risk_score(flagged_count, max(len(instructions), 1), 0.8)
    db.commit()

    return {
        "test_id": TEST_TB014,
        "test_name": TEST_TB014_NAME,
        "total_instructions": len(instructions),
        "flagged_count": flagged_count,
        "risk_score": risk_score,
    }


# ══════════════════════════════════════════════════════════════════════
# TEST TB-015: Escrow & Restricted Account
# ══════════════════════════════════════════════════════════════════════

TEST_TB015 = "TB-015"
TEST_TB015_NAME = "Escrow & Restricted Account"


def run_tb015(db: Session, tenant_id: int, as_of_date: date | None = None) -> dict:
    """Monitor escrow/restricted accounts against permitted-use conditions.

    Assumptions:
      - EscrowAccount (BankAccount.is_escrow=True) has permitted_use description
      - EscrowMovement records include compliance_status
      - Any debit movement not matching permitted_use is flagged
    """
    escrow_accounts = (
        db.query(BankAccount)
        .filter(
            BankAccount.tenant_id == tenant_id,
            BankAccount.is_escrow == True,
        )
        .all()
    )

    flagged_count = 0
    for acct in escrow_accounts:
        movements = (
            db.query(EscrowMovement)
            .filter(
                EscrowMovement.tenant_id == tenant_id,
                EscrowMovement.bank_account_id == acct.id,
            )
            .all()
        )

        for mov in movements:
            if mov.compliance_status == EscrowCompliance.NON_COMPLIANT:
                mov.flagged = True
                mov.flag_reason = f"Non-compliant movement: {mov.description}. Permitted use: {acct.permitted_use}"
                flagged_count += 1

                _create_exception(
                    db, tenant_id, TEST_TB015, TEST_TB015_NAME,
                    acct.entity_name, acct.account_number,
                    mov.transaction_ref, mov.debit or mov.credit,
                    mov.flag_reason,
                    RiskRating.CRITICAL,
                )
            elif mov.debit > 0 and mov.compliance_status == EscrowCompliance.UNDER_REVIEW:
                mov.flagged = True
                mov.flag_reason = f"Debit movement under review: {mov.description}"
                flagged_count += 1

                _create_exception(
                    db, tenant_id, TEST_TB015, TEST_TB015_NAME,
                    acct.entity_name, acct.account_number,
                    mov.transaction_ref, mov.debit,
                    mov.flag_reason,
                    RiskRating.HIGH,
                )

    risk_score = _compute_risk_score(flagged_count, max(
        sum(1 for a in escrow_accounts for _ in [0]), 1
    ), 0.9)
    db.commit()

    return {
        "test_id": TEST_TB015,
        "test_name": TEST_TB015_NAME,
        "escrow_accounts": len(escrow_accounts),
        "flagged_count": flagged_count,
        "risk_score": risk_score,
    }


# ══════════════════════════════════════════════════════════════════════
# Master test runner
# ══════════════════════════════════════════════════════════════════════

TEST_REGISTRY = {
    "TB-001": (TEST_TB001_NAME, run_tb001),
    "TB-002": (TEST_TB002_NAME, run_tb002),
    "TB-003": (TEST_TB003_NAME, run_tb003),
    "TB-004": (TEST_TB004_NAME, run_tb004),
    "TB-005": (TEST_TB005_NAME, run_tb005),
    "TB-006": (TEST_TB006_NAME, run_tb006),
    "TB-007": (TEST_TB007_NAME, run_tb007),
    "TB-008": (TEST_TB008_NAME, run_tb008),
    "TB-009": (TEST_TB009_NAME, run_tb009),
    "TB-010": (TEST_TB010_NAME, run_tb010),
    "TB-011": (TEST_TB011_NAME, run_tb011),
    "TB-012": (TEST_TB012_NAME, run_tb012),
    "TB-013": (TEST_TB013_NAME, run_tb013),
    "TB-014": (TEST_TB014_NAME, run_tb014),
    "TB-015": (TEST_TB015_NAME, run_tb015),
}


def run_test(db: Session, tenant_id: int, test_id: str, as_of_date: date | None = None) -> dict:
    """Run a single signature test by ID and persist results."""
    if test_id not in TEST_REGISTRY:
        raise ValueError(f"Unknown test ID: {test_id}. Valid IDs: {list(TEST_REGISTRY.keys())}")

    test_name, test_fn = TEST_REGISTRY[test_id]
    result = test_fn(db, tenant_id, as_of_date)

    # Persist test result
    risk_score = result.get("risk_score", 0)
    exceptions_count = result.get("flagged_count", 0)
    total_items = result.get("total_items", result.get("total_charges", result.get("total_approvals",
        result.get("total_deals", result.get("total_bgs", result.get("total_instructions",
        result.get("total_instruments", result.get("total_transfers", result.get("positions_reviewed",
        result.get("accounts_reviewed", result.get("fee_types_compared",
        result.get("clusters_found", result.get("escrow_accounts", 0)))))))))))))

    status = TestRunStatus.PASS
    if risk_score > 70:
        status = TestRunStatus.FAIL
    elif risk_score > 40:
        status = TestRunStatus.WARNING

    tr = TestResult(
        tenant_id=tenant_id,
        test_id=test_id,
        test_name=test_name,
        execution_date=date.today(),
        total_items_reviewed=total_items,
        exceptions_count=exceptions_count,
        risk_score=risk_score,
        status=status,
    )
    db.add(tr)
    db.commit()

    result["status"] = status.value
    return result


def run_all_tests(db: Session, tenant_id: int, as_of_date: date | None = None) -> list[dict]:
    """Run all 15 signature tests and return results."""
    results = []
    for test_id in TEST_REGISTRY:
        try:
            result = run_test(db, tenant_id, test_id, as_of_date)
            results.append(result)
        except Exception as e:
            results.append({
                "test_id": test_id,
                "error": str(e),
                "risk_score": 0,
            })
    return results
