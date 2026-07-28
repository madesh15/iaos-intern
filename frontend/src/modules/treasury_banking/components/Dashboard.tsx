import { useEffect, useState } from "react";
import { get, post } from "../../../lib/api";
import { SLUG, type ModuleDashboard, type TestResult } from "../types";

export default function Dashboard({ onNavigate }: { onNavigate: (tab: string) => void }) {
  const [dash, setDash] = useState<ModuleDashboard | null>(null);
  const [results, setResults] = useState<TestResult[]>([]);
  const [running, setRunning] = useState(false);
  const [loading, setLoading] = useState(true);

  async function refresh() {
    try {
      const [d, r] = await Promise.all([
        get<ModuleDashboard>(`/api/modules/${SLUG}/dashboard`),
        get<TestResult[]>(`/api/modules/${SLUG}/tests/results`),
      ]);
      setDash(d);
      setResults(r);
    } catch { /* empty */ }
    setLoading(false);
  }

  useEffect(() => { refresh(); }, []);

  async function runAll() {
    setRunning(true);
    await post(`/api/modules/${SLUG}/tests/run-all`);
    await refresh();
    setRunning(false);
  }

  if (loading) return <p style={{ padding: 18 }}>Loading...</p>;
  if (!dash) return <p className="alert alert-danger">Failed to load dashboard.</p>;

  const riskColor = dash.overall_risk_score > 70 ? "var(--danger)" :
    dash.overall_risk_score > 40 ? "var(--gold)" : "var(--success)";

  return (
    <div>
      <div className="tb-actions">
        <button className="btn btn-primary" onClick={runAll} disabled={running}>
          {running ? "Running all tests..." : "Run All 15 Tests"}
        </button>
      </div>

      <div className="tb-stats">
        <div className="tb-stat">
          <div className="tb-stat-label">Bank Accounts</div>
          <div className="tb-stat-value">{dash.total_bank_accounts}</div>
          <div className="tb-stat-sub">In scope</div>
        </div>
        <div className="tb-stat">
          <div className="tb-stat-label">Open Exceptions</div>
          <div className="tb-stat-value" style={{ color: dash.total_exceptions_open > 0 ? "var(--danger)" : "var(--success)" }}>
            {dash.total_exceptions_open}
          </div>
          <div className="tb-stat-sub">{dash.total_exceptions_resolved} resolved</div>
        </div>
        <div className="tb-stat">
          <div className="tb-stat-label">Test Coverage</div>
          <div className="tb-stat-value">{dash.test_coverage_pct}%</div>
          <div className="tb-stat-sub">of 15 tests executed</div>
        </div>
        <div className="tb-stat">
          <div className="tb-stat-label">Overall Risk Score</div>
          <div className="tb-stat-value" style={{ color: riskColor }}>
            {dash.overall_risk_score}
          </div>
          <div className="tb-risk-bar">
            <div className="tb-risk-fill" style={{ width: `${Math.min(dash.overall_risk_score, 100)}%`, background: riskColor }} />
          </div>
        </div>
      </div>

      <div className="tb-grid-2" style={{ marginBottom: 24 }}>
        <div className="tb-card">
          <div className="tb-card-head"><h4>Risk Score by Test</h4></div>
          <div className="tb-card-body">
            {dash.risk_by_test.length === 0 && <p style={{ color: "var(--slate)", fontSize: 13 }}>No tests run yet.</p>}
            {dash.risk_by_test.map((t) => {
              const c = t.risk_score > 70 ? "var(--danger)" : t.risk_score > 40 ? "var(--gold)" : "var(--success)";
              return (
                <div key={t.test_id} style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 10 }}>
                  <span style={{ fontFamily: "monospace", fontSize: 12, fontWeight: 700, color: "var(--gold-strong)", width: 50 }}>{t.test_id}</span>
                  <span style={{ fontSize: 13, flex: 1, color: "var(--ink)" }}>{t.test_name}</span>
                  <div className="tb-risk-bar" style={{ width: 120 }}>
                    <div className="tb-risk-fill" style={{ width: `${Math.min(t.risk_score, 100)}%`, background: c }} />
                  </div>
                  <span style={{ fontSize: 12, fontWeight: 700, color: c, width: 36, textAlign: "right" }}>{t.risk_score}</span>
                </div>
              );
            })}
          </div>
        </div>

        <div className="tb-card">
          <div className="tb-card-head"><h4>Reconciliation Ageing Buckets</h4></div>
          <div className="tb-card-body">
            {Object.entries(dash.ageing_bucket_summary).map(([bucket, count]) => (
              <div key={bucket} style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 10 }}>
                <span style={{ fontSize: 13, fontWeight: 600, width: 50, color: "var(--slate)" }}>{bucket}</span>
                <div className="tb-risk-bar" style={{ flex: 1 }}>
                  <div className="tb-risk-fill" style={{
                    width: `${dash.total_bank_accounts > 0 ? (count / Math.max(...Object.values(dash.ageing_bucket_summary), 1)) * 100 : 0}%`,
                    background: bucket === "90+" ? "var(--danger)" : bucket === "61-90" ? "var(--gold)" : "var(--success)",
                  }} />
                </div>
                <span style={{ fontSize: 13, fontWeight: 700, width: 30, textAlign: "right" }}>{count}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="tb-card" style={{ marginBottom: 24 }}>
        <div className="tb-card-head">
          <h4>Top Open Exceptions</h4>
          <button className="btn btn-ghost" style={{ fontSize: 12, padding: "6px 12px" }} onClick={() => onNavigate("exceptions")}>
            View All
          </button>
        </div>
        <div className="tb-card-body" style={{ padding: 0 }}>
          <div className="tb-table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Test</th>
                  <th>Entity</th>
                  <th>Account</th>
                  <th>Reason</th>
                  <th style={{ textAlign: "right" }}>Amount</th>
                  <th>Risk</th>
                  <th>Date</th>
                </tr>
              </thead>
              <tbody>
                {dash.top_exceptions.length === 0 && (
                  <tr><td colSpan={7} style={{ color: "var(--slate)" }}>No open exceptions.</td></tr>
                )}
                {dash.top_exceptions.map((e) => (
                  <tr key={e.id}>
                    <td><span style={{ fontFamily: "monospace", fontSize: 12, fontWeight: 700, color: "var(--gold-strong)" }}>{e.test_id}</span></td>
                    <td>{e.entity || "-"}</td>
                    <td style={{ fontFamily: "monospace", fontSize: 12 }}>{e.account_number || "-"}</td>
                    <td style={{ maxWidth: 300, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", color: "var(--slate)" }}>
                      {e.exception_reason}
                    </td>
                    <td style={{ textAlign: "right", fontWeight: 600 }}>{e.amount.toLocaleString()}</td>
                    <td>
                      <span className={`badge badge-${e.risk_rating === "critical" || e.risk_rating === "high" ? "danger" : e.risk_rating === "medium" ? "gold" : "success"}`}>
                        {e.risk_rating}
                      </span>
                    </td>
                    <td style={{ color: "var(--slate)", fontSize: 12 }}>{e.date_flagged}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <div className="tb-card">
        <div className="tb-card-head"><h4>Recent Test Runs</h4></div>
        <div className="tb-card-body" style={{ padding: 0 }}>
          <div className="tb-table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Test ID</th>
                  <th>Test Name</th>
                  <th>Date</th>
                  <th style={{ textAlign: "right" }}>Items</th>
                  <th style={{ textAlign: "right" }}>Exceptions</th>
                  <th style={{ textAlign: "right" }}>Risk Score</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {results.slice(0, 30).map((r) => (
                  <tr key={r.id}>
                    <td><span style={{ fontFamily: "monospace", fontSize: 12, fontWeight: 700, color: "var(--gold-strong)" }}>{r.test_id}</span></td>
                    <td>{r.test_name}</td>
                    <td style={{ fontSize: 12, color: "var(--slate)" }}>{r.execution_date}</td>
                    <td style={{ textAlign: "right" }}>{r.total_items_reviewed}</td>
                    <td style={{ textAlign: "right", fontWeight: 600, color: r.exceptions_count > 0 ? "var(--danger)" : "var(--success)" }}>
                      {r.exceptions_count}
                    </td>
                    <td style={{ textAlign: "right", fontWeight: 700 }}>{r.risk_score}</td>
                    <td>
                      <span className={`badge badge-${r.status === "fail" ? "danger" : r.status === "warning" ? "gold" : "success"}`}>
                        {r.status}
                      </span>
                    </td>
                  </tr>
                ))}
                {results.length === 0 && (
                  <tr><td colSpan={7} style={{ color: "var(--slate)" }}>No test runs yet.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
