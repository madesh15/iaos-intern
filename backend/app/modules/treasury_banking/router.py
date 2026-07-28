"""Treasury & Banking API. Mounted at /api/modules/treasury_banking.

Every route is tenant-isolated via `tenant_scoped()` + `CurrentUser`.
"""
from datetime import date, datetime

from fastapi import APIRouter, HTTPException, Query

from app.api.deps import CurrentUser, DbSession
from app.core.tenancy import tenant_scoped

from .engine import TEST_REGISTRY, run_all_tests, run_test
from .models import (
    AuthorizedSignatory,
    BankAccount,
    BankCharge,
    BankFeeComparison,
    BankGuaranteeLC,
    BankStatementLine,
    BenchmarkRate,
    BookLedgerEntry,
    CashPosition,
    EscrowMovement,
    FixedDeposit,
    FxDeal,
    IdleBalanceAlert,
    Instrument,
    InterBankTransfer,
    PositivePayInstruction,
    ReconciliationItem,
    RoundTrippingCluster,
    RoundTrippingLink,
    SanctionLetter,
    StandingInstruction,
    SweepConfig,
    TestException,
    TestResult,
    TestRuleConfig,
    TransactionApproval,
)
from .schemas import (
    BankAccountCreate,
    BankAccountOut,
    BankChargeCreate,
    BankChargeOut,
    BankFeeComparisonOut,
    BankGuaranteeLCCreate,
    BankGuaranteeLCOut,
    BankStatementLineCreate,
    BankStatementLineOut,
    BenchmarkRateCreate,
    BenchmarkRateOut,
    BookLedgerEntryCreate,
    BookLedgerEntryOut,
    CashPositionCreate,
    CashPositionOut,
    EscrowMovementCreate,
    EscrowMovementOut,
    ExceptionOut,
    ExceptionUpdate,
    FixedDepositCreate,
    FixedDepositOut,
    FxDealCreate,
    FxDealOut,
    IdleBalanceAlertOut,
    InstrumentCreate,
    InstrumentOut,
    InterBankTransferCreate,
    InterBankTransferOut,
    ModuleDashboard,
    PositivePayInstructionCreate,
    PositivePayInstructionOut,
    ReconciliationItemOut,
    ReconciliationSummary,
    RoundTrippingClusterOut,
    SanctionLetterCreate,
    SanctionLetterOut,
    SignatoryCreate,
    SignatoryOut,
    StandingInstructionCreate,
    StandingInstructionOut,
    SweepConfigCreate,
    SweepConfigOut,
    TestResultOut,
    TestRuleConfigCreate,
    TestRuleConfigOut,
    TestRuleConfigUpdate,
    TransactionApprovalCreate,
    TransactionApprovalOut,
    RunTestRequest,
)

# MANIFEST powers the dashboard tile + navigation on the frontend.
MANIFEST = {
    "name": "treasury_banking",
    "title": "Treasury & Banking",
    "description": "Bank reconciliation, round-tripping, charge recomputation, signatory controls, and more.",
    "icon": "building",
    "group": "Treasury, Assets & Capital",
    "industry": "",
    "version": "1.0.0",
    "owner": "unassigned",
}

router = APIRouter()


# ══════════════════════════════════════════════════════════════════════
# Dashboard
# ══════════════════════════════════════════════════════════════════════

@router.get("/dashboard", response_model=ModuleDashboard)
def get_dashboard(current_user: CurrentUser, db: DbSession):
    tid = current_user.tenant_id

    total_accounts = db.query(BankAccount).filter(BankAccount.tenant_id == tid).count()
    open_exceptions = db.query(TestException).filter(
        TestException.tenant_id == tid, TestException.status == "open"
    ).count()
    resolved_exceptions = db.query(TestException).filter(
        TestException.tenant_id == tid, TestException.status == "resolved"
    ).count()

    # Test coverage: how many of the 15 tests have been run
    tests_run = db.query(TestResult.test_id).filter(
        TestResult.tenant_id == tid
    ).distinct().count()
    coverage_pct = (tests_run / 15) * 100

    # Overall risk score: average of latest test risk scores
    latest_results = (
        db.query(TestResult)
        .filter(TestResult.tenant_id == tid)
        .order_by(TestResult.execution_date.desc())
        .all()
    )
    seen_tests = set()
    risk_scores = []
    risk_by_test = []
    for r in latest_results:
        if r.test_id not in seen_tests:
            seen_tests.add(r.test_id)
            risk_scores.append(r.risk_score)
            risk_by_test.append({
                "test_id": r.test_id,
                "test_name": r.test_name,
                "risk_score": r.risk_score,
                "exceptions": r.exceptions_count,
                "status": r.status,
            })

    overall_risk = sum(risk_scores) / len(risk_scores) if risk_scores else 0

    # Ageing bucket summary from reconciliation items
    ageing = {"0-30": 0, "31-60": 0, "61-90": 0, "90+": 0}
    recon_items = db.query(ReconciliationItem).filter(ReconciliationItem.tenant_id == tid).all()
    for item in recon_items:
        bucket = item.ageing_bucket.value if hasattr(item.ageing_bucket, 'value') else str(item.ageing_bucket)
        ageing[bucket] = ageing.get(bucket, 0) + 1

    # Top exceptions
    top_excs = (
        db.query(TestException)
        .filter(TestException.tenant_id == tid, TestException.status == "open")
        .order_by(
            TestException.risk_rating.desc(),
            TestException.amount.desc(),
        )
        .limit(10)
        .all()
    )

    return ModuleDashboard(
        total_bank_accounts=total_accounts,
        total_exceptions_open=open_exceptions,
        total_exceptions_resolved=resolved_exceptions,
        test_coverage_pct=round(coverage_pct, 1),
        overall_risk_score=round(overall_risk, 1),
        risk_by_test=risk_by_test,
        ageing_bucket_summary=ageing,
        top_exceptions=[ExceptionOut.model_validate(e) for e in top_excs],
    )


# ══════════════════════════════════════════════════════════════════════
# Test Execution
# ══════════════════════════════════════════════════════════════════════

@router.post("/tests/run")
def run_signature_test(body: RunTestRequest, current_user: CurrentUser, db: DbSession):
    try:
        result = run_test(db, current_user.tenant_id, body.test_id, body.as_of_date)
        return result
    except ValueError as e:
        raise HTTPException(400, str(e))


@router.post("/tests/run-all")
def run_all_signature_tests(current_user: CurrentUser, db: DbSession):
    results = run_all_tests(db, current_user.tenant_id)
    return {"results": results}


@router.get("/tests/registry")
def get_test_registry():
    return [
        {"test_id": tid, "test_name": name}
        for tid, (name, _) in TEST_REGISTRY.items()
    ]


@router.get("/tests/results", response_model=list[TestResultOut])
def list_test_results(current_user: CurrentUser, db: DbSession):
    q = tenant_scoped(db.query(TestResult), current_user)
    return [TestResultOut.model_validate(r) for r in q.order_by(TestResult.execution_date.desc()).all()]


# ══════════════════════════════════════════════════════════════════════
# Bank Accounts
# ══════════════════════════════════════════════════════════════════════

@router.get("/accounts", response_model=list[BankAccountOut])
def list_accounts(current_user: CurrentUser, db: DbSession):
    q = tenant_scoped(db.query(BankAccount), current_user)
    return [BankAccountOut.model_validate(a) for a in q.order_by(BankAccount.id).all()]


@router.post("/accounts", response_model=BankAccountOut, status_code=201)
def create_account(body: BankAccountCreate, current_user: CurrentUser, db: DbSession):
    acct = BankAccount(**body.model_dump(), tenant_id=current_user.tenant_id)
    db.add(acct)
    db.commit()
    db.refresh(acct)
    return BankAccountOut.model_validate(acct)


@router.delete("/accounts/{account_id}", status_code=204)
def delete_account(account_id: int, current_user: CurrentUser, db: DbSession):
    acct = tenant_scoped(
        db.query(BankAccount).filter(BankAccount.id == account_id), current_user
    ).first()
    if not acct:
        raise HTTPException(404, "Account not found")
    db.delete(acct)
    db.commit()


# ══════════════════════════════════════════════════════════════════════
# Bank Statement Lines
# ══════════════════════════════════════════════════════════════════════

@router.get("/statement-lines", response_model=list[BankStatementLineOut])
def list_statement_lines(
    current_user: CurrentUser,
    db: DbSession,
    bank_account_id: int | None = Query(None),
):
    q = tenant_scoped(db.query(BankStatementLine), current_user)
    if bank_account_id is not None:
        q = q.filter(BankStatementLine.bank_account_id == bank_account_id)
    return [BankStatementLineOut.model_validate(l) for l in q.order_by(BankStatementLine.statement_date.desc()).all()]


@router.post("/statement-lines", response_model=BankStatementLineOut, status_code=201)
def create_statement_line(body: BankStatementLineCreate, current_user: CurrentUser, db: DbSession):
    line = BankStatementLine(**body.model_dump(), tenant_id=current_user.tenant_id)
    db.add(line)
    db.commit()
    db.refresh(line)
    return BankStatementLineOut.model_validate(line)


# ══════════════════════════════════════════════════════════════════════
# Book Ledger
# ══════════════════════════════════════════════════════════════════════

@router.get("/book-ledger", response_model=list[BookLedgerEntryOut])
def list_book_ledger(current_user: CurrentUser, db: DbSession):
    q = tenant_scoped(db.query(BookLedgerEntry), current_user)
    return [BookLedgerEntryOut.model_validate(e) for e in q.order_by(BookLedgerEntry.entry_date.desc()).all()]


@router.post("/book-ledger", response_model=BookLedgerEntryOut, status_code=201)
def create_book_ledger_entry(body: BookLedgerEntryCreate, current_user: CurrentUser, db: DbSession):
    entry = BookLedgerEntry(**body.model_dump(), tenant_id=current_user.tenant_id)
    db.add(entry)
    db.commit()
    db.refresh(entry)
    return BookLedgerEntryOut.model_validate(entry)


# ══════════════════════════════════════════════════════════════════════
# Reconciliation Items (Test 1)
# ══════════════════════════════════════════════════════════════════════

@router.get("/reconciliation-items", response_model=list[ReconciliationItemOut])
def list_reconciliation_items(current_user: CurrentUser, db: DbSession):
    q = tenant_scoped(db.query(ReconciliationItem), current_user)
    return [ReconciliationItemOut.model_validate(i) for i in q.order_by(ReconciliationItem.outstanding_days.desc()).all()]


@router.get("/reconciliation-summary", response_model=ReconciliationSummary)
def get_reconciliation_summary(current_user: CurrentUser, db: DbSession):
    q = tenant_scoped(db.query(ReconciliationItem), current_user)
    items = q.all()
    total = len(items)
    total_amount = sum(i.amount for i in items)

    def _bucket(b):
        filtered = [i for i in items if (i.ageing_bucket.value if hasattr(i.ageing_bucket, 'value') else str(i.ageing_bucket)) == b]
        return {"count": len(filtered), "amount": sum(i.amount for i in filtered)}

    flagged = sum(1 for i in items if i.flagged)

    # Compute risk score
    import math
    b30 = _bucket("0-30")
    b60 = _bucket("31-60")
    b90 = _bucket("61-90")
    bp90 = _bucket("90+")
    if total > 0:
        weighted = (b30["count"]*0.25 + b60["count"]*0.5 + b90["count"]*0.75 + bp90["count"]*1.0)
        risk = (flagged / total * 60) + (weighted / total * 40)
    else:
        risk = 0

    return ReconciliationSummary(
        total_items=total,
        total_amount=total_amount,
        bucket_0_30=b30,
        bucket_31_60=b60,
        bucket_61_90=b90,
        bucket_90_plus=bp90,
        flagged_count=flagged,
        risk_score=round(risk, 1),
    )


# ══════════════════════════════════════════════════════════════════════
# Round-Tripping (Test 2)
# ══════════════════════════════════════════════════════════════════════

@router.get("/roundtrip-clusters", response_model=list[RoundTrippingClusterOut])
def list_roundtrip_clusters(current_user: CurrentUser, db: DbSession):
    q = tenant_scoped(db.query(RoundTrippingCluster), current_user)
    clusters = q.order_by(RoundTrippingCluster.detected_at.desc()).all()
    result = []
    for c in clusters:
        out = RoundTrippingClusterOut.model_validate(c)
        links = db.query(RoundTrippingLink).filter(RoundTrippingLink.cluster_id == c.id).all()
        out.links = [RoundTrippingLinkOut.model_validate(l) for l in links]
        result.append(out)
    return result


# ══════════════════════════════════════════════════════════════════════
# Bank Charges (Test 3)
# ══════════════════════════════════════════════════════════════════════

@router.get("/bank-charges", response_model=list[BankChargeOut])
def list_bank_charges(current_user: CurrentUser, db: DbSession):
    q = tenant_scoped(db.query(BankCharge), current_user)
    return [BankChargeOut.model_validate(c) for c in q.order_by(BankCharge.charge_date.desc()).all()]


@router.post("/bank-charges", response_model=BankChargeOut, status_code=201)
def create_bank_charge(body: BankChargeCreate, current_user: CurrentUser, db: DbSession):
    charge = BankCharge(**body.model_dump(), tenant_id=current_user.tenant_id)
    db.add(charge)
    db.commit()
    db.refresh(charge)
    return BankChargeOut.model_validate(charge)


@router.get("/sanction-letters", response_model=list[SanctionLetterOut])
def list_sanction_letters(current_user: CurrentUser, db: DbSession):
    q = tenant_scoped(db.query(SanctionLetter), current_user)
    return [SanctionLetterOut.model_validate(s) for s in q.all()]


@router.post("/sanction-letters", response_model=SanctionLetterOut, status_code=201)
def create_sanction_letter(body: SanctionLetterCreate, current_user: CurrentUser, db: DbSession):
    letter = SanctionLetter(**body.model_dump(), tenant_id=current_user.tenant_id)
    db.add(letter)
    db.commit()
    db.refresh(letter)
    return SanctionLetterOut.model_validate(letter)


# ══════════════════════════════════════════════════════════════════════
# Idle Balance & Sweep (Test 4)
# ══════════════════════════════════════════════════════════════════════

@router.get("/sweep-configs", response_model=list[SweepConfigOut])
def list_sweep_configs(current_user: CurrentUser, db: DbSession):
    q = tenant_scoped(db.query(SweepConfig), current_user)
    return [SweepConfigOut.model_validate(s) for s in q.all()]


@router.post("/sweep-configs", response_model=SweepConfigOut, status_code=201)
def create_sweep_config(body: SweepConfigCreate, current_user: CurrentUser, db: DbSession):
    config = SweepConfig(**body.model_dump(), tenant_id=current_user.tenant_id)
    db.add(config)
    db.commit()
    db.refresh(config)
    return SweepConfigOut.model_validate(config)


@router.get("/idle-balance-alerts", response_model=list[IdleBalanceAlertOut])
def list_idle_balance_alerts(current_user: CurrentUser, db: DbSession):
    q = tenant_scoped(db.query(IdleBalanceAlert), current_user)
    return [IdleBalanceAlertOut.model_validate(a) for a in q.order_by(IdleBalanceAlert.balance.desc()).all()]


# ══════════════════════════════════════════════════════════════════════
# Signatories (Test 5)
# ══════════════════════════════════════════════════════════════════════

@router.get("/signatories", response_model=list[SignatoryOut])
def list_signatories(current_user: CurrentUser, db: DbSession):
    q = tenant_scoped(db.query(AuthorizedSignatory), current_user)
    return [SignatoryOut.model_validate(s) for s in q.all()]


@router.post("/signatories", response_model=SignatoryOut, status_code=201)
def create_signatory(body: SignatoryCreate, current_user: CurrentUser, db: DbSession):
    sig = AuthorizedSignatory(**body.model_dump(), tenant_id=current_user.tenant_id)
    db.add(sig)
    db.commit()
    db.refresh(sig)
    return SignatoryOut.model_validate(sig)


@router.get("/transaction-approvals", response_model=list[TransactionApprovalOut])
def list_transaction_approvals(current_user: CurrentUser, db: DbSession):
    q = tenant_scoped(db.query(TransactionApproval), current_user)
    return [TransactionApprovalOut.model_validate(a) for a in q.all()]


@router.post("/transaction-approvals", response_model=TransactionApprovalOut, status_code=201)
def create_transaction_approval(body: TransactionApprovalCreate, current_user: CurrentUser, db: DbSession):
    approval = TransactionApproval(**body.model_dump(), tenant_id=current_user.tenant_id)
    db.add(approval)
    db.commit()
    db.refresh(approval)
    return TransactionApprovalOut.model_validate(approval)


# ══════════════════════════════════════════════════════════════════════
# Cash Position (Test 6)
# ══════════════════════════════════════════════════════════════════════

@router.get("/cash-positions", response_model=list[CashPositionOut])
def list_cash_positions(current_user: CurrentUser, db: DbSession):
    q = tenant_scoped(db.query(CashPosition), current_user)
    return [CashPositionOut.model_validate(p) for p in q.order_by(CashPosition.position_date.desc()).all()]


@router.post("/cash-positions", response_model=CashPositionOut, status_code=201)
def create_cash_position(body: CashPositionCreate, current_user: CurrentUser, db: DbSession):
    pos = CashPosition(**body.model_dump(), tenant_id=current_user.tenant_id)
    db.add(pos)
    db.commit()
    db.refresh(pos)
    return CashPositionOut.model_validate(pos)


# ══════════════════════════════════════════════════════════════════════
# Fixed Deposits (Test 7)
# ══════════════════════════════════════════════════════════════════════

@router.get("/fixed-deposits", response_model=list[FixedDepositOut])
def list_fixed_deposits(current_user: CurrentUser, db: DbSession):
    q = tenant_scoped(db.query(FixedDeposit), current_user)
    return [FixedDepositOut.model_validate(fd) for fd in q.all()]


@router.post("/fixed-deposits", response_model=FixedDepositOut, status_code=201)
def create_fixed_deposit(body: FixedDepositCreate, current_user: CurrentUser, db: DbSession):
    fd = FixedDeposit(**body.model_dump(), tenant_id=current_user.tenant_id)
    db.add(fd)
    db.commit()
    db.refresh(fd)
    return FixedDepositOut.model_validate(fd)


# ══════════════════════════════════════════════════════════════════════
# FX Deals (Test 8)
# ══════════════════════════════════════════════════════════════════════

@router.get("/fx-deals", response_model=list[FxDealOut])
def list_fx_deals(current_user: CurrentUser, db: DbSession):
    q = tenant_scoped(db.query(FxDeal), current_user)
    return [FxDealOut.model_validate(d) for d in q.order_by(FxDeal.deal_date.desc()).all()]


@router.post("/fx-deals", response_model=FxDealOut, status_code=201)
def create_fx_deal(body: FxDealCreate, current_user: CurrentUser, db: DbSession):
    deal = FxDeal(**body.model_dump(), tenant_id=current_user.tenant_id)
    db.add(deal)
    db.commit()
    db.refresh(deal)
    return FxDealOut.model_validate(deal)


# ══════════════════════════════════════════════════════════════════════
# BG / LC (Test 9)
# ══════════════════════════════════════════════════════════════════════

@router.get("/bg-lc", response_model=list[BankGuaranteeLCOut])
def list_bg_lc(current_user: CurrentUser, db: DbSession):
    q = tenant_scoped(db.query(BankGuaranteeLC), current_user)
    return [BankGuaranteeLCOut.model_validate(bg) for bg in q.all()]


@router.post("/bg-lc", response_model=BankGuaranteeLCOut, status_code=201)
def create_bg_lc(body: BankGuaranteeLCCreate, current_user: CurrentUser, db: DbSession):
    bg = BankGuaranteeLC(**body.model_dump(), tenant_id=current_user.tenant_id)
    db.add(bg)
    db.commit()
    db.refresh(bg)
    return BankGuaranteeLCOut.model_validate(bg)


# ══════════════════════════════════════════════════════════════════════
# Standing Instructions (Test 10)
# ══════════════════════════════════════════════════════════════════════

@router.get("/standing-instructions", response_model=list[StandingInstructionOut])
def list_standing_instructions(current_user: CurrentUser, db: DbSession):
    q = tenant_scoped(db.query(StandingInstruction), current_user)
    return [StandingInstructionOut.model_validate(si) for si in q.all()]


@router.post("/standing-instructions", response_model=StandingInstructionOut, status_code=201)
def create_standing_instruction(body: StandingInstructionCreate, current_user: CurrentUser, db: DbSession):
    si = StandingInstruction(**body.model_dump(), tenant_id=current_user.tenant_id)
    db.add(si)
    db.commit()
    db.refresh(si)
    return StandingInstructionOut.model_validate(si)


# ══════════════════════════════════════════════════════════════════════
# Instruments / Cheques (Test 11)
# ══════════════════════════════════════════════════════════════════════

@router.get("/instruments", response_model=list[InstrumentOut])
def list_instruments(current_user: CurrentUser, db: DbSession):
    q = tenant_scoped(db.query(Instrument), current_user)
    return [InstrumentOut.model_validate(i) for i in q.all()]


@router.post("/instruments", response_model=InstrumentOut, status_code=201)
def create_instrument(body: InstrumentCreate, current_user: CurrentUser, db: DbSession):
    inst = Instrument(**body.model_dump(), tenant_id=current_user.tenant_id)
    db.add(inst)
    db.commit()
    db.refresh(inst)
    return InstrumentOut.model_validate(inst)


# ══════════════════════════════════════════════════════════════════════
# Inter-Bank Transfers (Test 12)
# ══════════════════════════════════════════════════════════════════════

@router.get("/inter-bank-transfers", response_model=list[InterBankTransferOut])
def list_inter_bank_transfers(current_user: CurrentUser, db: DbSession):
    q = tenant_scoped(db.query(InterBankTransfer), current_user)
    return [InterBankTransferOut.model_validate(t) for t in q.all()]


@router.post("/inter-bank-transfers", response_model=InterBankTransferOut, status_code=201)
def create_inter_bank_transfer(body: InterBankTransferCreate, current_user: CurrentUser, db: DbSession):
    transfer = InterBankTransfer(**body.model_dump(), tenant_id=current_user.tenant_id)
    db.add(transfer)
    db.commit()
    db.refresh(transfer)
    return InterBankTransferOut.model_validate(transfer)


# ══════════════════════════════════════════════════════════════════════
# Fee Benchmarking (Test 13)
# ══════════════════════════════════════════════════════════════════════

@router.get("/benchmark-rates", response_model=list[BenchmarkRateOut])
def list_benchmark_rates(current_user: CurrentUser, db: DbSession):
    q = tenant_scoped(db.query(BenchmarkRate), current_user)
    return [BenchmarkRateOut.model_validate(b) for b in q.all()]


@router.post("/benchmark-rates", response_model=BenchmarkRateOut, status_code=201)
def create_benchmark_rate(body: BenchmarkRateCreate, current_user: CurrentUser, db: DbSession):
    rate = BenchmarkRate(**body.model_dump(), tenant_id=current_user.tenant_id)
    db.add(rate)
    db.commit()
    db.refresh(rate)
    return BenchmarkRateOut.model_validate(rate)


@router.get("/fee-comparisons", response_model=list[BankFeeComparisonOut])
def list_fee_comparisons(current_user: CurrentUser, db: DbSession):
    q = tenant_scoped(db.query(BankFeeComparison), current_user)
    return [BankFeeComparisonOut.model_validate(c) for c in q.all()]


# ══════════════════════════════════════════════════════════════════════
# Positive Pay (Test 14)
# ══════════════════════════════════════════════════════════════════════

@router.get("/positive-pay", response_model=list[PositivePayInstructionOut])
def list_positive_pay(current_user: CurrentUser, db: DbSession):
    q = tenant_scoped(db.query(PositivePayInstruction), current_user)
    return [PositivePayInstructionOut.model_validate(p) for p in q.all()]


@router.post("/positive-pay", response_model=PositivePayInstructionOut, status_code=201)
def create_positive_pay(body: PositivePayInstructionCreate, current_user: CurrentUser, db: DbSession):
    pp = PositivePayInstruction(**body.model_dump(), tenant_id=current_user.tenant_id)
    db.add(pp)
    db.commit()
    db.refresh(pp)
    return PositivePayInstructionOut.model_validate(pp)


# ══════════════════════════════════════════════════════════════════════
# Escrow Movements (Test 15)
# ══════════════════════════════════════════════════════════════════════

@router.get("/escrow-movements", response_model=list[EscrowMovementOut])
def list_escrow_movements(current_user: CurrentUser, db: DbSession):
    q = tenant_scoped(db.query(EscrowMovement), current_user)
    return [EscrowMovementOut.model_validate(m) for m in q.all()]


@router.post("/escrow-movements", response_model=EscrowMovementOut, status_code=201)
def create_escrow_movement(body: EscrowMovementCreate, current_user: CurrentUser, db: DbSession):
    mov = EscrowMovement(**body.model_dump(), tenant_id=current_user.tenant_id)
    db.add(mov)
    db.commit()
    db.refresh(mov)
    return EscrowMovementOut.model_validate(mov)


# ══════════════════════════════════════════════════════════════════════
# Exceptions (Shell #22 integration)
# ══════════════════════════════════════════════════════════════════════

@router.get("/exceptions", response_model=list[ExceptionOut])
def list_exceptions(
    current_user: CurrentUser,
    db: DbSession,
    test_id: str | None = Query(None),
    status: str | None = Query(None),
):
    q = tenant_scoped(db.query(TestException), current_user)
    if test_id:
        q = q.filter(TestException.test_id == test_id)
    if status:
        q = q.filter(TestException.status == status)
    return [ExceptionOut.model_validate(e) for e in q.order_by(TestException.date_flagged.desc()).all()]


@router.patch("/exceptions/{exception_id}", response_model=ExceptionOut)
def update_exception(exception_id: int, body: ExceptionUpdate, current_user: CurrentUser, db: DbSession):
    exc = tenant_scoped(
        db.query(TestException).filter(TestException.id == exception_id), current_user
    ).first()
    if not exc:
        raise HTTPException(404, "Exception not found")
    update_data = body.model_dump(exclude_unset=True)
    for k, v in update_data.items():
        setattr(exc, k, v)
    db.commit()
    db.refresh(exc)
    return ExceptionOut.model_validate(exc)


# ══════════════════════════════════════════════════════════════════════
# Test Rule Configuration (Shell #19 integration)
# ══════════════════════════════════════════════════════════════════════

@router.get("/test-rules", response_model=list[TestRuleConfigOut])
def list_test_rules(
    current_user: CurrentUser,
    db: DbSession,
    test_id: str | None = Query(None),
):
    q = tenant_scoped(db.query(TestRuleConfig), current_user)
    if test_id:
        q = q.filter(TestRuleConfig.test_id == test_id)
    return [TestRuleConfigOut.model_validate(r) for r in q.all()]


@router.post("/test-rules", response_model=TestRuleConfigOut, status_code=201)
def create_test_rule(body: TestRuleConfigCreate, current_user: CurrentUser, db: DbSession):
    rule = TestRuleConfig(
        **body.model_dump(),
        tenant_id=current_user.tenant_id,
        last_modified=datetime.now(),
    )
    db.add(rule)
    db.commit()
    db.refresh(rule)
    return TestRuleConfigOut.model_validate(rule)


@router.patch("/test-rules/{rule_id}", response_model=TestRuleConfigOut)
def update_test_rule(rule_id: int, body: TestRuleConfigUpdate, current_user: CurrentUser, db: DbSession):
    rule = tenant_scoped(
        db.query(TestRuleConfig).filter(TestRuleConfig.id == rule_id), current_user
    ).first()
    if not rule:
        raise HTTPException(404, "Rule not found")
    rule.parameter_value = body.parameter_value
    if body.description is not None:
        rule.description = body.description
    rule.last_modified = datetime.now()
    db.commit()
    db.refresh(rule)
    return TestRuleConfigOut.model_validate(rule)
