import React, { useEffect, useState } from "react";
import { get, put, del, post } from "../../../lib/api";

interface Props {
  subpage: string;
  title: string;
  description: string;
}

interface DashboardStats {
  risk_index: number;
  matched_balances: number;
  open_differences: number;
  closed_issues: number;
  pending_eliminations: number;
  currency_exposure: number;
  nci_summary: number;
  goodwill_summary: number;
}

interface ExceptionItem {
  id: number;
  sub_page: string;
  rule_violated: string;
  severity: string;
  status: string;
  notes: string;
}

export default function StandardAuditShellView({ subpage, title, description }: Props) {
  const [stats, setStats] = useState<DashboardStats>({
    risk_index: 12,
    matched_balances: 98,
    open_differences: 2,
    closed_issues: 8,
    pending_eliminations: 3,
    currency_exposure: 150000,
    nci_summary: 450000,
    goodwill_summary: 850000,
  });
  const [exceptions, setExceptions] = useState<ExceptionItem[]>([]);
  const [loading, setLoading] = useState(true);

  // Connectors State
  const [connectorStatus, setConnectorStatus] = useState<Record<string, string>>({
    sap_general_ledger: "Connected",
    oracle_receivables: "Connected",
    rbi_exchange_rates_api: "Connected",
    ecb_forex_rates: "Connected"
  });

  // Sampling States
  const [populationSize, setPopulationSize] = useState(1500);
  const [confidenceLevel, setConfidenceLevel] = useState("95%");
  const [marginOfError, setMarginOfError] = useState("5%");
  const [samplingMethod, setSamplingMethod] = useState("Statistical Random");
  const [sampleList, setSampleList] = useState<{ id: string; desc: string; amount: number; status: string }[]>([]);

  const fetchData = async () => {
    setLoading(true);
    try {
      const summary = await get<DashboardStats>("/api/modules/inter_company_consolidation/dashboard-summary");
      setStats(summary);

      const exData = await get<ExceptionItem[]>("/api/modules/inter_company_consolidation/exceptions");
      setExceptions(exData);
    } catch (err) {
      console.error("Failed to fetch dashboard/exception data", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [subpage]);

  const updateExceptionStatus = async (id: number, currentStatus: string) => {
    const nextStatus = currentStatus === "Open" ? "Under Review" : currentStatus === "Under Review" ? "Resolved" : "Open";
    try {
      await put(`/api/modules/inter_company_consolidation/exceptions/${id}`, { status: nextStatus });
      fetchData();
    } catch (err) {
      alert("Failed to update status: " + err);
    }
  };

  const deleteException = async (id: number) => {
    if (!confirm("Remove this exception from queue?")) return;
    try {
      await del(`/api/modules/inter_company_consolidation/exceptions/${id}`);
      fetchData();
    } catch (err) {
      alert("Failed to delete exception: " + err);
    }
  };

  const handleGenerateSamples = () => {
    const descriptions = [
      "Intercompany Stock Transfer - invoice #2930",
      "Subsidiary Interest Payment - ref #940392",
      "Reimbursement of shared services cost",
      "Parent investment in Subsidiary GmbH",
      "Dividend remittance from USA Inc",
    ];

    const samples = Array.from({ length: 5 }, (_, i) => ({
      id: `TX-2026-${2000 + i}`,
      desc: descriptions[Math.floor(Math.random() * descriptions.length)],
      amount: Math.floor(Math.random() * 500000) + 10000,
      status: Math.random() > 0.8 ? "Variance Detected" : "Matched"
    }));
    setSampleList(samples);
  };

  const getSeverityBadge = (sev: string) => {
    if (sev === "High") return "badge-danger";
    if (sev === "Medium") return "badge-gold";
    return "badge-slate";
  };

  const getStatusBadge = (st: string) => {
    if (st === "Resolved") return "badge-success";
    if (st === "Under Review") return "badge-gold";
    return "badge-danger";
  };

  const renderDashboard = () => (
    <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
      {/* KPIs Grid */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 20 }}>
        <div className="card" style={{ padding: 20, textAlign: "center" }}>
          <span style={{ fontSize: 12, color: "var(--slate)", fontWeight: 600, textTransform: "uppercase" }}>Audit Risk Score</span>
          <h2 style={{ fontSize: 32, color: stats.risk_index > 50 ? "var(--danger)" : stats.risk_index > 20 ? "var(--gold-strong)" : "var(--success)", margin: "8px 0" }}>
            {stats.risk_index.toFixed(0)}%
          </h2>
          <span style={{ fontSize: 11, color: "var(--slate-soft)" }}>
            {stats.risk_index > 50 ? "⚠️ Critical Risk Level" : stats.risk_index > 20 ? "⚡ Medium Risk Level" : "✓ Low Risk Level"}
          </span>
        </div>

        <div className="card" style={{ padding: 20, textAlign: "center" }}>
          <span style={{ fontSize: 12, color: "var(--slate)", fontWeight: 600, textTransform: "uppercase" }}>Matched Balances</span>
          <h2 style={{ fontSize: 32, color: "var(--navy)", margin: "8px 0" }}>{stats.matched_balances.toFixed(0)}%</h2>
          <span style={{ fontSize: 11, color: "var(--slate-soft)" }}>IC Accounts Reconciled</span>
        </div>

        <div className="card" style={{ padding: 20, textAlign: "center" }}>
          <span style={{ fontSize: 12, color: "var(--slate)", fontWeight: 600, textTransform: "uppercase" }}>Open Differences</span>
          <h2 style={{ fontSize: 32, color: stats.open_differences > 0 ? "var(--danger)" : "var(--navy)", margin: "8px 0" }}>
            {stats.open_differences}
          </h2>
          <span style={{ fontSize: 11, color: "var(--slate-soft)" }}>Reconciliations under audit</span>
        </div>

        <div className="card" style={{ padding: 20, textAlign: "center" }}>
          <span style={{ fontSize: 12, color: "var(--slate)", fontWeight: 600, textTransform: "uppercase" }}>Pending Eliminations</span>
          <h2 style={{ fontSize: 32, color: "var(--gold-strong)", margin: "8px 0" }}>{stats.pending_eliminations}</h2>
          <span style={{ fontSize: 11, color: "var(--slate-soft)" }}>Unposted consolidation journals</span>
        </div>
      </div>

      {/* Analytics Summary */}
      <div style={{ display: "grid", gridTemplateColumns: "1.25fr 1fr", gap: 24 }}>
        <div className="card" style={{ padding: 24 }}>
          <h3 style={{ color: "var(--navy)", fontSize: 16, marginBottom: 16 }}>Consolidation Balance Trend</h3>
          <div style={{ height: 200, display: "flex", alignItems: "flex-end", gap: 30, justifyContent: "space-around", padding: "10px 0" }}>
            {[
              { m: "Q1 FY25", r: 42 }, { m: "Q2 FY25", r: 35 }, { m: "Q3 FY25", r: 20 },
              { m: "Q4 FY25", r: 15 }, { m: "Q1 FY26", r: 12 }, { m: "Q2 FY26", r: stats.risk_index }
            ].map((bar, idx) => (
              <div key={idx} style={{ display: "flex", flexDirection: "column", alignItems: "center", flex: 1 }}>
                <div style={{
                  height: `${Math.max(bar.r * 1.5, 6)}px`,
                  width: "100%",
                  maxWidth: 40,
                  background: bar.r > 30 ? "var(--danger)" : "var(--navy)",
                  borderRadius: "4px 4px 0 0",
                  transition: "height 0.3s ease"
                }} title={`Risk: ${bar.r}%`} />
                <span style={{ fontSize: 12, color: "var(--slate)", marginTop: 8 }}>{bar.m}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="card" style={{ padding: 24 }}>
          <h3 style={{ color: "var(--navy)", fontSize: 16, marginBottom: 14 }}>Currency Translation Exposure</h3>
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <div style={{ display: "flex", justifyContent: "space-between", paddingBottom: 8, borderBottom: "1px solid var(--line)" }}>
              <span>Total FX translation reserve:</span>
              <strong>₹{stats.goodwill_summary.toLocaleString()}</strong>
            </div>
            <div style={{ display: "flex", justifyContent: "space-between", paddingBottom: 8, borderBottom: "1px solid var(--line)" }}>
              <span>NCI carrying value:</span>
              <strong>₹{stats.nci_summary.toLocaleString()}</strong>
            </div>
            <div style={{ display: "flex", justifyContent: "space-between" }}>
              <span>FX Translation Gain/Loss:</span>
              <strong style={{ color: "var(--success)" }}>₹{stats.currency_exposure.toLocaleString()}</strong>
            </div>
          </div>
        </div>
      </div>
    </div>
  );

  const renderScopeUniverse = () => (
    <div className="card" style={{ padding: 24 }}>
      <h3 style={{ color: "var(--navy)", fontSize: 16, marginBottom: 14 }}>Auditable consolidation boundaries</h3>
      <table style={{ marginTop: 12 }}>
        <thead>
          <tr>
            <th>Group Entity</th>
            <th>Type</th>
            <th>Ownership %</th>
            <th>Reconciliation Status</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td style={{ fontWeight: 600 }}>Cap Corp Germany GmbH</td>
            <td>Subsidiary</td>
            <td>80.00%</td>
            <td><span className="badge badge-success">Reconciled</span></td>
          </tr>
          <tr>
            <td style={{ fontWeight: 600 }}>Cap Corp USA Inc</td>
            <td>Subsidiary</td>
            <td>100.00%</td>
            <td><span className="badge badge-success">Reconciled</span></td>
          </tr>
          <tr>
            <td style={{ fontWeight: 600 }}>Cap Corp India Pvt Ltd</td>
            <td>Joint Venture</td>
            <td>50.00%</td>
            <td><span className="badge badge-gold">Under Review</span></td>
          </tr>
        </tbody>
      </table>
    </div>
  );

  const renderRCM = () => (
    <div className="card" style={{ padding: 24 }}>
      <h3 style={{ color: "var(--navy)", fontSize: 16, marginBottom: 14 }}>Risk & Control Matrix (RCM)</h3>
      <table style={{ marginTop: 12 }}>
        <thead>
          <tr>
            <th>Risk Description</th>
            <th>Control Activity</th>
            <th>Assertion</th>
            <th>Control Owner</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td style={{ fontWeight: 600, color: "var(--danger)" }}>Intercompany transactions are not eliminated, leading to overstated group revenues.</td>
            <td>Automatic match routines and monthly elimination journal checks.</td>
            <td>Accuracy, Completeness</td>
            <td>Comptroller</td>
          </tr>
          <tr>
            <td style={{ fontWeight: 600, color: "var(--danger)" }}>Incorrect foreign currency translation rates applied.</td>
            <td>Automatic daily ECB/RBI feed validation.</td>
            <td>Valuation</td>
            <td>Treasury Lead</td>
          </tr>
        </tbody>
      </table>
    </div>
  );

  const renderExceptionQueue = () => (
    <div className="card" style={{ padding: 24 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
        <div>
          <h3 style={{ color: "var(--navy)", fontSize: 16 }}>Exceptions & Red-Flag Queue</h3>
          <p style={{ fontSize: 12.5, color: "var(--slate)" }}>Review discrepancies or elimination issues flagged during audit runs.</p>
        </div>
      </div>
      <table style={{ marginTop: 12 }}>
        <thead>
          <tr>
            <th>Domain Page</th>
            <th>Rule Violated</th>
            <th>Severity</th>
            <th>Status</th>
            <th>Notes</th>
            <th style={{ width: 140, textAlign: "right" }}>Actions</th>
          </tr>
        </thead>
        <tbody>
          {exceptions.map((ex) => (
            <tr key={ex.id}>
              <td style={{ fontWeight: 600, color: "var(--navy)" }}>{ex.sub_page}</td>
              <td style={{ color: "var(--danger)" }}>{ex.rule_violated}</td>
              <td><span className={`badge ${getSeverityBadge(ex.severity)}`}>{ex.severity}</span></td>
              <td><span className={`badge ${getStatusBadge(ex.status)}`}>{ex.status}</span></td>
              <td style={{ fontSize: 12.5, color: "var(--slate)" }}>{ex.notes || "—"}</td>
              <td style={{ textAlign: "right" }}>
                <button className="btn btn-ghost" style={{ padding: "5px 10px", fontSize: 12, marginRight: 6 }} onClick={() => updateExceptionStatus(ex.id, ex.status)}>
                  {ex.status === "Open" ? "Investigate" : "Resolve"}
                </button>
                <button className="btn btn-ghost" style={{ padding: "5px 8px", color: "var(--danger)" }} onClick={() => deleteException(ex.id)}>🗑️</button>
              </td>
            </tr>
          ))}
          {exceptions.length === 0 && (
            <tr>
              <td colSpan={6} style={{ textAlign: "center", padding: 32, color: "var(--slate)" }}>
                No active anomalies in the queue.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );

  const renderSamplingBuilder = () => (
    <div style={{ display: "grid", gap: 24, gridTemplateColumns: "1fr 1.25fr" }}>
      <div className="card" style={{ padding: 24 }}>
        <h3 style={{ color: "var(--navy)", fontSize: 16, marginBottom: 16 }}>Audit Sampling Builder</h3>
        <div className="field">
          <label>Total Population Size (Transactions count)</label>
          <input type="number" className="input" value={populationSize} onChange={(e) => setPopulationSize(Number(e.target.value))} />
        </div>
        <div className="field" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
          <div>
            <label>Confidence Level</label>
            <select className="select" value={confidenceLevel} onChange={(e) => setConfidenceLevel(e.target.value)}>
              <option value="90%">90%</option>
              <option value="95%">95%</option>
              <option value="99%">99%</option>
            </select>
          </div>
          <div>
            <label>Margin of Error</label>
            <select className="select" value={marginOfError} onChange={(e) => setMarginOfError(e.target.value)}>
              <option value="10%">10%</option>
              <option value="5%">5%</option>
              <option value="2%">2%</option>
            </select>
          </div>
        </div>
        <div className="field">
          <label>Sampling Methodology</label>
          <select className="select" value={samplingMethod} onChange={(e) => setSamplingMethod(e.target.value)}>
            <option value="Statistical Random">Statistical Random Selection</option>
            <option value="Systematic Interval">Systematic Interval Selection</option>
            <option value="Judgmental Key-Item">Judgmental / Risk-Based Sample</option>
          </select>
        </div>
        <button className="btn btn-primary btn-block" onClick={handleGenerateSamples}>Generate Audit Sample</button>
      </div>

      <div className="card" style={{ padding: 24 }}>
        <h3 style={{ color: "var(--navy)", fontSize: 16, marginBottom: 14 }}>Sample Output List</h3>
        <table style={{ marginTop: 12 }}>
          <thead>
            <tr>
              <th>ID</th>
              <th>Description</th>
              <th>Amount</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {sampleList.map((samp) => (
              <tr key={samp.id}>
                <td style={{ fontWeight: 600 }}>{samp.id}</td>
                <td>{samp.desc}</td>
                <td>₹{samp.amount.toLocaleString()}</td>
                <td><span className={`badge ${samp.status === "Matched" ? "badge-success" : "badge-danger"}`}>{samp.status}</span></td>
              </tr>
            ))}
            {sampleList.length === 0 && (
              <tr>
                <td colSpan={4} style={{ textAlign: "center", padding: 32, color: "var(--slate)" }}>
                  Click "Generate Audit Sample" to run selection.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );

  const renderDataSources = () => (
    <div className="card" style={{ padding: 24 }}>
      <h3 style={{ color: "var(--navy)", fontSize: 16, marginBottom: 14 }}>Data Source & System Connector Setup</h3>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
        {Object.entries(connectorStatus).map(([connector, stat]) => (
          <div key={connector} style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            padding: "16px 20px",
            border: "1px solid var(--line)",
            borderRadius: "var(--radius-sm)",
            background: stat === "Connected" ? "var(--success-tint)" : "var(--canvas)"
          }}>
            <div>
              <strong style={{ display: "block", color: "var(--navy)", textTransform: "capitalize" }}>
                {connector.replace(/_/g, " ")}
              </strong>
            </div>
            <button className={`badge ${stat === "Connected" ? "badge-success" : "badge-slate"}`} style={{ border: "none" }}>
              {stat}
            </button>
          </div>
        ))}
      </div>
    </div>
  );

  const renderGenericPlaceholder = () => (
    <div className="card" style={{ padding: 36, textAlign: "center" }}>
      <span style={{ fontSize: 48 }}>📋</span>
      <h3 style={{ color: "var(--navy)", fontSize: 18, marginTop: 14, marginBottom: 6 }}>{title} Workspace</h3>
      <p style={{ fontSize: 13.5, color: "var(--slate)", maxWidth: 500, margin: "0 auto 16px auto" }}>
        {description}. Injected audit context: <strong>Module 29 (Intercompany & Consolidation)</strong>.
      </p>
    </div>
  );

  switch (subpage) {
    case "module_dashboard":
      return renderDashboard();
    case "scope_universe":
      return renderScopeUniverse();
    case "risk_control_matrix":
      return renderRCM();
    case "exception_queue":
      return renderExceptionQueue();
    case "sampling_builder":
      return renderSamplingBuilder();
    case "data_sources":
      return renderDataSources();
    default:
      return renderGenericPlaceholder();
  }
}
