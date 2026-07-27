import { useEffect, useState } from "react";
import { get, patch, post, getToken } from "../../lib/api";
import "./payrollHr.css";

// Tiny dependency-free inline icons (this project doesn't have lucide-react
// installed, so we avoid adding a new package dependency just for the nav).
type IconProps = { size?: number; className?: string };
function Icon({ children, size = 16, className }: IconProps & { children: React.ReactNode }) {
  return (
    <svg
      width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className={className}
      style={{ flexShrink: 0 }}
    >
      {children}
    </svg>
  );
}
const LayoutDashboard = (p: IconProps) => <Icon {...p}><rect x="3" y="3" width="7" height="9" rx="1" /><rect x="14" y="3" width="7" height="5" rx="1" /><rect x="14" y="12" width="7" height="9" rx="1" /><rect x="3" y="16" width="7" height="5" rx="1" /></Icon>;
const Target = (p: IconProps) => <Icon {...p}><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="5" /><circle cx="12" cy="12" r="1" /></Icon>;
const ListChecks = (p: IconProps) => <Icon {...p}><path d="M4 6l1.5 1.5L8 5" /><path d="M4 12l1.5 1.5L8 11" /><path d="M4 18l1.5 1.5L8 17" /><path d="M11 6h9" /><path d="M11 12h9" /><path d="M11 18h9" /></Icon>;
const Upload = (p: IconProps) => <Icon {...p}><path d="M12 16V4" /><path d="M6 10l6-6 6 6" /><path d="M4 20h16" /></Icon>;
const AlertTriangle = (p: IconProps) => <Icon {...p}><path d="M12 3l10 18H2L12 3z" /><path d="M12 10v4" /><path d="M12 17.5v.01" /></Icon>;
const Flag = (p: IconProps) => <Icon {...p}><path d="M5 3v18" /><path d="M5 4h13l-3 5 3 5H5" /></Icon>;
const CheckCircle2 = (p: IconProps) => <Icon {...p}><circle cx="12" cy="12" r="9" /><path d="M8.5 12.5l2.5 2.5 5-5.5" /></Icon>;
const ChevronRight = (p: IconProps) => <Icon {...p}><path d="M9 6l6 6-6 6" /></Icon>;

const SLUG = "payroll_hr";

// ── Shared types (mirror backend schemas.py) ────────────────────────────
interface ScopeUnit { id: number; name: string; unit_type: string; headcount: number; risk_rating: string; in_scope: boolean; notes: string; }
interface Rule { id: number; code: string; name: string; category: string; description: string; threshold: string; enabled: boolean; }
interface DataSource { id: number; name: string; source_type: string; status: string; notes: string; }
interface ExceptionRow { id: number; rule_id: number | null; rule_name: string; reference: string; detail: string; severity: string; status: string; disposition: string; }
interface Finding { id: number; title: string; rule_id: number | null; severity: string; status: string; owner: string; description: string; }
interface ActionItem { id: number; finding_id: number | null; finding_title: string; owner: string; due_date: string | null; status: string; notes: string; }
interface Employee { id: number; employee_id: string; name: string; department: string; }
interface Dashboard {
  scope_units: number; scope_in_scope: number; coverage_pct: number;
  rules_enabled: number; rules_total: number;
  open_exceptions: number; exceptions_by_severity: Record<string, number>;
  open_findings: number; findings_by_status: Record<string, number>;
  actions_open: number; actions_overdue: number; risk_score: number;
}
interface UploadResult {
  filename: string; rows_processed: number; rows_skipped: number;
  exceptions_raised: number; findings_raised: number; actions_created: number;
  by_rule: Record<string, number>; warnings: string[];
}

// ── Nav ──────────────────────────────────────────────────────────────
type Tab = "Dashboard" | "Upload Data" | "Scope" | "Rule Library" | "Exceptions" | "Findings" | "Actions";
interface NavItem { key: Tab; label: string; icon: typeof LayoutDashboard; hint: string; }
interface NavGroup { title: string; items: NavItem[]; }

const NAV_GROUPS: NavGroup[] = [
  { title: "Overview", items: [{ key: "Dashboard", label: "Dashboard", icon: LayoutDashboard, hint: "Risk score & KPIs" }] },
  { title: "Start here", items: [{ key: "Upload Data", label: "Upload Data", icon: Upload, hint: "Upload a payroll register CSV" }] },
  {
    title: "Coverage",
    items: [
      { key: "Scope", label: "Scope", icon: Target, hint: "Departments derived from your upload" },
      { key: "Rule Library", label: "Rule Library", icon: ListChecks, hint: "Signature tests run against the data" },
    ],
  },
  {
    title: "Results & follow-up",
    items: [
      { key: "Exceptions", label: "Exceptions", icon: AlertTriangle, hint: "Red flags raised by the tests" },
      { key: "Findings", label: "Findings", icon: Flag, hint: "High/Critical exceptions promoted here" },
      { key: "Actions", label: "Actions", icon: CheckCircle2, hint: "Remediation for each finding" },
    ],
  },
];

export default function PayrollHrPage() {
  const [tab, setTab] = useState<Tab>("Dashboard");

  return (
    <div className="phr-shell">
      <aside className="phr-sidebar">
        <div className="phr-sidebar-heading">Payroll &amp; HR Audit</div>
        {NAV_GROUPS.map((group) => (
          <div key={group.title} className="phr-nav-group">
            <div className="phr-nav-group-title">{group.title}</div>
            {group.items.map((item) => {
              const ItemIcon = item.icon;
              const active = tab === item.key;
              return (
                <button
                  key={item.key}
                  onClick={() => setTab(item.key)}
                  className={`phr-nav-item${active ? " phr-nav-item-active" : ""}`}
                  title={item.hint}
                >
                  <ItemIcon size={16} />
                  <span>{item.label}</span>
                  {active && <ChevronRight size={14} className="phr-nav-chevron" />}
                </button>
              );
            })}
          </div>
        ))}
      </aside>

      <main className="phr-content">
        {tab === "Dashboard" && <DashboardTab />}
        {tab === "Upload Data" && <UploadTab onDone={() => setTab("Exceptions")} />}
        {tab === "Scope" && <ScopeTab />}
        {tab === "Rule Library" && <RulesTab />}
        {tab === "Exceptions" && <ExceptionsTab />}
        {tab === "Findings" && <FindingsTab />}
        {tab === "Actions" && <ActionsTab />}
      </main>
    </div>
  );
}

// ── Shared bits ──────────────────────────────────────────────────────
function EmptyState({ text, onGoUpload }: { text: string; onGoUpload?: () => void }) {
  return (
    <div className="card" style={{ padding: 28, textAlign: "center", color: "var(--slate)" }}>
      <p style={{ marginBottom: onGoUpload ? 12 : 0 }}>{text}</p>
      {onGoUpload && (
        <button className="btn btn-primary" onClick={onGoUpload}>Go to Upload Data</button>
      )}
    </div>
  );
}

function severityBadgeClass(sev: string) {
  if (sev === "Critical" || sev === "High") return "badge-danger";
  if (sev === "Medium") return "badge-gold";
  return "badge-slate";
}

// Owner is picked from the employee roster of the last upload, not typed
// in freehand — so "who owns this" always traces back to a real person
// in the file.
function OwnerPicker({ value, employees, onChange }: { value: string; employees: Employee[]; onChange: (name: string) => void }) {
  return (
    <select className="select" value={value || ""} onChange={(e) => onChange(e.target.value)}>
      <option value="">Unassigned</option>
      {employees.map((e) => (
        <option key={e.id} value={e.name}>{e.name} ({e.department})</option>
      ))}
    </select>
  );
}

// ── 1. Dashboard ─────────────────────────────────────────────────────
function KpiCard({ label, value, sub, tone }: { label: string; value: string | number; sub?: string; tone?: "danger" | "gold" | "success" }) {
  const toneColor = tone === "danger" ? "var(--danger)" : tone === "gold" ? "var(--gold-strong)" : tone === "success" ? "var(--success)" : "var(--navy)";
  return (
    <div className="card" style={{ padding: 20 }}>
      <div style={{ fontSize: 12, textTransform: "uppercase", letterSpacing: "0.05em", color: "var(--slate-soft)", fontWeight: 600 }}>{label}</div>
      <div style={{ fontSize: 28, fontFamily: "var(--font-head)", color: toneColor, marginTop: 6 }}>{value}</div>
      {sub && <div style={{ fontSize: 12.5, color: "var(--slate)", marginTop: 4 }}>{sub}</div>}
    </div>
  );
}
function riskTone(score: number): "danger" | "gold" | "success" {
  if (score >= 60) return "danger";
  if (score >= 25) return "gold";
  return "success";
}
function riskLabel(score: number): string {
  if (score >= 60) return "Elevated — needs attention";
  if (score >= 25) return "Moderate";
  return "Low";
}

function DashboardTab() {
  const [d, setD] = useState<Dashboard | null>(null);
  useEffect(() => { get<Dashboard>(`/api/modules/${SLUG}/dashboard`).then(setD); }, []);
  if (!d) return <p style={{ color: "var(--slate)" }}>Loading…</p>;

  if (d.scope_units === 0) {
    return (
      <div>
        <p style={{ color: "var(--slate)", fontSize: 13.5, marginBottom: 16 }}>
          Nothing to show yet — this module is entirely driven by an uploaded payroll register.
        </p>
        <EmptyState text="Use the Upload Data screen in the sidebar to upload a payroll register CSV and populate scope, exceptions, findings, and actions." />
      </div>
    );
  }

  return (
    <div>
      <p style={{ color: "var(--slate)", fontSize: 13.5, marginBottom: 16 }}>
        Snapshot generated from your most recent payroll register upload.
      </p>
      <div style={{ display: "grid", gap: 16, gridTemplateColumns: "repeat(4, 1fr)", marginBottom: 20 }}>
        <KpiCard label="Module risk score" value={`${d.risk_score} / 100`} sub={riskLabel(d.risk_score)} tone={riskTone(d.risk_score)} />
        <KpiCard label="Scope coverage" value={`${d.coverage_pct}%`} sub={`${d.scope_in_scope} of ${d.scope_units} departments in scope`} />
        <KpiCard label="Rules enabled" value={`${d.rules_enabled} / ${d.rules_total}`} sub="Computable signature tests" />
        <KpiCard label="Open exceptions" value={d.open_exceptions} tone={d.open_exceptions > 0 ? "gold" : "success"} />
      </div>
      <div style={{ display: "grid", gap: 16, gridTemplateColumns: "1fr 1fr" }}>
        <div className="card" style={{ padding: 20 }}>
          <h3 style={{ color: "var(--navy)", marginBottom: 12 }}>Open exceptions by severity</h3>
          {Object.entries(d.exceptions_by_severity).map(([sev, n]) => (
            <div key={sev} style={{ display: "flex", justifyContent: "space-between", padding: "6px 0", borderBottom: "1px solid var(--line-soft)" }}>
              <span className={`badge ${severityBadgeClass(sev)}`}>{sev}</span>
              <strong style={{ color: "var(--navy)" }}>{n}</strong>
            </div>
          ))}
        </div>
        <div className="card" style={{ padding: 20 }}>
          <h3 style={{ color: "var(--navy)", marginBottom: 12 }}>Findings &amp; actions</h3>
          <div style={{ display: "flex", justifyContent: "space-between", padding: "6px 0", borderBottom: "1px solid var(--line-soft)" }}>
            <span>Open findings</span><strong style={{ color: "var(--navy)" }}>{d.open_findings}</strong>
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", padding: "6px 0", borderBottom: "1px solid var(--line-soft)" }}>
            <span>Open actions</span><strong style={{ color: "var(--navy)" }}>{d.actions_open}</strong>
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", padding: "6px 0" }}>
            <span>Overdue actions</span>
            <strong style={{ color: d.actions_overdue > 0 ? "var(--danger)" : "var(--navy)" }}>{d.actions_overdue}</strong>
          </div>
        </div>
      </div>
    </div>
  );
}

// ── 2. Upload Data ───────────────────────────────────────────────────
function UploadTab({ onDone }: { onDone: () => void }) {
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<UploadResult | null>(null);
  const [error, setError] = useState("");
  const [clearing, setClearing] = useState(false);
  const [cleared, setCleared] = useState(false);

  async function upload() {
    if (!file) return;
    setBusy(true);
    setError("");
    setResult(null);
    setCleared(false);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const token = getToken();
      const res = await fetch(`/api/modules/${SLUG}/upload`, {
        method: "POST",
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
        body: fd,
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.detail || `Upload failed (${res.status})`);
      setResult(body as UploadResult);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Upload failed.");
    } finally {
      setBusy(false);
    }
  }

  async function clearAll() {
    if (!confirm("This deletes every uploaded row — Scope, employee roster, Exceptions, Findings, and Actions. This can't be undone. Continue?")) {
      return;
    }
    setClearing(true);
    setError("");
    try {
      await post(`/api/modules/${SLUG}/reset`, {});
      setResult(null);
      setCleared(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Clear failed.");
    } finally {
      setClearing(false);
    }
  }

  function downloadSample() {
    const header = "employee_id,name,department,pan,bank_account,attendance_days,paid_days,regular_hours,ot_hours,basic_pay,hra,gross_pay,pf_deducted,esi_deducted,net_pay,claim_amount,claim_limit,joining_date,payroll_entry_date\n";
    const rows = [
      "EMP-1001,Arun Kumar,Manufacturing,ABCPK1234E,0091220003345,22,22,176,20,32000,12800,62000,3840,465,55295,4200,5000,2025-01-10,2025-01-12",
      "EMP-1002,Divya Rao,Finance,,0091220003345,0,22,176,0,30000,12000,58000,3600,0,51600,1800,5000,2024-11-01,2024-11-01",
      "EMP-1003,Karthik S,Manufacturing,ABCPK5678F,0091220009981,22,22,176,60,36000,14400,71000,4320,0,63980,6500,5000,2025-02-01,2025-02-14",
      "EMP-1004,Meena Iyer,HR,ABCPK9012G,0091220004521,22,22,176,15,120000,48000,240000,9600,0,224400,2000,5000,2023-06-01,2023-06-03",
      "EMP-1005,Rahul Verma,Finance,ABCPK3456H,0091220007712,22,22,176,5,18000,7200,25000,900,188,23200,1200,5000,2025-03-05,2025-03-06",
    ].join("\n");
    const blob = new Blob([header + rows + "\n"], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "sample_payroll_register.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div>
      <div className="card" style={{ padding: 22, marginBottom: 20 }}>
        <h3 style={{ color: "var(--navy)", marginBottom: 6 }}>Upload payroll register (CSV)</h3>
        <p style={{ color: "var(--slate)", fontSize: 13.5, marginBottom: 14 }}>
          This is the only way data enters the module. Uploading replaces the current Scope with a fresh
          breakdown by department, runs the 7 computable signature tests — Ghost-Employee Detection (PHR-01),
          Overtime Abnormality (PHR-03), Reimbursement vs Entitlement (PHR-05), Duplicate Bank Accounts
          (PHR-06), Statutory Deduction Accuracy (PHR-08), Payroll Register Analytics (PHR-10), and
          New-Joiner/Exit Controls (PHR-11) — raises real Exceptions against the employee IDs found, promotes
          High/Critical exceptions to Findings, and opens a remediation Action for each one.
        </p>
        <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", marginBottom: 10 }}>
          <input type="file" accept=".csv" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
          <button className="btn btn-primary" disabled={!file || busy} onClick={upload}>
            {busy ? "Analyzing…" : "Upload & run tests"}
          </button>
          <button className="btn btn-ghost" type="button" onClick={downloadSample}>Download sample CSV</button>
          <button className="btn btn-ghost" type="button" disabled={clearing} onClick={clearAll} style={{ color: "var(--danger)", marginLeft: "auto" }}>
            {clearing ? "Clearing…" : "Clear all data"}
          </button>
        </div>
        <p style={{ fontSize: 12, color: "var(--slate-soft)" }}>
          Only <strong>employee_id</strong> is required. Recognised columns cover attendance (attendance_days,
          paid_days, regular_hours, ot_hours), salary slip detail (basic_pay, hra, gross_pay, pf_deducted,
          esi_deducted, net_pay), expense claims (claim_amount, claim_limit), identity/banking (pan,
          bank_account, department), and dates (joining_date, payroll_entry_date). Any test that needs a
          column you didn't include is skipped, not failed.
        </p>
        {cleared && (
          <div className="alert" style={{ background: "var(--success-tint)", color: "var(--success)", marginTop: 12 }}>
            All data cleared. Upload a CSV to start fresh.
          </div>
        )}
        {error && (
          <div className="alert" style={{ background: "var(--danger-tint)", color: "var(--danger)", marginTop: 12 }}>{error}</div>
        )}
        {result && (
          <div className="alert" style={{ background: "var(--success-tint)", color: "var(--success)", marginTop: 12 }}>
            <div>
              <strong>{result.filename}</strong> — {result.rows_processed} row{result.rows_processed === 1 ? "" : "s"} processed
              {result.rows_skipped > 0 && `, ${result.rows_skipped} skipped (missing employee_id)`}.
            </div>
            <div style={{ marginTop: 6 }}>
              <strong>{result.exceptions_raised}</strong> exception{result.exceptions_raised === 1 ? "" : "s"} raised,{" "}
              <strong>{result.findings_raised}</strong> finding{result.findings_raised === 1 ? "" : "s"} promoted,{" "}
              <strong>{result.actions_created}</strong> action{result.actions_created === 1 ? "" : "s"} opened.
            </div>
            {Object.keys(result.by_rule).length > 0 && (
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 8 }}>
                {Object.entries(result.by_rule).map(([code, n]) => (
                  <span key={code} className="badge badge-gold">{code}: {n}</span>
                ))}
              </div>
            )}
            {result.warnings.length > 0 && (
              <ul style={{ marginTop: 8, paddingLeft: 18, color: "var(--slate)" }}>
                {result.warnings.map((w, i) => <li key={i} style={{ fontSize: 12.5 }}>{w}</li>)}
              </ul>
            )}
            <button className="btn btn-primary" style={{ marginTop: 12 }} onClick={onDone}>View exceptions →</button>
          </div>
        )}
      </div>
    </div>
  );
}

// ── 3. Scope (read-only, derived) ───────────────────────────────────
function ScopeTab() {
  const [rows, setRows] = useState<ScopeUnit[] | null>(null);
  useEffect(() => { get<ScopeUnit[]>(`/api/modules/${SLUG}/scope`).then(setRows); }, []);
  if (!rows) return <p style={{ color: "var(--slate)" }}>Loading…</p>;
  if (rows.length === 0) return <EmptyState text="Scope is derived from your payroll register's 'department' column — upload a file to populate it." />;

  return (
    <div>
      <p style={{ color: "var(--slate)", fontSize: 13.5, marginBottom: 14 }}>
        Departments found in the most recent upload, with headcount and a risk rating based on how many
        exceptions were raised against that department.
      </p>
      <div className="card" style={{ overflow: "hidden" }}>
        <table>
          <thead><tr><th>Department</th><th>Headcount</th><th>Risk rating</th><th>Notes</th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <td><strong>{r.name}</strong></td>
                <td>{r.headcount}</td>
                <td>
                  <span className={`badge ${r.risk_rating === "High" ? "badge-danger" : r.risk_rating === "Medium" ? "badge-gold" : "badge-success"}`}>
                    {r.risk_rating}
                  </span>
                </td>
                <td style={{ color: "var(--slate)", fontSize: 13 }}>{r.notes}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ── 4. Rule Library (fixed catalogue, enable/disable only) ─────────
function RulesTab() {
  const [rows, setRows] = useState<Rule[] | null>(null);
  const [exceptions, setExceptions] = useState<ExceptionRow[]>([]);

  const load = () => get<Rule[]>(`/api/modules/${SLUG}/rules`).then(setRows);
  useEffect(() => {
    load();
    get<ExceptionRow[]>(`/api/modules/${SLUG}/exceptions`).then(setExceptions);
  }, []);

  async function toggle(r: Rule) {
    await patch(`/api/modules/${SLUG}/rules/${r.id}`, { enabled: !r.enabled });
    load();
  }

  if (!rows) return <p style={{ color: "var(--slate)" }}>Loading…</p>;

  const countFor = (code: string) => exceptions.filter((e) => e.rule_name === rows.find((r) => r.code === code)?.name).length;

  return (
    <div>
      <p style={{ color: "var(--slate)", fontSize: 13.5, marginBottom: 14 }}>
        The signature test catalogue for this cycle. Tests marked "Computed" run automatically on every
        CSV upload; the rest need source systems (biometric attendance, exit settlements, statutory filings)
        this module doesn't ingest, so they're listed for reference but never fire.
      </p>
      <div className="card" style={{ overflow: "hidden" }}>
        <table>
          <thead><tr><th>Code</th><th>Signature test</th><th>Threshold</th><th>Exceptions raised</th><th>Enabled</th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <td><span className="badge badge-gold">{r.code}</span></td>
                <td>
                  <strong>{r.name}</strong>
                  <div style={{ fontSize: 12, color: "var(--slate)" }}>{r.description}</div>
                </td>
                <td style={{ fontSize: 13, color: "var(--slate)" }}>{r.threshold}</td>
                <td>{countFor(r.code)}</td>
                <td>
                  <button className="btn btn-ghost" style={{ padding: "5px 10px" }} onClick={() => toggle(r)}>
                    {r.enabled ? <span className="badge badge-success">On</span> : <span className="badge badge-slate">Off</span>}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ── 5. Exceptions (auto-raised; status/disposition editable) ────────
function ExceptionsTab() {
  const [rows, setRows] = useState<ExceptionRow[] | null>(null);
  const load = () => get<ExceptionRow[]>(`/api/modules/${SLUG}/exceptions`).then(setRows);
  useEffect(() => { load(); }, []);

  async function updateStatus(row: ExceptionRow, status: string) {
    await patch(`/api/modules/${SLUG}/exceptions/${row.id}`, { status });
    load();
  }
  async function updateDisposition(row: ExceptionRow, disposition: string) {
    await patch(`/api/modules/${SLUG}/exceptions/${row.id}`, { disposition });
  }

  if (!rows) return <p style={{ color: "var(--slate)" }}>Loading…</p>;
  if (rows.length === 0) return <EmptyState text="No exceptions yet — they're raised automatically when you upload a payroll register that trips a signature test." />;

  return (
    <div>
      <p style={{ color: "var(--slate)", fontSize: 13.5, marginBottom: 14 }}>
        Every row here was raised automatically by a signature test against your uploaded data. Update
        status and add a disposition note as you investigate each one.
      </p>
      <div className="card" style={{ overflow: "hidden" }}>
        <table>
          <thead><tr><th>Rule</th><th>Reference</th><th>Detail</th><th>Severity</th><th>Status</th><th>Disposition</th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <td>{r.rule_name}</td>
                <td><strong>{r.reference}</strong></td>
                <td style={{ fontSize: 13, color: "var(--slate)", maxWidth: 320 }}>{r.detail}</td>
                <td><span className={`badge ${severityBadgeClass(r.severity)}`}>{r.severity}</span></td>
                <td>
                  <select className="select" value={r.status} onChange={(e) => updateStatus(r, e.target.value)}>
                    <option>Open</option>
                    <option>Investigating</option>
                    <option>Closed</option>
                  </select>
                </td>
                <td>
                  <input
                    className="input" defaultValue={r.disposition} placeholder="Add a note…"
                    onBlur={(e) => updateDisposition(r, e.target.value)}
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ── 6. Findings (auto-promoted; status/owner editable) ──────────────
function FindingsTab() {
  const [rows, setRows] = useState<Finding[] | null>(null);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const load = () => get<Finding[]>(`/api/modules/${SLUG}/findings`).then(setRows);
  useEffect(() => {
    load();
    get<Employee[]>(`/api/modules/${SLUG}/employees`).then(setEmployees);
  }, []);

  async function updateStatus(row: Finding, status: string) {
    await patch(`/api/modules/${SLUG}/findings/${row.id}`, { status });
    load();
  }
  async function updateOwner(row: Finding, owner: string) {
    await patch(`/api/modules/${SLUG}/findings/${row.id}`, { owner });
    load();
  }

  if (!rows) return <p style={{ color: "var(--slate)" }}>Loading…</p>;
  if (rows.length === 0) return <EmptyState text="No findings yet — High or Critical severity exceptions are automatically promoted to findings on upload." />;

  return (
    <div>
      <p style={{ color: "var(--slate)", fontSize: 13.5, marginBottom: 14 }}>
        High and Critical severity exceptions are promoted here automatically. Assign an owner from the
        uploaded roster and track status through to close.
      </p>
      <div className="card" style={{ overflow: "hidden" }}>
        <table>
          <thead><tr><th>Finding</th><th>Severity</th><th>Owner</th><th>Status</th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <td><strong>{r.title}</strong></td>
                <td><span className={`badge ${severityBadgeClass(r.severity)}`}>{r.severity}</span></td>
                <td>
                  <OwnerPicker value={r.owner} employees={employees} onChange={(name) => updateOwner(r, name)} />
                </td>
                <td>
                  <select className="select" value={r.status} onChange={(e) => updateStatus(r, e.target.value)}>
                    <option>Open</option>
                    <option>In Progress</option>
                    <option>Closed</option>
                  </select>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ── 7. Actions (auto-created; owner/due-date/status editable) ───────
function ActionsTab() {
  const [rows, setRows] = useState<ActionItem[] | null>(null);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const load = () => get<ActionItem[]>(`/api/modules/${SLUG}/actions`).then(setRows);
  useEffect(() => {
    load();
    get<Employee[]>(`/api/modules/${SLUG}/employees`).then(setEmployees);
  }, []);

  async function updateField(row: ActionItem, field: string, value: string) {
    await patch(`/api/modules/${SLUG}/actions/${row.id}`, { [field]: value || null });
    load();
  }

  if (!rows) return <p style={{ color: "var(--slate)" }}>Loading…</p>;
  if (rows.length === 0) return <EmptyState text="No actions yet — one is opened automatically for every finding." />;

  return (
    <div>
      <p style={{ color: "var(--slate)", fontSize: 13.5, marginBottom: 14 }}>
        One remediation action is opened automatically for every finding. Assign an owner from the
        uploaded roster, set a due date, and track it to completion.
      </p>
      <div className="card" style={{ overflow: "hidden" }}>
        <table>
          <thead><tr><th>Linked finding</th><th>Owner</th><th>Due date</th><th>Status</th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <td style={{ fontSize: 13 }}>{r.finding_title || "—"}</td>
                <td>
                  <OwnerPicker value={r.owner} employees={employees} onChange={(name) => updateField(r, "owner", name)} />
                </td>
                <td>
                  <input type="date" className="input" defaultValue={r.due_date ?? ""} onBlur={(e) => updateField(r, "due_date", e.target.value)} />
                </td>
                <td>
                  <select className="select" value={r.status} onChange={(e) => updateField(r, "status", e.target.value)}>
                    <option>Pending</option>
                    <option>In Progress</option>
                    <option>Completed</option>
                  </select>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
