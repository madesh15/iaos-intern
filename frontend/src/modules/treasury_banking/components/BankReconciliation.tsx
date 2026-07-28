import { useEffect, useState } from "react";
import { get, post } from "../../../lib/api";
import { SLUG, type ReconciliationItem, type ReconciliationSummary } from "../types";

export default function BankReconciliation() {
  const [summary, setSummary] = useState<ReconciliationSummary | null>(null);
  const [items, setItems] = useState<ReconciliationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);

  async function refresh() {
    const [s, i] = await Promise.all([
      get<ReconciliationSummary>(`/api/modules/${SLUG}/reconciliation-summary`),
      get<ReconciliationItem[]>(`/api/modules/${SLUG}/reconciliation-items`),
    ]);
    setSummary(s);
    setItems(i);
    setLoading(false);
  }

  useEffect(() => { refresh(); }, []);

  async function runTest() {
    setRunning(true);
    await post(`/api/modules/${SLUG}/tests/run`, { test_id: "TB-001" });
    await refresh();
    setRunning(false);
  }

  if (loading) return <p style={{ padding: 18 }}>Loading...</p>;

  return (
    <div>
      <div className="tb-actions">
        <button className="btn btn-primary" onClick={runTest} disabled={running}>
          {running ? "Running..." : "Run Reconciliation Ageing Test"}
        </button>
      </div>

      {summary && (
        <>
          <div className="tb-stats" style={{ marginBottom: 20 }}>
            <div className="tb-stat">
              <div className="tb-stat-label">Total Unreconciled</div>
              <div className="tb-stat-value">{summary.total_items}</div>
              <div className="tb-stat-sub">items</div>
            </div>
            <div className="tb-stat">
              <div className="tb-stat-label">Total Amount</div>
              <div className="tb-stat-value">{summary.total_amount.toLocaleString()}</div>
            </div>
            <div className="tb-stat">
              <div className="tb-stat-label">Flagged</div>
              <div className="tb-stat-value" style={{ color: summary.flagged_count > 0 ? "var(--danger)" : "var(--success)" }}>
                {summary.flagged_count}
              </div>
            </div>
            <div className="tb-stat">
              <div className="tb-stat-label">Risk Score</div>
              <div className="tb-stat-value" style={{ color: summary.risk_score > 70 ? "var(--danger)" : summary.risk_score > 40 ? "var(--gold)" : "var(--success)" }}>
                {summary.risk_score}
              </div>
            </div>
          </div>

          <div className="tb-bucket-row">
            {[
              { label: "0-30 Days", data: summary.bucket_0_30, severity: "ok" },
              { label: "31-60 Days", data: summary.bucket_31_60, severity: "warning" },
              { label: "61-90 Days", data: summary.bucket_61_90, severity: "warning" },
              { label: "90+ Days", data: summary.bucket_90_plus, severity: "danger" },
            ].map(({ label, data, severity }) => (
              <div key={label} className={`tb-bucket ${severity === "danger" ? "danger" : severity === "warning" ? "warning" : ""}`}>
                <div className="tb-bucket-label">{label}</div>
                <div className="tb-bucket-count">{data.count}</div>
                <div className="tb-bucket-amount">{data.amount.toLocaleString()}</div>
              </div>
            ))}
          </div>
        </>
      )}

      <div className="tb-card">
        <div className="tb-card-head"><h4>Unreconciled Items</h4></div>
        <div className="tb-card-body" style={{ padding: 0 }}>
          <div className="tb-table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Account</th>
                  <th>Amount</th>
                  <th>Direction</th>
                  <th>Days Outstanding</th>
                  <th>Ageing Bucket</th>
                  <th>Flagged</th>
                  <th>Reason</th>
                </tr>
              </thead>
              <tbody>
                {items.length === 0 && <tr><td colSpan={7} style={{ color: "var(--slate)" }}>No items.</td></tr>}
                {items.map((item) => (
                  <tr key={item.id}>
                    <td style={{ fontFamily: "monospace", fontSize: 12 }}>{item.bank_account_id}</td>
                    <td style={{ fontWeight: 600 }}>{item.amount.toLocaleString()}</td>
                    <td><span className={`badge badge-${item.direction === "debit" ? "danger" : "success"}`}>{item.direction}</span></td>
                    <td style={{ fontWeight: 600, color: item.outstanding_days > 90 ? "var(--danger)" : item.outstanding_days > 60 ? "var(--gold)" : "var(--ink)" }}>
                      {item.outstanding_days}
                    </td>
                    <td>
                      <span className={`badge badge-${item.ageing_bucket === "90+" ? "danger" : item.ageing_bucket === "61-90" || item.ageing_bucket === "31-60" ? "gold" : "success"}`}>
                        {item.ageing_bucket}
                      </span>
                    </td>
                    <td>{item.flagged ? <span className="badge badge-danger">Yes</span> : <span className="badge badge-success">No</span>}</td>
                    <td style={{ fontSize: 12, color: "var(--slate)", maxWidth: 250, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                      {item.flag_reason || "-"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
