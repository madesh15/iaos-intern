const API = "/api/modules/treasury_banking";

export interface BankAccount {
  id: number;
  account_number: string;
  account_name: string;
  bank_name: string;
  branch: string;
  ifsc_swift: string;
  account_type: string;
  currency: string;
  entity_name: string;
  authorized_signatories_count: number;
  mandate_limit: number;
  sweep_eligible: boolean;
  is_escrow: boolean;
  permitted_use: string;
  status: string;
  created_at: string;
}

export interface BankStatementLine {
  id: number;
  bank_account_id: number;
  statement_date: string;
  value_date: string;
  transaction_ref: string;
  description: string;
  narration: string;
  debit: number;
  credit: number;
  balance: number;
  category: string;
  reconciled: boolean;
  reconciled_date: string | null;
  created_at: string;
}

export interface ReconciliationItem {
  id: number;
  bank_account_id: number;
  bank_line_id: number | null;
  book_entry_id: number | null;
  amount: number;
  direction: string;
  outstanding_days: number;
  ageing_bucket: string;
  flagged: boolean;
  flag_reason: string;
  created_at: string;
}

export interface ReconciliationSummary {
  total_items: number;
  total_amount: number;
  bucket_0_30: { count: number; amount: number };
  bucket_31_60: { count: number; amount: number };
  bucket_61_90: { count: number; amount: number };
  bucket_90_plus: { count: number; amount: number };
  flagged_count: number;
  risk_score: number;
}

export interface RoundTrippingCluster {
  id: number;
  cluster_ref: string;
  detected_at: string;
  accounts_involved: string;
  total_amount: number;
  time_span_hours: number;
  risk_rating: string;
  flagged: boolean;
  links: RoundTrippingLink[];
}

export interface RoundTrippingLink {
  id: number;
  cluster_id: number;
  from_account_id: number;
  to_account_id: number;
  amount: number;
  transfer_date: string;
  transaction_ref: string;
  narration: string;
}

export interface BankCharge {
  id: number;
  bank_account_id: number;
  charge_date: string;
  charge_type: string;
  description: string;
  amount: number;
  currency: string;
  recomputed_amount: number | null;
  variance: number | null;
  variance_pct: number | null;
  flagged: boolean;
  flag_reason: string;
  created_at: string;
}

export interface SanctionLetter {
  id: number;
  bank_account_id: number;
  fee_type: string;
  contracted_rate: number;
  cap_amount: number;
  min_amount: number;
  effective_from: string;
  effective_to: string | null;
  description: string;
}

export interface IdleBalanceAlert {
  id: number;
  bank_account_id: number;
  as_of_date: string;
  balance: number;
  idle_days: number;
  expected_yield: number;
  actual_yield: number;
  yield_gap: number;
  sweep_configured: boolean;
  sweep_due: boolean;
  flagged: boolean;
  flag_reason: string;
  created_at: string;
}

export interface SweepConfig {
  id: number;
  source_account_id: number;
  target_account_id: number;
  threshold_amount: number;
  sweep_frequency: string;
  last_sweep_date: string | null;
  is_active: boolean;
}

export interface Signatory {
  id: number;
  bank_account_id: number;
  signatory_name: string;
  designation: string;
  mandate_type: string;
  effective_from: string;
  effective_to: string | null;
  is_active: boolean;
}

export interface TransactionApproval {
  id: number;
  transaction_ref: string;
  bank_account_id: number;
  amount: number;
  approver_name: string;
  initiator_name: string;
  approval_date: string;
  is_authorized: boolean | null;
  flag_reason: string;
  created_at: string;
}

export interface CashPosition {
  id: number;
  bank_account_id: number;
  position_date: string;
  opening_balance: number;
  total_receipts: number;
  total_payments: number;
  closing_balance: number;
  expected_closing: number | null;
  variance: number | null;
  flagged: boolean;
  flag_reason: string;
  created_at: string;
}

export interface FixedDeposit {
  id: number;
  bank_account_id: number;
  fd_number: string;
  principal: number;
  contracted_rate: number;
  booking_date: string;
  maturity_date: string;
  renewal_auto: boolean;
  status: string;
  premature_closure_date: string | null;
  premature_penalty: number;
  actual_rate: number | null;
  rate_variance: number | null;
  flagged: boolean;
  flag_reason: string;
  created_at: string;
}

export interface FxDeal {
  id: number;
  deal_number: string;
  bank_account_id: number;
  deal_date: string;
  value_date: string;
  buy_currency: string;
  sell_currency: string;
  deal_rate: number;
  deal_amount: number;
  counterparty: string;
  authorized_by: string;
  market_rate_at_booking: number | null;
  rate_deviation_pct: number | null;
  is_authorized: boolean | null;
  flagged: boolean;
  flag_reason: string;
  created_at: string;
}

export interface BankGuaranteeLC {
  id: number;
  bg_lc_number: string;
  bank_account_id: number;
  type: string;
  beneficiary: string;
  amount: number;
  issuance_date: string;
  expiry_date: string;
  commission_rate: number;
  status: string;
  renewal_date: string | null;
  utilization_pct: number;
  flagged: boolean;
  flag_reason: string;
  created_at: string;
}

export interface StandingInstruction {
  id: number;
  bank_account_id: number;
  mandate_id: string;
  payee_name: string;
  purpose: string;
  max_amount: number;
  frequency: string;
  start_date: string;
  end_date: string | null;
  approved_by: string;
  is_active: boolean;
  in_vendor_master: boolean | null;
  flagged: boolean;
  flag_reason: string;
  created_at: string;
}

export interface Instrument {
  id: number;
  instrument_number: string;
  type: string;
  bank_account_id: number;
  issue_date: string;
  amount: number;
  payee: string;
  status: string;
  presentation_date: string | null;
  validity_expiry: string;
  days_outstanding: number;
  flagged: boolean;
  flag_reason: string;
  created_at: string;
}

export interface InterBankTransfer {
  id: number;
  from_account_id: number;
  to_account_id: number;
  amount: number;
  transfer_date: string;
  purpose: string;
  approved_by: string;
  rationale: string;
  has_approval: boolean | null;
  flagged: boolean;
  flag_reason: string;
  created_at: string;
}

export interface BenchmarkRate {
  id: number;
  fee_type: string;
  benchmark_rate: number;
  source: string;
  currency: string;
  effective_date: string;
}

export interface BankFeeComparison {
  id: number;
  bank_account_id: number;
  fee_type: string;
  charged_rate: number;
  benchmark_rate: number;
  variance_pct: number;
  annual_impact: number;
  flagged: boolean;
  flag_reason: string;
}

export interface PositivePayInstruction {
  id: number;
  instrument_number: string;
  bank_account_id: number;
  payee: string;
  amount: number;
  registered_date: string;
  match_status: string;
  presented_amount: number | null;
  presented_payee: string;
  flagged: boolean;
  flag_reason: string;
  created_at: string;
}

export interface EscrowMovement {
  id: number;
  bank_account_id: number;
  movement_date: string;
  transaction_ref: string;
  description: string;
  debit: number;
  credit: number;
  running_balance: number;
  permitted_use: string;
  compliance_status: string;
  flagged: boolean;
  flag_reason: string;
  created_at: string;
}

export interface TestException {
  id: number;
  test_id: string;
  test_name: string;
  entity: string;
  account_number: string;
  transaction_ref: string;
  amount: number;
  exception_reason: string;
  risk_rating: string;
  date_flagged: string;
  status: string;
  assigned_to: string;
  resolution_notes: string;
  created_at: string;
}

export interface TestResult {
  id: number;
  test_id: string;
  test_name: string;
  execution_date: string;
  total_items_reviewed: number;
  exceptions_count: number;
  risk_score: number;
  status: string;
  notes: string;
  created_at: string;
}

export interface TestRuleConfig {
  id: number;
  test_id: string;
  parameter_name: string;
  parameter_value: string;
  data_type: string;
  description: string;
  last_modified: string;
}

export interface ModuleDashboard {
  total_bank_accounts: number;
  total_exceptions_open: number;
  total_exceptions_resolved: number;
  test_coverage_pct: number;
  overall_risk_score: number;
  risk_by_test: Array<{
    test_id: string;
    test_name: string;
    risk_score: number;
    exceptions: number;
    status: string;
  }>;
  ageing_bucket_summary: Record<string, number>;
  top_exceptions: TestException[];
}

export interface TestRegistryEntry {
  test_id: string;
  test_name: string;
}

export const SLUG = "treasury_banking";

export const TEST_TABS = [
  { id: "dashboard", label: "Dashboard" },
  { id: "TB-001", label: "Reconciliation Ageing" },
  { id: "TB-002", label: "Round-Tripping" },
  { id: "TB-003", label: "Charge Recomputation" },
  { id: "TB-004", label: "Idle Balance & Sweep" },
  { id: "TB-005", label: "Signatory Controls" },
  { id: "TB-006", label: "Cash Positioning" },
  { id: "TB-007", label: "Fixed Deposits" },
  { id: "TB-008", label: "Forex Deals" },
  { id: "TB-009", label: "BG & LC Register" },
  { id: "TB-010", label: "Auto-Debit / SI" },
  { id: "TB-011", label: "Cheque & DD" },
  { id: "TB-012", label: "Inter-Bank Transfers" },
  { id: "TB-013", label: "Fee Benchmarking" },
  { id: "TB-014", label: "Positive Pay" },
  { id: "TB-015", label: "Escrow Accounts" },
  { id: "rules", label: "Test Rules Config" },
  { id: "exceptions", label: "All Exceptions" },
] as const;
