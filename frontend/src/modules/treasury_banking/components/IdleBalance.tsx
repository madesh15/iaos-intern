import { useEffect, useState } from "react";
import { get, post } from "../../../lib/api";
import { SLUG, type IdleBalanceAlert } from "../types";

export default function IdleBalance() {
  const [alerts, setAlerts] = useState<IdleBalanceAlert[]>([]);
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);

  async function refresh() {
    setAlerts(await get<IdleBalanceAlert[]>(`/api/modules/${SLUG}/idle-balance-alerts`));
    setLoading(false);
  }

  useEffect(() => { refresh(); }, []);

  async function runTest() {
    setRunning(true);
    await post(`/api/modules/${SLUG}/tests/run`, { test_id: "TB-004" });
    await refresh();
    setRunning(false);
  }

  if (loading) return <p style={{ padding: 18 }}>Loading...</p>;

  const flagged = alerts.filter((a) => a.flagged);
  const totalIdle = flagged.reduce((s, a) => s + a.balance, 0);

  return (
    <div>
      <div className="tb-actions">
        <button className="btn btn-primary" onClick={runTest} disabled={running}>
          {running ? "Running..." : "Run Idle Balance & Sweep Test"}
        </button>
      </div>

      <div className="tb-stats" style={{ marginBottom: 20 }}>
        <div className="tb-stat">
          <div className="tb-stat-label">Accounts Reviewed</div>
          <div className="tb-stat-value">{alerts.length}</div>
        </div>
        <div className="tb-stat">
          <div className="tb-stat-label">Flagged Idle Balances</div>
          <div className="tb-stat-value" style={{ color: flagged.length > 0 ? "var(--danger)" : "var(--success)" }}>{flagged.length}</div>
        </div>
        <div className="tb-stat">
          <div className="tb-stat-label">Total Idle Amount</div>
          <div className="tb-stat-value">{totalIdle.toLocaleString()}</div>
        </div>
      </div>

      <div className="tb-card">
        <div className="tb-card-head"><h4>Idle Balance Alerts</h4></div>
        <div className="tb-card-body" style={{ padding: 0 }}>
          <div className="tb-table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Account</th>
                  <th style={{ textAlign: "right" }}>Balance</th>
                  <th style={{ textAlign: "right" }}>Idle Days</th>
                  <th style={{ textAlign: "right" }}>Expected Yield</th>
                  <th style={{ textAlign: "right" }}>Actual Yield</th>
                  <th style={{ textAlign: "right" }}>Yield Gap</th>
                  <th>Sweep</th>
                  <th>Flagged</th>
                  <th>Reason</th>
                </tr>
              </thead>
              <tbody>
                {alerts.length === 0 && <tr><td colSpan={9} style={{ color: "var(--slate)" }}>No alerts. Run the test to scan.</td></tr>}
                {alerts.map((a) => (
                  <tr key={a.id}>
                    <td style={{ fontFamily: "monospace", fontSize: 12 }}>Acct {a.bank_account_id}</td>
                    <td style={{ textAlign: "right", fontWeight: 600 }}>{a.balance.toLocaleString()}</td>
                    <td style={{ textAlign: "right", fontWeight: 600, color: a.idle_days > 60 ? "var(--danger)" : "var(--ink)" }}>{a.idle_days}</td>
                    <td style={{ textAlign: "right" }}>{a.expected_yield.toLocaleString(undefined, { minimumFractionDigits: 2 })}</td>
                    <td style={{ textAlign: "right" }}>{a.actual_yield.toLocaleString(undefined, { minimumFractionDigits: 2 })}</td>
                    <td style={{ textAlign: "right", fontWeight: 600, color: "var(--danger)" }}>{a.yield_gap.toLocaleString(undefined, { minimumFractionDigits: 2 })}</td>
                    <td>
                      {a.sweep_configured ? (
                        a.sweep_due ? <span className="badge badge-danger">Overdue</span> : <span className="badge badge-success">Configured</span>
                      ) : <span className="badge badge-gold">None</span>}
                    </td>
                    <td>{a.flagged ? <span className="badge badge-danger">Yes</span> : <span className="badge badge-success">No</span>}</td>
                    <td style={{ fontSize: 12, color: "var(--slate)", maxWidth: 250, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{a.flag_reason || "-"}</td>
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
