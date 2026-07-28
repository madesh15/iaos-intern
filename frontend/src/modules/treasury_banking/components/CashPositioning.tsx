import { useEffect, useState } from "react";
import { get, post } from "../../../lib/api";
import { SLUG, type CashPosition } from "../types";

export default function CashPositioning() {
  const [positions, setPositions] = useState<CashPosition[]>([]);
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);

  async function refresh() {
    setPositions(await get<CashPosition[]>(`/api/modules/${SLUG}/cash-positions`));
    setLoading(false);
  }

  useEffect(() => { refresh(); }, []);

  async function runTest() {
    setRunning(true);
    await post(`/api/modules/${SLUG}/tests/run`, { test_id: "TB-006" });
    await refresh();
    setRunning(false);
  }

  if (loading) return <p style={{ padding: 18 }}>Loading...</p>;

  const flagged = positions.filter((p) => p.flagged);

  return (
    <div>
      <div className="tb-actions">
        <button className="btn btn-primary" onClick={runTest} disabled={running}>
          {running ? "Running..." : "Run Cash Positioning Test"}
        </button>
      </div>

      <div className="tb-stats" style={{ marginBottom: 20 }}>
        <div className="tb-stat">
          <div className="tb-stat-label">Positions Reviewed</div>
          <div className="tb-stat-value">{positions.length}</div>
        </div>
        <div className="tb-stat">
          <div className="tb-stat-label">Variance Flags</div>
          <div className="tb-stat-value" style={{ color: flagged.length > 0 ? "var(--danger)" : "var(--success)" }}>{flagged.length}</div>
        </div>
      </div>

      <div className="tb-card">
        <div className="tb-card-head"><h4>Daily Cash Positions</h4></div>
        <div className="tb-card-body" style={{ padding: 0 }}>
          <div className="tb-table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Account</th>
                  <th>Date</th>
                  <th style={{ textAlign: "right" }}>Opening</th>
                  <th style={{ textAlign: "right" }}>Receipts</th>
                  <th style={{ textAlign: "right" }}>Payments</th>
                  <th style={{ textAlign: "right" }}>Closing</th>
                  <th style={{ textAlign: "right" }}>Expected</th>
                  <th style={{ textAlign: "right" }}>Variance</th>
                  <th>Flagged</th>
                </tr>
              </thead>
              <tbody>
                {positions.length === 0 && <tr><td colSpan={9} style={{ color: "var(--slate)" }}>No positions loaded.</td></tr>}
                {positions.map((p) => (
                  <tr key={p.id}>
                    <td style={{ fontFamily: "monospace", fontSize: 12 }}>Acct {p.bank_account_id}</td>
                    <td style={{ fontSize: 12 }}>{p.position_date}</td>
                    <td style={{ textAlign: "right" }}>{p.opening_balance.toLocaleString()}</td>
                    <td style={{ textAlign: "right", color: "var(--success)" }}>+{p.total_receipts.toLocaleString()}</td>
                    <td style={{ textAlign: "right", color: "var(--danger)" }}>-{p.total_payments.toLocaleString()}</td>
                    <td style={{ textAlign: "right", fontWeight: 700 }}>{p.closing_balance.toLocaleString()}</td>
                    <td style={{ textAlign: "right" }}>{p.expected_closing?.toLocaleString() ?? "-"}</td>
                    <td style={{ textAlign: "right", fontWeight: 600, color: (p.variance || 0) !== 0 ? "var(--danger)" : "var(--success)" }}>
                      {p.variance != null ? p.variance.toLocaleString() : "-"}
                    </td>
                    <td>{p.flagged ? <span className="badge badge-danger">Yes</span> : <span className="badge badge-success">No</span>}</td>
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
