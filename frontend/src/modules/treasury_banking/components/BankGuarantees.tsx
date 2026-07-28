import { useEffect, useState } from "react";
import { get, post } from "../../../lib/api";
import { SLUG, type BankGuaranteeLC } from "../types";

export default function BankGuarantees() {
  const [bgs, setBgs] = useState<BankGuaranteeLC[]>([]);
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);

  async function refresh() {
    setBgs(await get<BankGuaranteeLC[]>(`/api/modules/${SLUG}/bg-lc`));
    setLoading(false);
  }

  useEffect(() => { refresh(); }, []);

  async function runTest() {
    setRunning(true);
    await post(`/api/modules/${SLUG}/tests/run`, { test_id: "TB-009" });
    await refresh();
    setRunning(false);
  }

  if (loading) return <p style={{ padding: 18 }}>Loading...</p>;

  const flagged = bgs.filter((b) => b.flagged);
  const totalAmount = bgs.reduce((s, b) => s + b.amount, 0);

  function daysUntilExpiry(expiryDate: string) {
    return Math.ceil((new Date(expiryDate).getTime() - Date.now()) / 86400000);
  }

  return (
    <div>
      <div className="tb-actions">
        <button className="btn btn-primary" onClick={runTest} disabled={running}>
          {running ? "Running..." : "Run BG/LC Register Test"}
        </button>
      </div>

      <div className="tb-stats" style={{ marginBottom: 20 }}>
        <div className="tb-stat">
          <div className="tb-stat-label">Total BG/LC</div>
          <div className="tb-stat-value">{bgs.length}</div>
        </div>
        <div className="tb-stat">
          <div className="tb-stat-label">Total Amount</div>
          <div className="tb-stat-value">{totalAmount.toLocaleString()}</div>
        </div>
        <div className="tb-stat">
          <div className="tb-stat-label">Flagged</div>
          <div className="tb-stat-value" style={{ color: flagged.length > 0 ? "var(--danger)" : "var(--success)" }}>{flagged.length}</div>
        </div>
      </div>

      <div className="tb-card">
        <div className="tb-card-head"><h4>BG / LC Register</h4></div>
        <div className="tb-card-body" style={{ padding: 0 }}>
          <div className="tb-table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Number</th>
                  <th>Type</th>
                  <th>Beneficiary</th>
                  <th style={{ textAlign: "right" }}>Amount</th>
                  <th>Issued</th>
                  <th>Expiry</th>
                  <th>Days Left</th>
                  <th>Utilization</th>
                  <th>Status</th>
                  <th>Flagged</th>
                </tr>
              </thead>
              <tbody>
                {bgs.length === 0 && <tr><td colSpan={10} style={{ color: "var(--slate)" }}>No BG/LC records loaded.</td></tr>}
                {bgs.map((bg) => {
                  const days = daysUntilExpiry(bg.expiry_date);
                  return (
                    <tr key={bg.id}>
                      <td style={{ fontFamily: "monospace", fontSize: 12 }}>{bg.bg_lc_number}</td>
                      <td><span className={`badge badge-${bg.type === "bg" ? "gold" : "success"}`}>{bg.type.toUpperCase()}</span></td>
                      <td>{bg.beneficiary}</td>
                      <td style={{ textAlign: "right", fontWeight: 600 }}>{bg.amount.toLocaleString()}</td>
                      <td style={{ fontSize: 12 }}>{bg.issuance_date}</td>
                      <td style={{ fontSize: 12, color: days <= 30 ? "var(--danger)" : "var(--ink)" }}>{bg.expiry_date}</td>
                      <td style={{ fontWeight: 700, color: days <= 0 ? "var(--danger)" : days <= 30 ? "var(--gold)" : "var(--ink)" }}>
                        {days <= 0 ? `Expired ${Math.abs(days)}d` : `${days}d`}
                      </td>
                      <td style={{ textAlign: "right" }}>{bg.utilization_pct.toFixed(1)}%</td>
                      <td><span className={`badge badge-${bg.status === "active" ? "success" : bg.status === "expired" ? "danger" : "gold"}`}>{bg.status}</span></td>
                      <td>{bg.flagged ? <span className="badge badge-danger">Yes</span> : <span className="badge badge-success">No</span>}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
