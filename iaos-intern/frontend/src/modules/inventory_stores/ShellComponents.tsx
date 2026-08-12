import { useEffect, useState } from "react";
import { del, get, patch, post } from "../../lib/api";

const SLUG = "inventory_stores";

/* ── helpers ──────────────────────────────────────────────────────────── */
function fmtNum(n: unknown): string {
  const v = Number(n);
  return isNaN(v) ? "—" : new Intl.NumberFormat("en-IN").format(v);
}
function fmtDate(v: unknown): string {
  if (!v) return "—";
  const d = typeof v === "string" ? new Date(v) : (v as Date);
  return d instanceof Date && !isNaN(d.getTime())
    ? d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" })
    : String(v);
}

/* ── CSV import (shared across all shell screens) ────────────────────────
   Parses a CSV, maps header row -> field keys (by key or label, case
   insensitive), then POSTs each row to the given endpoint one at a time.
   Manual "+ Add" entry stays exactly as-is; this is purely an additional,
   optional bulk path for users who don't want to type records one by one. */
export interface CsvColumn {
  key: string;
  label: string;
  type?: "text" | "number" | "boolean" | "date";
}

function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;
  const pushField = () => { row.push(field.trim()); field = ""; };
  const pushRow = () => { pushField(); rows.push(row); row = []; };
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQuotes) {
      if (c === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (c === '"') inQuotes = false;
      else field += c;
    } else if (c === '"') inQuotes = true;
    else if (c === ",") pushField();
    else if (c === "\n") { if (field.length || row.length) pushRow(); }
    else if (c === "\r") { /* skip */ }
    else field += c;
  }
  if (field.length || row.length) pushRow();
  return rows.filter((r) => r.length > 1 || r[0] !== "");
}

function coerceValue(raw: string, type?: CsvColumn["type"]) {
  if (type === "number") { const n = Number(raw); return isNaN(n) ? 0 : n; }
  if (type === "boolean") return /^(true|yes|1)$/i.test(raw.trim());
  return raw;
}

export function CsvImportButton({ endpoint, columns, onDone }: { endpoint: string; columns: CsvColumn[]; onDone: () => void }) {
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<string | null>(null);

  const downloadTemplate = () => {
    const header = columns.map((c) => c.label).join(",");
    const blob = new Blob([header + "\n"], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = `${endpoint}_template.csv`; a.click();
    URL.revokeObjectURL(url);
  };

  const handleFile = async (file: File) => {
    setBusy(true);
    setResult(null);
    try {
      const text = await file.text();
      const rows = parseCsv(text);
      if (rows.length < 2) { setResult("No data rows found in file."); return; }
      const header = rows[0].map((h) => h.trim().toLowerCase());
      const colIndex = columns.map((c) => {
        const idx = header.findIndex((h) => h === c.key.toLowerCase() || h === c.label.toLowerCase());
        return idx;
      });
      const payloads = rows.slice(1).map((raw) => {
        const payload: Record<string, unknown> = {};
        columns.forEach((c, i) => {
          const idx = colIndex[i];
          payload[c.key] = idx >= 0 && raw[idx] !== undefined ? coerceValue(raw[idx], c.type) : (c.type === "number" ? 0 : "");
        });
        return payload;
      });
      const res = await post<{ created_count: number; error_count: number; errors: { row: number; error: string }[] }>(
        `/api/modules/${SLUG}/${endpoint}/bulk`,
        payloads
      );
      const errNote = res.error_count
        ? `, ${res.error_count} failed (row ${res.errors[0]?.row}: ${res.errors[0]?.error})`
        : "";
      setResult(`Imported ${res.created_count} row${res.created_count === 1 ? "" : "s"}${errNote}.`);
      onDone();
    } catch {
      setResult("Could not read that file. Make sure it's a valid CSV.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
      <button className="btn" type="button" onClick={downloadTemplate} title="Download a blank CSV with the right columns">
        Template
      </button>
      <label className="btn" style={{ cursor: busy ? "default" : "pointer", opacity: busy ? 0.6 : 1 }}>
        {busy ? "Importing…" : "Import CSV"}
        <input
          type="file"
          accept=".csv,text/csv"
          style={{ display: "none" }}
          disabled={busy}
          onChange={(e) => { const f = e.target.files?.[0]; if (f) handleFile(f); e.target.value = ""; }}
        />
      </label>
      {result && <span style={{ fontSize: 12, color: "var(--slate)" }}>{result}</span>}
    </div>
  );
}

/* ═════════════════════════════════════════════════════════════════════════
   16  Module Dashboard & KPIs
   ═════════════════════════════════════════════════════════════════════════ */
interface DashboardData {
  risk_score: number;
  open_exceptions: number;
  coverage_pct: number;
  trend: string;
  total_records?: number;
  resolved_exceptions?: number;
  last_updated?: string;
}

export function DashboardKPI() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    get<DashboardData>(`/api/modules/${SLUG}/dashboard/summary`)
      .then(setData)
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <p style={{ padding: 24, color: "var(--slate)" }}>Loading dashboard…</p>;
  if (!data) return <p style={{ padding: 24, color: "var(--danger)" }}>No data available.</p>;

  const riskColor = data.risk_score >= 4 ? "var(--danger)" : data.risk_score >= 3 ? "var(--gold-strong)" : "var(--success)";
  const covColor = data.coverage_pct < 50 ? "var(--danger)" : data.coverage_pct < 80 ? "var(--gold-strong)" : "var(--success)";
  const trendIcon = data.trend === "Improving" ? "↑" : data.trend === "Declining" ? "↓" : "→";

  return (
    <div>
      {/* KPI Cards */}
      <div style={{ display: "grid", gap: 16, gridTemplateColumns: "repeat(auto-fill, minmax(200px, 1fr))", marginBottom: 24 }}>
        <div className="card" style={{ padding: 20, textAlign: "center" }}>
          <div style={{ fontSize: 12, color: "var(--slate-soft)", marginBottom: 8 }}>Risk Score</div>
          <div style={{ fontSize: 36, fontWeight: 700, color: riskColor }}>{data.risk_score.toFixed(2)}</div>
          <div style={{ fontSize: 12, marginTop: 4, color: "var(--slate)" }}>/ 5.0</div>
        </div>
        <div className="card" style={{ padding: 20, textAlign: "center" }}>
          <div style={{ fontSize: 12, color: "var(--slate-soft)", marginBottom: 8 }}>Open Exceptions</div>
          <div style={{ fontSize: 36, fontWeight: 700, color: data.open_exceptions > 0 ? "var(--danger)" : "var(--success)" }}>{data.open_exceptions}</div>
          <div style={{ fontSize: 12, marginTop: 4, color: "var(--slate)" }}>unresolved</div>
        </div>
        <div className="card" style={{ padding: 20, textAlign: "center" }}>
          <div style={{ fontSize: 12, color: "var(--slate-soft)", marginBottom: 8 }}>Coverage</div>
          <div style={{ fontSize: 36, fontWeight: 700, color: covColor }}>{data.coverage_pct.toFixed(1)}%</div>
          <div className="progress-bar" style={{ marginTop: 8, height: 6, background: "var(--line)", borderRadius: 3 }}>
            <div style={{ width: `${data.coverage_pct}%`, height: "100%", background: covColor, borderRadius: 3, transition: "width .5s" }} />
          </div>
        </div>
        <div className="card" style={{ padding: 20, textAlign: "center" }}>
          <div style={{ fontSize: 12, color: "var(--slate-soft)", marginBottom: 8 }}>Trend</div>
          <div style={{ fontSize: 36, fontWeight: 700, color: data.trend === "Declining" ? "var(--danger)" : "var(--success)" }}>{trendIcon}</div>
          <div style={{ fontSize: 12, marginTop: 4, color: "var(--slate)" }}>{data.trend}</div>
        </div>
      </div>

      {/* Summary table */}
      <div className="card" style={{ padding: 16 }}>
        <table>
          <thead>
            <tr>
              <th>Metric</th>
              <th>Value</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>Risk Score</td>
              <td style={{ fontWeight: 600 }}>{data.risk_score.toFixed(2)}</td>
              <td><span className={`badge ${data.risk_score >= 4 ? "badge-danger" : data.risk_score >= 3 ? "badge-gold" : "badge-success"}`}>{data.risk_score >= 4 ? "Critical" : data.risk_score >= 3 ? "Moderate" : "Low"}</span></td>
            </tr>
            <tr>
              <td>Open Exceptions</td>
              <td style={{ fontWeight: 600 }}>{data.open_exceptions}</td>
              <td><span className={`badge ${data.open_exceptions > 0 ? "badge-danger" : "badge-success"}`}>{data.open_exceptions > 0 ? "Attention Needed" : "Clear"}</span></td>
            </tr>
            <tr>
              <td>Coverage %</td>
              <td style={{ fontWeight: 600 }}>{data.coverage_pct.toFixed(1)}%</td>
              <td><span className={`badge ${data.coverage_pct < 50 ? "badge-danger" : data.coverage_pct < 80 ? "badge-gold" : "badge-success"}`}>{data.coverage_pct < 50 ? "Low" : data.coverage_pct < 80 ? "Partial" : "Adequate"}</span></td>
            </tr>
            <tr>
              <td>Trend</td>
              <td style={{ fontWeight: 600 }}>{data.trend}</td>
              <td><span className={`badge ${data.trend === "Declining" || data.trend === "Critical" ? "badge-danger" : "badge-success"}`}>{data.trend}</span></td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  );
}

/* ═════════════════════════════════════════════════════════════════════════
   17  Scope & Audit Universe
   ═════════════════════════════════════════════════════════════════════════ */
interface ScopeItem {
  id: number;
  entity: string;
  process: string;
  location: string;
  auditable: boolean;
  risk_rating: string;
  notes: string;
}

export function ScopeAudit() {
  const [items, setItems] = useState<ScopeItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ entity: "", process: "", location: "", risk_rating: "Medium", auditable: true, notes: "" });

  const load = () => get<ScopeItem[]>(`/api/modules/${SLUG}/scope_audit`).then(setItems).finally(() => setLoading(false));
  useEffect(() => { load(); }, []);

  const toggleAuditable = async (item: ScopeItem) => {
    await patch(`/api/modules/${SLUG}/scope_audit/${item.id}`, { ...item, auditable: !item.auditable });
    load();
  };

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    await post(`/api/modules/${SLUG}/scope_audit`, form);
    setShowForm(false);
    setForm({ entity: "", process: "", location: "", risk_rating: "Medium", auditable: true, notes: "" });
    load();
  };

  const riskClass = (r: string) => r === "Critical" ? "badge-danger" : r === "High" ? "badge-gold" : r === "Low" ? "badge-success" : "badge-slate";

  if (loading) return <p style={{ padding: 24, color: "var(--slate)" }}>Loading…</p>;

  return (
    <div>
      <div style={{ display: "flex", justifyContent: "flex-end", marginBottom: 16 }}>
        <div style={{ display: "flex", gap: 8 }}>
          <CsvImportButton
            endpoint="scope_audit"
            columns={[
              { key: "entity", label: "Entity" },
              { key: "process", label: "Process" },
              { key: "location", label: "Location" },
              { key: "auditable", label: "Auditable", type: "boolean" },
              { key: "risk_rating", label: "Risk Rating" },
              { key: "notes", label: "Notes" },
            ]}
            onDone={load}
          />
          <button className="btn btn-primary" onClick={() => setShowForm(true)}>+ Add Entity</button>
        </div>
      </div>
      <div className="card" style={{ overflow: "hidden" }}>
        <table>
          <thead>
            <tr>
              <th>Entity</th>
              <th>Process</th>
              <th>Location</th>
              <th>Risk</th>
              <th>In Scope</th>
              <th style={{ width: 80 }}></th>
            </tr>
          </thead>
          <tbody>
            {items.map((item) => (
              <tr key={item.id}>
                <td style={{ fontWeight: 600 }}>{item.entity}</td>
                <td>{item.process}</td>
                <td>{item.location}</td>
                <td><span className={`badge ${riskClass(item.risk_rating)}`}>{item.risk_rating}</span></td>
                <td>
                  <button onClick={() => toggleAuditable(item)}
                    style={{ padding: "4px 14px", fontSize: 12, borderRadius: "var(--radius-sm)", border: "none", cursor: "pointer",
                      background: item.auditable ? "var(--success)" : "var(--line)", color: item.auditable ? "#fff" : "var(--slate)" }}>
                    {item.auditable ? "Active" : "Excluded"}
                  </button>
                </td>
                <td style={{ textAlign: "right" }}>
                  <button className="btn btn-ghost" style={{ padding: "3px 10px", fontSize: 12 }} onClick={() => del(`/api/modules/${SLUG}/scope_audit/${item.id}`).then(load)}>Delete</button>
                </td>
              </tr>
            ))}
            {items.length === 0 && <tr><td colSpan={6} style={{ textAlign: "center", padding: 28, color: "var(--slate-soft)" }}>No entities defined.</td></tr>}
          </tbody>
        </table>
      </div>
      {showForm && (
        <div style={{ position: "fixed", inset: 0, background: "rgba(15,23,42,0.45)", zIndex: 1000, display: "flex", alignItems: "center", justifyContent: "center" }}
          onClick={(e) => { if (e.target === e.currentTarget) setShowForm(false); }}>
          <div className="card" style={{ width: 480, padding: 24 }}>
            <form onSubmit={handleAdd}>
              <h3 style={{ marginBottom: 16 }}>Add Entity</h3>
              <div style={{ display: "grid", gap: 12 }}>
                <div className="field"><label>Entity</label><input className="input" value={form.entity} onChange={(e) => setForm({ ...form, entity: e.target.value })} /></div>
                <div className="field"><label>Process</label><input className="input" value={form.process} onChange={(e) => setForm({ ...form, process: e.target.value })} /></div>
                <div className="field"><label>Location</label><input className="input" value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} /></div>
                <div className="field">
                  <label>Risk Rating</label>
                  <select className="select" value={form.risk_rating} onChange={(e) => setForm({ ...form, risk_rating: e.target.value })}>
                    <option>Low</option><option>Medium</option><option>High</option><option>Critical</option>
                  </select>
                </div>
                <div className="field">
                  <label>In Scope</label>
                  <select className="select" value={form.auditable ? "yes" : "no"} onChange={(e) => setForm({ ...form, auditable: e.target.value === "yes" })}>
                    <option value="yes">Yes</option><option value="no">No</option>
                  </select>
                </div>
                <div className="field" style={{ gridColumn: "1 / -1" }}><label>Notes</label><textarea className="input" rows={2} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></div>
              </div>
              <div style={{ display: "flex", gap: 10, justifyContent: "flex-end", marginTop: 16 }}>
                <button type="button" className="btn btn-ghost" onClick={() => setShowForm(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary">Save</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

/* ═════════════════════════════════════════════════════════════════════════
   18  Risk & Control Matrix (RCM)
   ═════════════════════════════════════════════════════════════════════════ */
interface RCMItem {
  id: number;
  risk_description: string;
  control_description: string;
  assertion: string;
  control_owner: string;
  control_type: string;
  frequency: string;
  effectiveness: string;
  notes: string;
}

export function RCM() {
  const [items, setItems] = useState<RCMItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const blankForm = { risk_description: "", control_description: "", assertion: "", control_owner: "", control_type: "Preventive", frequency: "Monthly", effectiveness: "Not Tested", notes: "" };
  const [form, setForm] = useState(blankForm);

  const load = () => get<RCMItem[]>(`/api/modules/${SLUG}/rcm`).then(setItems).finally(() => setLoading(false));
  useEffect(() => { load(); }, []);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    await post(`/api/modules/${SLUG}/rcm`, form);
    setShowForm(false);
    setForm(blankForm);
    load();
  };

  const effClass = (e: string) => e === "Ineffective" ? "badge-danger" : e === "Partially Effective" ? "badge-gold" : e === "Effective" ? "badge-success" : "badge-slate";

  if (loading) return <p style={{ padding: 24, color: "var(--slate)" }}>Loading…</p>;

  return (
    <div>
      <div style={{ display: "flex", justifyContent: "flex-end", marginBottom: 16 }}>
        <div style={{ display: "flex", gap: 8 }}>
          <CsvImportButton
            endpoint="rcm"
            columns={[
              { key: "risk_description", label: "Risk" },
              { key: "control_description", label: "Control" },
              { key: "assertion", label: "Assertion" },
              { key: "control_owner", label: "Owner" },
              { key: "control_type", label: "Type" },
              { key: "frequency", label: "Frequency" },
              { key: "effectiveness", label: "Effectiveness" },
              { key: "notes", label: "Notes" },
            ]}
            onDone={load}
          />
          <button className="btn btn-primary" onClick={() => setShowForm(true)}>+ Add Row</button>
        </div>
      </div>
      <div className="card" style={{ overflow: "auto" }}>
        <table>
          <thead>
            <tr>
              <th style={{ minWidth: 180 }}>Risk</th>
              <th style={{ minWidth: 180 }}>Control</th>
              <th>Assertion</th>
              <th>Owner</th>
              <th>Type</th>
              <th>Frequency</th>
              <th>Effectiveness</th>
              <th style={{ width: 60 }}></th>
            </tr>
          </thead>
          <tbody>
            {items.map((item) => (
              <tr key={item.id}>
                <td style={{ fontSize: 13 }}>{item.risk_description}</td>
                <td style={{ fontSize: 13 }}>{item.control_description}</td>
                <td>{item.assertion}</td>
                <td>{item.control_owner}</td>
                <td><span className="badge badge-slate">{item.control_type}</span></td>
                <td>{item.frequency}</td>
                <td><span className={`badge ${effClass(item.effectiveness)}`}>{item.effectiveness}</span></td>
                <td style={{ textAlign: "right" }}>
                  <button className="btn btn-ghost" style={{ padding: "3px 10px", fontSize: 12 }} onClick={() => del(`/api/modules/${SLUG}/rcm/${item.id}`).then(load)}>Delete</button>
                </td>
              </tr>
            ))}
            {items.length === 0 && <tr><td colSpan={8} style={{ textAlign: "center", padding: 28, color: "var(--slate-soft)" }}>No RCM entries.</td></tr>}
          </tbody>
        </table>
      </div>
      {showForm && (
        <div style={{ position: "fixed", inset: 0, background: "rgba(15,23,42,0.45)", zIndex: 1000, display: "flex", alignItems: "center", justifyContent: "center" }}
          onClick={(e) => { if (e.target === e.currentTarget) setShowForm(false); }}>
          <div className="card" style={{ width: 600, padding: 24 }}>
            <form onSubmit={handleAdd}>
              <h3 style={{ marginBottom: 16 }}>Add Risk-Control Entry</h3>
              <div style={{ display: "grid", gap: 12, gridTemplateColumns: "1fr 1fr" }}>
                <div className="field" style={{ gridColumn: "1 / -1" }}><label>Risk Description</label><textarea className="input" rows={2} value={form.risk_description} onChange={(e) => setForm({ ...form, risk_description: e.target.value })} /></div>
                <div className="field" style={{ gridColumn: "1 / -1" }}><label>Control Description</label><textarea className="input" rows={2} value={form.control_description} onChange={(e) => setForm({ ...form, control_description: e.target.value })} /></div>
                <div className="field"><label>Assertion</label><input className="input" value={form.assertion} onChange={(e) => setForm({ ...form, assertion: e.target.value })} /></div>
                <div className="field"><label>Control Owner</label><input className="input" value={form.control_owner} onChange={(e) => setForm({ ...form, control_owner: e.target.value })} /></div>
                <div className="field"><label>Control Type</label><select className="select" value={form.control_type} onChange={(e) => setForm({ ...form, control_type: e.target.value })}><option>Preventive</option><option>Detective</option><option>Corrective</option></select></div>
                <div className="field"><label>Frequency</label><select className="select" value={form.frequency} onChange={(e) => setForm({ ...form, frequency: e.target.value })}><option>Daily</option><option>Weekly</option><option>Monthly</option><option>Quarterly</option><option>Annually</option></select></div>
                <div className="field"><label>Effectiveness</label><select className="select" value={form.effectiveness} onChange={(e) => setForm({ ...form, effectiveness: e.target.value })}><option>Not Tested</option><option>Effective</option><option>Partially Effective</option><option>Ineffective</option></select></div>
                <div className="field" style={{ gridColumn: "1 / -1" }}><label>Notes</label><textarea className="input" rows={2} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></div>
              </div>
              <div style={{ display: "flex", gap: 10, justifyContent: "flex-end", marginTop: 16 }}>
                <button type="button" className="btn btn-ghost" onClick={() => setShowForm(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary">Save</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

/* ═════════════════════════════════════════════════════════════════════════
   19  Test & Analytics Rule Library
   ═════════════════════════════════════════════════════════════════════════ */
interface TestRule {
  id: number;
  rule_name: string;
  description: string;
  threshold: string;
  severity: string;
  active: boolean;
  notes: string;
}

export function TestRuleLibrary() {
  const [items, setItems] = useState<TestRule[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const blankForm = { rule_name: "", description: "", threshold: "", severity: "Medium", active: true, notes: "" };
  const [form, setForm] = useState(blankForm);

  const load = () => get<TestRule[]>(`/api/modules/${SLUG}/test_rules`).then(setItems).finally(() => setLoading(false));
  useEffect(() => { load(); }, []);

  const toggleActive = async (item: TestRule) => {
    await patch(`/api/modules/${SLUG}/test_rules/${item.id}`, { ...item, active: !item.active });
    load();
  };

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    await post(`/api/modules/${SLUG}/test_rules`, form);
    setShowForm(false);
    setForm(blankForm);
    load();
  };

  const sevClass = (s: string) => s === "Critical" ? "badge-danger" : s === "High" ? "badge-gold" : "badge-slate";

  if (loading) return <p style={{ padding: 24, color: "var(--slate)" }}>Loading…</p>;

  return (
    <div>
      <div style={{ display: "flex", justifyContent: "flex-end", marginBottom: 16 }}>
        <div style={{ display: "flex", gap: 8 }}>
          <CsvImportButton
            endpoint="test_rules"
            columns={[
              { key: "rule_name", label: "Rule" },
              { key: "description", label: "Description" },
              { key: "threshold", label: "Threshold" },
              { key: "severity", label: "Severity" },
              { key: "active", label: "Active", type: "boolean" },
              { key: "notes", label: "Notes" },
            ]}
            onDone={load}
          />
          <button className="btn btn-primary" onClick={() => setShowForm(true)}>+ Add Rule</button>
        </div>
      </div>
      <div className="card" style={{ overflow: "hidden" }}>
        <table>
          <thead>
            <tr>
              <th>Rule</th>
              <th>Description</th>
              <th>Threshold</th>
              <th>Severity</th>
              <th>Status</th>
              <th style={{ width: 60 }}></th>
            </tr>
          </thead>
          <tbody>
            {items.map((item) => (
              <tr key={item.id}>
                <td style={{ fontWeight: 600 }}>{item.rule_name}</td>
                <td style={{ fontSize: 13, color: "var(--slate)" }}>{item.description}</td>
                <td><code style={{ background: "var(--navy-tint)", padding: "2px 8px", borderRadius: 4, fontSize: 12 }}>{item.threshold}</code></td>
                <td><span className={`badge ${sevClass(item.severity)}`}>{item.severity}</span></td>
                <td>
                  <button onClick={() => toggleActive(item)}
                    style={{ padding: "4px 14px", fontSize: 12, borderRadius: "var(--radius-sm)", border: "none", cursor: "pointer",
                      background: item.active ? "var(--success)" : "var(--line)", color: item.active ? "#fff" : "var(--slate)" }}>
                    {item.active ? "Active" : "Disabled"}
                  </button>
                </td>
                <td style={{ textAlign: "right" }}>
                  <button className="btn btn-ghost" style={{ padding: "3px 10px", fontSize: 12 }} onClick={() => del(`/api/modules/${SLUG}/test_rules/${item.id}`).then(load)}>Delete</button>
                </td>
              </tr>
            ))}
            {items.length === 0 && <tr><td colSpan={6} style={{ textAlign: "center", padding: 28, color: "var(--slate-soft)" }}>No rules configured.</td></tr>}
          </tbody>
        </table>
      </div>
      {showForm && (
        <div style={{ position: "fixed", inset: 0, background: "rgba(15,23,42,0.45)", zIndex: 1000, display: "flex", alignItems: "center", justifyContent: "center" }}
          onClick={(e) => { if (e.target === e.currentTarget) setShowForm(false); }}>
          <div className="card" style={{ width: 520, padding: 24 }}>
            <form onSubmit={handleAdd}>
              <h3 style={{ marginBottom: 16 }}>Add Rule</h3>
              <div style={{ display: "grid", gap: 12 }}>
                <div className="field"><label>Rule Name</label><input className="input" value={form.rule_name} onChange={(e) => setForm({ ...form, rule_name: e.target.value })} /></div>
                <div className="field"><label>Description</label><textarea className="input" rows={2} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></div>
                <div style={{ display: "grid", gap: 12, gridTemplateColumns: "1fr 1fr" }}>
                  <div className="field"><label>Threshold</label><input className="input" value={form.threshold} onChange={(e) => setForm({ ...form, threshold: e.target.value })} /></div>
                  <div className="field"><label>Severity</label><select className="select" value={form.severity} onChange={(e) => setForm({ ...form, severity: e.target.value })}><option>Low</option><option>Medium</option><option>High</option><option>Critical</option></select></div>
                </div>
                <div className="field"><label>Notes</label><textarea className="input" rows={2} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></div>
              </div>
              <div style={{ display: "flex", gap: 10, justifyContent: "flex-end", marginTop: 16 }}>
                <button type="button" className="btn btn-ghost" onClick={() => setShowForm(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary">Save</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

/* ═════════════════════════════════════════════════════════════════════════
   20  Data Source & Connector Setup
   ═════════════════════════════════════════════════════════════════════════ */
interface DataSource {
  id: number;
  source_name: string;
  source_type: string;
  connection_string: string;
  table_or_query: string;
  active: boolean;
  last_synced?: string;
  notes: string;
}

export function DataSourceSetup() {
  const [items, setItems] = useState<DataSource[]>([]);
  const [loading, setLoading] = useState(true);
  const [testingId, setTestingId] = useState<number | null>(null);
  const [testResult, setTestResult] = useState<{ id: number; ok: boolean; msg: string } | null>(null);
  const [showForm, setShowForm] = useState(false);
  const blankForm = { source_name: "", source_type: "ERP", connection_string: "", table_or_query: "", active: true, notes: "" };
  const [form, setForm] = useState(blankForm);

  const load = () => get<DataSource[]>(`/api/modules/${SLUG}/data_sources`).then(setItems).finally(() => setLoading(false));
  useEffect(() => { load(); }, []);

  const testConnection = async (item: DataSource) => {
    setTestingId(item.id);
    setTestResult(null);
    try {
      const res = await post<{ ok: boolean; message: string }>(`/api/modules/${SLUG}/data_sources/${item.id}/test`);
      setTestResult({ id: item.id, ok: res.ok, msg: res.message });
    } catch {
      setTestResult({ id: item.id, ok: false, msg: "Connection failed" });
    }
    setTestingId(null);
  };

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    await post(`/api/modules/${SLUG}/data_sources`, form);
    setShowForm(false);
    setForm(blankForm);
    load();
  };

  const typeIcon = (t: string) => t === "ERP" ? "🗄" : t === "API" ? "🔗" : t === "Upload" ? "📄" : "🗃";

  if (loading) return <p style={{ padding: 24, color: "var(--slate)" }}>Loading…</p>;

  return (
    <div>
      <div style={{ display: "flex", justifyContent: "flex-end", marginBottom: 16 }}>
        <div style={{ display: "flex", gap: 8 }}>
          <CsvImportButton
            endpoint="data_sources"
            columns={[
              { key: "source_name", label: "Source Name" },
              { key: "source_type", label: "Source Type" },
              { key: "connection_string", label: "Connection" },
              { key: "table_or_query", label: "Table Or Query" },
              { key: "active", label: "Active", type: "boolean" },
              { key: "notes", label: "Notes" },
            ]}
            onDone={load}
          />
          <button className="btn btn-primary" onClick={() => setShowForm(true)}>+ Add Source</button>
        </div>
      </div>
      <div className="card" style={{ overflow: "hidden" }}>
        <table>
          <thead>
            <tr>
              <th>Name</th>
              <th>Type</th>
              <th>Connection</th>
              <th>Status</th>
              <th>Last Synced</th>
              <th style={{ width: 120 }}>Actions</th>
              <th style={{ width: 60 }}></th>
            </tr>
          </thead>
          <tbody>
            {items.map((item) => (
              <tr key={item.id}>
                <td style={{ fontWeight: 600 }}>{item.source_name}</td>
                <td><span className="badge badge-slate">{typeIcon(item.source_type)} {item.source_type}</span></td>
                <td style={{ fontSize: 12, maxWidth: 200, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{item.connection_string || "—"}</td>
                <td>
                  <span className={`badge ${item.active ? "badge-success" : "badge-slate"}`}
                    style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                    <span style={{ width: 6, height: 6, borderRadius: "50%", background: item.active ? "var(--success)" : "var(--slate)", display: "inline-block" }} />
                    {item.active ? "Connected" : "Inactive"}
                  </span>
                </td>
                <td style={{ fontSize: 12, color: "var(--slate)" }}>{item.last_synced ? fmtDate(item.last_synced) : "Never"}</td>
                <td>
                  <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
                    <button className="btn btn-ghost" style={{ padding: "3px 10px", fontSize: 11 }} onClick={() => testConnection(item)} disabled={testingId === item.id}>
                      {testingId === item.id ? "Testing…" : "Test"}
                    </button>
                    {testResult?.id === item.id && (
                      <span style={{ fontSize: 11, color: testResult.ok ? "var(--success)" : "var(--danger)" }}>
                        {testResult.ok ? "OK" : "Fail"}
                      </span>
                    )}
                  </div>
                </td>
                <td style={{ textAlign: "right" }}>
                  <button className="btn btn-ghost" style={{ padding: "3px 10px", fontSize: 12 }} onClick={() => del(`/api/modules/${SLUG}/data_sources/${item.id}`).then(load)}>Delete</button>
                </td>
              </tr>
            ))}
            {items.length === 0 && <tr><td colSpan={7} style={{ textAlign: "center", padding: 28, color: "var(--slate-soft)" }}>No data sources configured.</td></tr>}
          </tbody>
        </table>
      </div>
      {showForm && (
        <div style={{ position: "fixed", inset: 0, background: "rgba(15,23,42,0.45)", zIndex: 1000, display: "flex", alignItems: "center", justifyContent: "center" }}
          onClick={(e) => { if (e.target === e.currentTarget) setShowForm(false); }}>
          <div className="card" style={{ width: 560, padding: 24 }}>
            <form onSubmit={handleAdd}>
              <h3 style={{ marginBottom: 16 }}>Add Data Source</h3>
              <div style={{ display: "grid", gap: 12, gridTemplateColumns: "1fr 1fr" }}>
                <div className="field"><label>Source Name</label><input className="input" value={form.source_name} onChange={(e) => setForm({ ...form, source_name: e.target.value })} /></div>
                <div className="field"><label>Source Type</label><select className="select" value={form.source_type} onChange={(e) => setForm({ ...form, source_type: e.target.value })}><option>ERP</option><option>API</option><option>Upload</option><option>Database</option></select></div>
                <div className="field" style={{ gridColumn: "1 / -1" }}><label>Connection String</label><input className="input" value={form.connection_string} onChange={(e) => setForm({ ...form, connection_string: e.target.value })} /></div>
                <div className="field" style={{ gridColumn: "1 / -1" }}><label>Table / Query</label><input className="input" value={form.table_or_query} onChange={(e) => setForm({ ...form, table_or_query: e.target.value })} /></div>
                <div className="field" style={{ gridColumn: "1 / -1" }}><label>Notes</label><textarea className="input" rows={2} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></div>
              </div>
              <div style={{ display: "flex", gap: 10, justifyContent: "flex-end", marginTop: 16 }}>
                <button type="button" className="btn btn-ghost" onClick={() => setShowForm(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary">Save</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

/* ═════════════════════════════════════════════════════════════════════════
   21  Sampling & Population Builder
   ═════════════════════════════════════════════════════════════════════════ */
interface SamplingItem {
  id: number;
  population_name: string;
  population_size: number;
  sample_size: number;
  sampling_method: string;
  confidence_level: number;
  materiality: number;
  notes: string;
}

export function SamplingBuilder() {
  const [items, setItems] = useState<SamplingItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [genResult, setGenResult] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const blankForm = { population_name: "", population_size: 0, sample_size: 0, sampling_method: "Statistical", confidence_level: 95, materiality: 0, notes: "" };
  const [form, setForm] = useState(blankForm);

  const load = () => get<SamplingItem[]>(`/api/modules/${SLUG}/sampling`).then(setItems).finally(() => setLoading(false));
  useEffect(() => { load(); }, []);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    await post(`/api/modules/${SLUG}/sampling`, form);
    setShowForm(false);
    setForm(blankForm);
    load();
  };

  const generateSample = async (item: SamplingItem) => {
    setGenerating(true);
    setGenResult(null);
    try {
      const res = await post<{ message: string }>(`/api/modules/${SLUG}/sampling/${item.id}/generate`);
      setGenResult(res.message);
    } catch {
      setGenResult("Generation failed");
    }
    setGenerating(false);
    load();
  };

  if (loading) return <p style={{ padding: 24, color: "var(--slate)" }}>Loading…</p>;

  return (
    <div>
      <div style={{ display: "flex", justifyContent: "flex-end", marginBottom: 16 }}>
        <div style={{ display: "flex", gap: 8 }}>
          <CsvImportButton
            endpoint="sampling"
            columns={[
              { key: "population_name", label: "Population" },
              { key: "population_size", label: "Size", type: "number" },
              { key: "sample_size", label: "Sample", type: "number" },
              { key: "sampling_method", label: "Method" },
              { key: "confidence_level", label: "Confidence", type: "number" },
              { key: "materiality", label: "Materiality", type: "number" },
              { key: "notes", label: "Notes" },
            ]}
            onDone={load}
          />
          <button className="btn btn-primary" onClick={() => setShowForm(true)}>+ New Population</button>
        </div>
      </div>

      {genResult && (
        <div className="alert alert-danger" style={{ marginBottom: 16, padding: "12px 16px", background: "var(--success-tint)", color: "var(--success)", border: "1px solid var(--success)", borderRadius: "var(--radius)", fontSize: 13 }}>
          {genResult}
        </div>
      )}

      <div className="card" style={{ overflow: "hidden" }}>
        <table>
          <thead>
            <tr>
              <th>Population</th>
              <th>Size</th>
              <th>Sample</th>
              <th>Method</th>
              <th>Confidence</th>
              <th>Materiality</th>
              <th style={{ width: 110 }}>Actions</th>
              <th style={{ width: 60 }}></th>
            </tr>
          </thead>
          <tbody>
            {items.map((item) => (
              <tr key={item.id}>
                <td style={{ fontWeight: 600 }}>{item.population_name}</td>
                <td>{fmtNum(item.population_size)}</td>
                <td><span className="badge badge-success">{item.sample_size}</span></td>
                <td><span className="badge badge-slate">{item.sampling_method}</span></td>
                <td>{item.confidence_level}%</td>
                <td>{fmtNum(item.materiality)}</td>
                <td>
                  <button className="btn btn-gold" style={{ padding: "3px 10px", fontSize: 11 }} onClick={() => generateSample(item)} disabled={generating}>
                    {generating ? "Generating…" : "Generate"}
                  </button>
                </td>
                <td style={{ textAlign: "right" }}>
                  <button className="btn btn-ghost" style={{ padding: "3px 10px", fontSize: 12 }} onClick={() => del(`/api/modules/${SLUG}/sampling/${item.id}`).then(load)}>Delete</button>
                </td>
              </tr>
            ))}
            {items.length === 0 && <tr><td colSpan={8} style={{ textAlign: "center", padding: 28, color: "var(--slate-soft)" }}>No populations defined.</td></tr>}
          </tbody>
        </table>
      </div>

      {showForm && (
        <div style={{ position: "fixed", inset: 0, background: "rgba(15,23,42,0.45)", zIndex: 1000, display: "flex", alignItems: "center", justifyContent: "center" }}
          onClick={(e) => { if (e.target === e.currentTarget) setShowForm(false); }}>
          <div className="card" style={{ width: 520, padding: 24 }}>
            <form onSubmit={handleAdd}>
              <h3 style={{ marginBottom: 16 }}>Define Population</h3>
              <div style={{ display: "grid", gap: 12, gridTemplateColumns: "1fr 1fr" }}>
                <div className="field" style={{ gridColumn: "1 / -1" }}><label>Population Name</label><input className="input" value={form.population_name} onChange={(e) => setForm({ ...form, population_name: e.target.value })} /></div>
                <div className="field"><label>Population Size</label><input className="input" type="number" value={form.population_size || ""} onChange={(e) => setForm({ ...form, population_size: Number(e.target.value) })} /></div>
                <div className="field"><label>Sample Size</label><input className="input" type="number" value={form.sample_size || ""} onChange={(e) => setForm({ ...form, sample_size: Number(e.target.value) })} /></div>
                <div className="field"><label>Sampling Method</label><select className="select" value={form.sampling_method} onChange={(e) => setForm({ ...form, sampling_method: e.target.value })}><option>Statistical</option><option>Judgmental</option><option>Random</option><option>Stratified</option></select></div>
                <div className="field"><label>Confidence Level %</label><input className="input" type="number" value={form.confidence_level || ""} onChange={(e) => setForm({ ...form, confidence_level: Number(e.target.value) })} /></div>
                <div className="field" style={{ gridColumn: "1 / -1" }}><label>Materiality</label><input className="input" type="number" value={form.materiality || ""} onChange={(e) => setForm({ ...form, materiality: Number(e.target.value) })} /></div>
                <div className="field" style={{ gridColumn: "1 / -1" }}><label>Notes</label><textarea className="input" rows={2} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></div>
              </div>
              <div style={{ display: "flex", gap: 10, justifyContent: "flex-end", marginTop: 16 }}>
                <button type="button" className="btn btn-ghost" onClick={() => setShowForm(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary">Save</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

/* ═════════════════════════════════════════════════════════════════════════
   22  Exception & Red-Flag Queue
   ═════════════════════════════════════════════════════════════════════════ */
interface ExceptionItem {
  id: number;
  exception_type: string;
  description: string;
  severity: string;
  status: string;
  assigned_to: string;
  disposition: string;
  notes: string;
}

export function ExceptionQueue() {
  const [items, setItems] = useState<ExceptionItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const blankForm = { exception_type: "", description: "", severity: "Medium", status: "Open", assigned_to: "", disposition: "", notes: "" };
  const [form, setForm] = useState(blankForm);

  const load = () => get<ExceptionItem[]>(`/api/modules/${SLUG}/exception_queue`).then(setItems).finally(() => setLoading(false));
  useEffect(() => { load(); }, []);

  const updateStatus = async (item: ExceptionItem, newStatus: string) => {
    await patch(`/api/modules/${SLUG}/exception_queue/${item.id}`, { ...item, status: newStatus });
    load();
  };

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    await post(`/api/modules/${SLUG}/exception_queue`, form);
    setShowForm(false);
    setForm(blankForm);
    load();
  };

  const sevClass = (s: string) => s === "Critical" ? "badge-danger" : s === "High" ? "badge-gold" : "badge-slate";
  const statusColor = (s: string) => s === "Open" ? "var(--danger)" : s === "In Progress" ? "var(--gold-strong)" : "var(--success)";

  if (loading) return <p style={{ padding: 24, color: "var(--slate)" }}>Loading…</p>;

  return (
    <div>
      <div style={{ display: "flex", justifyContent: "flex-end", marginBottom: 16 }}>
        <div style={{ display: "flex", gap: 8 }}>
          <CsvImportButton
            endpoint="exception_queue"
            columns={[
              { key: "exception_type", label: "Type" },
              { key: "description", label: "Description" },
              { key: "severity", label: "Severity" },
              { key: "status", label: "Status" },
              { key: "assigned_to", label: "Assigned To" },
              { key: "disposition", label: "Disposition" },
              { key: "notes", label: "Notes" },
            ]}
            onDone={load}
          />
          <button className="btn btn-primary" onClick={() => setShowForm(true)}>+ Log Exception</button>
        </div>
      </div>
      <div className="card" style={{ overflow: "hidden" }}>
        <table>
          <thead>
            <tr>
              <th>Type</th>
              <th>Description</th>
              <th>Severity</th>
              <th>Status</th>
              <th>Assigned To</th>
              <th style={{ width: 180 }}>Actions</th>
              <th style={{ width: 60 }}></th>
            </tr>
          </thead>
          <tbody>
            {items.map((item) => (
              <tr key={item.id}>
                <td style={{ fontWeight: 600 }}>{item.exception_type}</td>
                <td style={{ fontSize: 13, color: "var(--slate)", maxWidth: 200, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{item.description}</td>
                <td><span className={`badge ${sevClass(item.severity)}`}>{item.severity}</span></td>
                <td><span className="badge" style={{ background: `${statusColor(item.status)}20`, color: statusColor(item.status), border: `1px solid ${statusColor(item.status)}` }}>{item.status}</span></td>
                <td style={{ fontSize: 13 }}>{item.assigned_to || "—"}</td>
                <td>
                  <div style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
                    {item.status === "Open" && (
                      <>
                        <button className="btn btn-ghost" style={{ padding: "2px 8px", fontSize: 11, color: "var(--gold-strong)" }} onClick={() => updateStatus(item, "In Progress")}>Accept</button>
                        <button className="btn btn-ghost" style={{ padding: "2px 8px", fontSize: 11, color: "var(--slate)" }} onClick={() => updateStatus(item, "Dismissed")}>Dismiss</button>
                      </>
                    )}
                    {item.status === "In Progress" && (
                      <button className="btn btn-ghost" style={{ padding: "2px 8px", fontSize: 11, color: "var(--success)" }} onClick={() => updateStatus(item, "Closed")}>Resolve</button>
                    )}
                    {item.status === "Dismissed" && <span style={{ fontSize: 11, color: "var(--slate-soft)" }}>—</span>}
                    {item.status === "Closed" && <span style={{ fontSize: 11, color: "var(--success)", fontWeight: 600 }}>✓ Closed</span>}
                  </div>
                </td>
                <td style={{ textAlign: "right" }}>
                  <button className="btn btn-ghost" style={{ padding: "3px 10px", fontSize: 12 }} onClick={() => del(`/api/modules/${SLUG}/exception_queue/${item.id}`).then(load)}>Delete</button>
                </td>
              </tr>
            ))}
            {items.length === 0 && <tr><td colSpan={7} style={{ textAlign: "center", padding: 28, color: "var(--slate-soft)" }}>No exceptions.</td></tr>}
          </tbody>
        </table>
      </div>
      {showForm && (
        <div style={{ position: "fixed", inset: 0, background: "rgba(15,23,42,0.45)", zIndex: 1000, display: "flex", alignItems: "center", justifyContent: "center" }}
          onClick={(e) => { if (e.target === e.currentTarget) setShowForm(false); }}>
          <div className="card" style={{ width: 520, padding: 24 }}>
            <form onSubmit={handleAdd}>
              <h3 style={{ marginBottom: 16 }}>Log Exception</h3>
              <div style={{ display: "grid", gap: 12 }}>
                <div style={{ display: "grid", gap: 12, gridTemplateColumns: "1fr 1fr" }}>
                  <div className="field"><label>Exception Type</label><input className="input" value={form.exception_type} onChange={(e) => setForm({ ...form, exception_type: e.target.value })} /></div>
                  <div className="field"><label>Severity</label><select className="select" value={form.severity} onChange={(e) => setForm({ ...form, severity: e.target.value })}><option>Low</option><option>Medium</option><option>High</option><option>Critical</option></select></div>
                </div>
                <div className="field"><label>Description</label><textarea className="input" rows={2} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></div>
                <div style={{ display: "grid", gap: 12, gridTemplateColumns: "1fr 1fr" }}>
                  <div className="field"><label>Assigned To</label><input className="input" value={form.assigned_to} onChange={(e) => setForm({ ...form, assigned_to: e.target.value })} /></div>
                  <div className="field"><label>Disposition</label><input className="input" value={form.disposition} onChange={(e) => setForm({ ...form, disposition: e.target.value })} /></div>
                </div>
                <div className="field"><label>Notes</label><textarea className="input" rows={2} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></div>
              </div>
              <div style={{ display: "flex", gap: 10, justifyContent: "flex-end", marginTop: 16 }}>
                <button type="button" className="btn btn-ghost" onClick={() => setShowForm(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary">Save</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

/* ═════════════════════════════════════════════════════════════════════════
   23  Working Papers & Evidence
   ═════════════════════════════════════════════════════════════════════════ */
interface WorkingPaper {
  id: number;
  title: string;
  reference: string;
  evidence_type: string;
  file_path: string;
  tick_marks: string;
  reviewed_by: string;
  reviewed_date?: string;
  status: string;
  notes: string;
}

export function WorkingPapers() {
  const [items, setItems] = useState<WorkingPaper[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const blankForm = { title: "", reference: "", evidence_type: "Document", file_path: "", tick_marks: "", reviewed_by: "", status: "Draft", notes: "" };
  const [form, setForm] = useState(blankForm);

  const load = () => get<WorkingPaper[]>(`/api/modules/${SLUG}/working_papers`).then(setItems).finally(() => setLoading(false));
  useEffect(() => { load(); }, []);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    await post(`/api/modules/${SLUG}/working_papers`, form);
    setShowForm(false);
    setForm(blankForm);
    load();
  };

  const advanceStatus = async (item: WorkingPaper) => {
    const next = item.status === "Draft" ? "Reviewed" : item.status === "Reviewed" ? "Approved" : "Approved";
    await patch(`/api/modules/${SLUG}/working_papers/${item.id}`, { ...item, status: next });
    load();
  };

  const statusClass = (s: string) => s === "Approved" ? "badge-success" : s === "Reviewed" ? "badge-gold" : "badge-slate";
  const statusColor = (s: string) => s === "Approved" ? "var(--success)" : s === "Reviewed" ? "var(--gold-strong)" : "var(--slate)";

  if (loading) return <p style={{ padding: 24, color: "var(--slate)" }}>Loading…</p>;

  return (
    <div>
      <div style={{ display: "flex", justifyContent: "flex-end", marginBottom: 16 }}>
        <div style={{ display: "flex", gap: 8 }}>
          <CsvImportButton
            endpoint="working_papers"
            columns={[
              { key: "title", label: "Title" },
              { key: "reference", label: "Reference" },
              { key: "evidence_type", label: "Type" },
              { key: "file_path", label: "File Path" },
              { key: "tick_marks", label: "Tick Marks" },
              { key: "reviewed_by", label: "Reviewed By" },
              { key: "status", label: "Status" },
              { key: "notes", label: "Notes" },
            ]}
            onDone={load}
          />
          <button className="btn btn-primary" onClick={() => setShowForm(true)}>+ Add Evidence</button>
        </div>
      </div>
      <div className="card" style={{ overflow: "hidden" }}>
        <table>
          <thead>
            <tr>
              <th>Title</th>
              <th>Reference</th>
              <th>Type</th>
              <th>Tick Marks</th>
              <th>Reviewed By</th>
              <th>Status</th>
              <th style={{ width: 100 }}>Actions</th>
              <th style={{ width: 60 }}></th>
            </tr>
          </thead>
          <tbody>
            {items.map((item) => (
              <tr key={item.id}>
                <td style={{ fontWeight: 600 }}>{item.title}</td>
                <td style={{ fontSize: 12, color: "var(--slate)" }}>{item.reference}</td>
                <td><span className="badge badge-slate">{item.evidence_type}</span></td>
                <td style={{ fontSize: 13 }}>{item.tick_marks || "—"}</td>
                <td style={{ fontSize: 13 }}>{item.reviewed_by || "—"}</td>
                <td><span className={`badge ${statusClass(item.status)}`}>{item.status}</span></td>
                <td>
                  {item.status !== "Approved" && (
                    <button className="btn btn-ghost" style={{ padding: "3px 10px", fontSize: 11, color: statusColor(item.status === "Draft" ? "var(--gold-strong)" : "var(--success)") }}
                      onClick={() => advanceStatus(item)}>
                      {item.status === "Draft" ? "Mark Reviewed" : "Approve"}
                    </button>
                  )}
                  {item.status === "Approved" && <span style={{ fontSize: 11, color: "var(--success)", fontWeight: 600 }}>✓ Signed off</span>}
                </td>
                <td style={{ textAlign: "right" }}>
                  <button className="btn btn-ghost" style={{ padding: "3px 10px", fontSize: 12 }} onClick={() => del(`/api/modules/${SLUG}/working_papers/${item.id}`).then(load)}>Delete</button>
                </td>
              </tr>
            ))}
            {items.length === 0 && <tr><td colSpan={8} style={{ textAlign: "center", padding: 28, color: "var(--slate-soft)" }}>No working papers.</td></tr>}
          </tbody>
        </table>
      </div>
      {showForm && (
        <div style={{ position: "fixed", inset: 0, background: "rgba(15,23,42,0.45)", zIndex: 1000, display: "flex", alignItems: "center", justifyContent: "center" }}
          onClick={(e) => { if (e.target === e.currentTarget) setShowForm(false); }}>
          <div className="card" style={{ width: 560, padding: 24 }}>
            <form onSubmit={handleAdd}>
              <h3 style={{ marginBottom: 16 }}>Add Evidence</h3>
              <div style={{ display: "grid", gap: 12, gridTemplateColumns: "1fr 1fr" }}>
                <div className="field" style={{ gridColumn: "1 / -1" }}><label>Title</label><input className="input" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></div>
                <div className="field"><label>Reference</label><input className="input" value={form.reference} onChange={(e) => setForm({ ...form, reference: e.target.value })} /></div>
                <div className="field"><label>Evidence Type</label><select className="select" value={form.evidence_type} onChange={(e) => setForm({ ...form, evidence_type: e.target.value })}><option>Document</option><option>Screenshot</option><option>Database Extract</option><option>Interview</option><option>Other</option></select></div>
                <div className="field"><label>File Path</label><input className="input" value={form.file_path} onChange={(e) => setForm({ ...form, file_path: e.target.value })} /></div>
                <div className="field"><label>Tick Marks</label><input className="input" value={form.tick_marks} onChange={(e) => setForm({ ...form, tick_marks: e.target.value })} /></div>
                <div className="field"><label>Reviewed By</label><input className="input" value={form.reviewed_by} onChange={(e) => setForm({ ...form, reviewed_by: e.target.value })} /></div>
                <div className="field" style={{ gridColumn: "1 / -1" }}><label>Notes</label><textarea className="input" rows={2} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></div>
              </div>
              <div style={{ display: "flex", gap: 10, justifyContent: "flex-end", marginTop: 16 }}>
                <button type="button" className="btn btn-ghost" onClick={() => setShowForm(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary">Save</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

/* ═════════════════════════════════════════════════════════════════════════
   24  Observation & Finding Log
   ═════════════════════════════════════════════════════════════════════════ */
interface FindingItem {
  id: number;
  finding_title: string;
  description: string;
  severity: string;
  category: string;
  status: string;
  raised_by: string;
  raised_date?: string;
  notes: string;
}

export function FindingLog() {
  const [items, setItems] = useState<FindingItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const blankForm = { finding_title: "", description: "", severity: "Medium", category: "Process", status: "Open", raised_by: "", notes: "" };
  const [form, setForm] = useState(blankForm);

  const load = () => get<FindingItem[]>(`/api/modules/${SLUG}/findings`).then(setItems).finally(() => setLoading(false));
  useEffect(() => { load(); }, []);

  const updateStatus = async (item: FindingItem, newStatus: string) => {
    await patch(`/api/modules/${SLUG}/findings/${item.id}`, { ...item, status: newStatus });
    load();
  };

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    await post(`/api/modules/${SLUG}/findings`, form);
    setShowForm(false);
    setForm(blankForm);
    load();
  };

  const sevClass = (s: string) => s === "Critical" ? "badge-danger" : s === "High" ? "badge-gold" : "badge-slate";
  const statusColor = (s: string) => s === "Open" ? "var(--danger)" : s === "In Progress" ? "var(--gold-strong)" : "var(--success)";

  if (loading) return <p style={{ padding: 24, color: "var(--slate)" }}>Loading…</p>;

  return (
    <div>
      <div style={{ display: "flex", justifyContent: "flex-end", marginBottom: 16 }}>
        <div style={{ display: "flex", gap: 8 }}>
          <CsvImportButton
            endpoint="findings"
            columns={[
              { key: "finding_title", label: "Finding" },
              { key: "description", label: "Description" },
              { key: "severity", label: "Severity" },
              { key: "category", label: "Category" },
              { key: "status", label: "Status" },
              { key: "raised_by", label: "Raised By" },
              { key: "notes", label: "Notes" },
            ]}
            onDone={load}
          />
          <button className="btn btn-primary" onClick={() => setShowForm(true)}>+ Raise Finding</button>
        </div>
      </div>
      <div className="card" style={{ overflow: "hidden" }}>
        <table>
          <thead>
            <tr>
              <th>Finding</th>
              <th>Category</th>
              <th>Severity</th>
              <th>Status</th>
              <th>Raised By</th>
              <th>Date</th>
              <th style={{ width: 180 }}>Actions</th>
              <th style={{ width: 60 }}></th>
            </tr>
          </thead>
          <tbody>
            {items.map((item) => (
              <tr key={item.id}>
                <td style={{ fontWeight: 600, maxWidth: 180, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{item.finding_title}</td>
                <td><span className="badge badge-slate">{item.category}</span></td>
                <td><span className={`badge ${sevClass(item.severity)}`}>{item.severity}</span></td>
                <td><span className="badge" style={{ background: `${statusColor(item.status)}20`, color: statusColor(item.status), border: `1px solid ${statusColor(item.status)}` }}>{item.status}</span></td>
                <td style={{ fontSize: 13 }}>{item.raised_by || "—"}</td>
                <td style={{ fontSize: 12, color: "var(--slate)" }}>{item.raised_date ? fmtDate(item.raised_date) : "—"}</td>
                <td>
                  <div style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
                    {item.status === "Open" && (
                      <button className="btn btn-ghost" style={{ padding: "2px 8px", fontSize: 11, color: "var(--gold-strong)" }} onClick={() => updateStatus(item, "In Progress")}>Accept & Investigate</button>
                    )}
                    {item.status === "In Progress" && (
                      <button className="btn btn-ghost" style={{ padding: "2px 8px", fontSize: 11, color: "var(--success)" }} onClick={() => updateStatus(item, "Closed")}>Close</button>
                    )}
                    {item.status === "Closed" && <span style={{ fontSize: 11, color: "var(--success)", fontWeight: 600 }}>✓ Closed</span>}
                    {item.status === "Dismissed" && <span style={{ fontSize: 11, color: "var(--slate-soft)" }}>Dismissed</span>}
                  </div>
                </td>
                <td style={{ textAlign: "right" }}>
                  <button className="btn btn-ghost" style={{ padding: "3px 10px", fontSize: 12 }} onClick={() => del(`/api/modules/${SLUG}/findings/${item.id}`).then(load)}>Delete</button>
                </td>
              </tr>
            ))}
            {items.length === 0 && <tr><td colSpan={8} style={{ textAlign: "center", padding: 28, color: "var(--slate-soft)" }}>No findings logged.</td></tr>}
          </tbody>
        </table>
      </div>
      {showForm && (
        <div style={{ position: "fixed", inset: 0, background: "rgba(15,23,42,0.45)", zIndex: 1000, display: "flex", alignItems: "center", justifyContent: "center" }}
          onClick={(e) => { if (e.target === e.currentTarget) setShowForm(false); }}>
          <div className="card" style={{ width: 560, padding: 24 }}>
            <form onSubmit={handleAdd}>
              <h3 style={{ marginBottom: 16 }}>Raise Finding</h3>
              <div style={{ display: "grid", gap: 12, gridTemplateColumns: "1fr 1fr" }}>
                <div className="field" style={{ gridColumn: "1 / -1" }}><label>Finding Title</label><input className="input" value={form.finding_title} onChange={(e) => setForm({ ...form, finding_title: e.target.value })} /></div>
                <div className="field" style={{ gridColumn: "1 / -1" }}><label>Description</label><textarea className="input" rows={2} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></div>
                <div className="field"><label>Severity</label><select className="select" value={form.severity} onChange={(e) => setForm({ ...form, severity: e.target.value })}><option>Low</option><option>Medium</option><option>High</option><option>Critical</option></select></div>
                <div className="field"><label>Category</label><select className="select" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}><option>Process</option><option>System</option><option>People</option><option>External</option></select></div>
                <div className="field"><label>Raised By</label><input className="input" value={form.raised_by} onChange={(e) => setForm({ ...form, raised_by: e.target.value })} /></div>
                <div className="field"><label>Status</label><select className="select" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}><option>Open</option><option>In Progress</option><option>Closed</option><option>Dismissed</option></select></div>
                <div className="field" style={{ gridColumn: "1 / -1" }}><label>Notes</label><textarea className="input" rows={2} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></div>
              </div>
              <div style={{ display: "flex", gap: 10, justifyContent: "flex-end", marginTop: 16 }}>
                <button type="button" className="btn btn-ghost" onClick={() => setShowForm(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary">Save</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

/* ═════════════════════════════════════════════════════════════════════════
   25  Remediation / Action Tracker
   ═════════════════════════════════════════════════════════════════════════ */
interface RemediationItem {
  id: number;
  action_title: string;
  description: string;
  finding_ref: string;
  owner: string;
  due_date?: string;
  status: string;
  priority: string;
  retest_status: string;
  notes: string;
}

export function RemediationTracker() {
  const [items, setItems] = useState<RemediationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const blankForm = { action_title: "", description: "", finding_ref: "", owner: "", due_date: "", status: "Open", priority: "Medium", retest_status: "Pending", notes: "" };
  const [form, setForm] = useState(blankForm);

  const load = () => get<RemediationItem[]>(`/api/modules/${SLUG}/remediation`).then(setItems).finally(() => setLoading(false));
  useEffect(() => { load(); }, []);

  const updateStatus = async (item: RemediationItem, newStatus: string) => {
    await patch(`/api/modules/${SLUG}/remediation/${item.id}`, { ...item, status: newStatus });
    load();
  };

  const updateRetest = async (item: RemediationItem, newRetest: string) => {
    await patch(`/api/modules/${SLUG}/remediation/${item.id}`, { ...item, retest_status: newRetest });
    load();
  };

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    await post(`/api/modules/${SLUG}/remediation`, form);
    setShowForm(false);
    setForm(blankForm);
    load();
  };

  const prioClass = (p: string) => p === "Critical" ? "badge-danger" : p === "High" ? "badge-gold" : "badge-slate";
  const statusColor = (s: string) => s === "Open" ? "var(--danger)" : s === "In Progress" ? "var(--gold-strong)" : s === "Completed" ? "var(--success)" : "var(--slate)";
  const retestClass = (r: string) => r === "Failed" ? "badge-danger" : r === "Passed" ? "badge-success" : "badge-slate";

  if (loading) return <p style={{ padding: 24, color: "var(--slate)" }}>Loading…</p>;

  return (
    <div>
      <div style={{ display: "flex", justifyContent: "flex-end", marginBottom: 16 }}>
        <div style={{ display: "flex", gap: 8 }}>
          <CsvImportButton
            endpoint="remediation"
            columns={[
              { key: "action_title", label: "Action" },
              { key: "description", label: "Description" },
              { key: "finding_ref", label: "Finding Ref" },
              { key: "owner", label: "Owner" },
              { key: "status", label: "Status" },
              { key: "priority", label: "Priority" },
              { key: "retest_status", label: "Retest" },
              { key: "notes", label: "Notes" },
            ]}
            onDone={load}
          />
          <button className="btn btn-primary" onClick={() => setShowForm(true)}>+ Add Action</button>
        </div>
      </div>
      <div className="card" style={{ overflow: "auto" }}>
        <table>
          <thead>
            <tr>
              <th>Action</th>
              <th>Finding Ref</th>
              <th>Owner</th>
              <th>Due Date</th>
              <th>Priority</th>
              <th>Status</th>
              <th>Retest</th>
              <th style={{ width: 160 }}>Actions</th>
              <th style={{ width: 60 }}></th>
            </tr>
          </thead>
          <tbody>
            {items.map((item) => {
              const isOverdue = item.due_date && new Date(item.due_date) < new Date() && item.status !== "Completed" && item.status !== "Closed";
              return (
                <tr key={item.id}>
                  <td style={{ fontWeight: 600, maxWidth: 160, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{item.action_title}</td>
                  <td style={{ fontSize: 12, color: "var(--slate)" }}>{item.finding_ref || "—"}</td>
                  <td>{item.owner}</td>
                  <td style={{ color: isOverdue ? "var(--danger)" : "inherit", fontWeight: isOverdue ? 600 : 400 }}>
                    {item.due_date ? fmtDate(item.due_date) : "—"}
                    {isOverdue && <span style={{ marginLeft: 4, fontSize: 11 }}>⚠</span>}
                  </td>
                  <td><span className={`badge ${prioClass(item.priority)}`}>{item.priority}</span></td>
                  <td><span className="badge" style={{ background: `${statusColor(item.status)}20`, color: statusColor(item.status), border: `1px solid ${statusColor(item.status)}` }}>{item.status}</span></td>
                  <td><span className={`badge ${retestClass(item.retest_status)}`}>{item.retest_status}</span></td>
                  <td>
                    <div style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
                      {item.status === "Open" && (
                        <button className="btn btn-ghost" style={{ padding: "2px 8px", fontSize: 11, color: "var(--gold-strong)" }} onClick={() => updateStatus(item, "In Progress")}>Start</button>
                      )}
                      {item.status === "In Progress" && (
                        <button className="btn btn-ghost" style={{ padding: "2px 8px", fontSize: 11, color: "var(--success)" }} onClick={() => updateStatus(item, "Completed")}>Complete</button>
                      )}
                      {item.status === "Completed" && (
                        <button className="btn btn-ghost" style={{ padding: "2px 8px", fontSize: 11, color: "var(--slate)" }} onClick={() => updateStatus(item, "Closed")}>Close</button>
                      )}
                      {item.status === "Completed" && (
                        <select className="select" style={{ fontSize: 11, padding: "2px 4px", width: "auto" }} value={item.retest_status}
                          onChange={(e) => updateRetest(item, e.target.value)}>
                          <option>Pending</option><option>Passed</option><option>Failed</option>
                        </select>
                      )}
                    </div>
                  </td>
                  <td style={{ textAlign: "right" }}>
                    <button className="btn btn-ghost" style={{ padding: "3px 10px", fontSize: 12 }} onClick={() => del(`/api/modules/${SLUG}/remediation/${item.id}`).then(load)}>Delete</button>
                  </td>
                </tr>
              );
            })}
            {items.length === 0 && <tr><td colSpan={9} style={{ textAlign: "center", padding: 28, color: "var(--slate-soft)" }}>No remediation actions.</td></tr>}
          </tbody>
        </table>
      </div>
      {showForm && (
        <div style={{ position: "fixed", inset: 0, background: "rgba(15,23,42,0.45)", zIndex: 1000, display: "flex", alignItems: "center", justifyContent: "center" }}
          onClick={(e) => { if (e.target === e.currentTarget) setShowForm(false); }}>
          <div className="card" style={{ width: 560, padding: 24 }}>
            <form onSubmit={handleAdd}>
              <h3 style={{ marginBottom: 16 }}>Add Remediation Action</h3>
              <div style={{ display: "grid", gap: 12, gridTemplateColumns: "1fr 1fr" }}>
                <div className="field" style={{ gridColumn: "1 / -1" }}><label>Action Title</label><input className="input" value={form.action_title} onChange={(e) => setForm({ ...form, action_title: e.target.value })} /></div>
                <div className="field" style={{ gridColumn: "1 / -1" }}><label>Description</label><textarea className="input" rows={2} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></div>
                <div className="field"><label>Finding Ref</label><input className="input" value={form.finding_ref} onChange={(e) => setForm({ ...form, finding_ref: e.target.value })} /></div>
                <div className="field"><label>Owner</label><input className="input" value={form.owner} onChange={(e) => setForm({ ...form, owner: e.target.value })} /></div>
                <div className="field"><label>Due Date</label><input className="input" type="date" value={form.due_date} onChange={(e) => setForm({ ...form, due_date: e.target.value })} /></div>
                <div className="field"><label>Priority</label><select className="select" value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })}><option>Low</option><option>Medium</option><option>High</option><option>Critical</option></select></div>
                <div className="field" style={{ gridColumn: "1 / -1" }}><label>Notes</label><textarea className="input" rows={2} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></div>
              </div>
              <div style={{ display: "flex", gap: 10, justifyContent: "flex-end", marginTop: 16 }}>
                <button type="button" className="btn btn-ghost" onClick={() => setShowForm(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary">Save</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

/* ── Shell component registry ─────────────────────────────────────────── */
export const SHELL_COMPONENTS: Record<number, React.FC> = {
  16: DashboardKPI,
  17: ScopeAudit,
  18: RCM,
  19: TestRuleLibrary,
  20: DataSourceSetup,
  21: SamplingBuilder,
  22: ExceptionQueue,
  23: WorkingPapers,
  24: FindingLog,
  25: RemediationTracker,
};
