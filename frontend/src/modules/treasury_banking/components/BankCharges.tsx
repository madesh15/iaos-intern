import { useEffect, useState } from "react";
import { get, post } from "../../../lib/api";
import { SLUG, type BankCharge, type SanctionLetter } from "../types";

export default function BankCharges() {
  const [charges, setCharges] = useState<BankCharge[]>([]);
  const [sanctions, setSanctions] = useState<SanctionLetter[]>([]);
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);

  async function refresh() {
    const [c, s] = await Promise.all([
      get<BankCharge[]>(`/api/modules/${SLUG}/bank-charges`),
      get<SanctionLetter[]>(`/api/modules/${SLUG}/sanction-letters`),
    ]);
    setCharges(c);
    setSanctions(s);
    setLoading(false);
  }

  useEffect(() => { refresh(); }, []);

  async function runTest() {
    setRunning(true);
    await post(`/api/modules/${SLUG}/tests/run`, { test_id: "TB-003" });
    await refresh();
    setRunning(false);
  }

  if (loading) return <p style={{ padding: 18 }}>Loading...</p>;

  const flagged = charges.filter((c) => c.flagged);
  const totalVariance = flagged.reduce((s, c) => s + (c.variance || 0), 0);

  return (
    <div>
      <div className="tb-actions">
        <button className="btn btn-primary" onClick={runTest} disabled={running}>
          {running ? "Running..." : "Run Charge Recomputation Test"}
        </button>
      </div>

      <div className="tb-stats" style={{ marginBottom: 20 }}>
        <div className="tb-stat">
          <div className="tb-stat-label">Total Charges</div>
          <div className="tb-stat-value">{charges.length}</div>
        </div>
        <div className="tb-stat">
          <div className="tb-stat-label">Variances Found</div>
          <div className="tb-stat-value" style={{ color: flagged.length > 0 ? "var(--danger)" : "var(--success)" }}>{flagged.length}</div>
        </div>
        <div className="tb-stat">
          <div className="tb-stat-label">Total Overcharge</div>
          <div className="tb-stat-value" style={{ color: totalVariance > 0 ? "var(--danger)" : "var(--success)" }}>{totalVariance.toLocaleString(undefined, { minimumFractionDigits: 2 })}</div>
        </div>
      </div>

      <div className="tb-card" style={{ marginBottom: 24 }}>
        <div className="tb-card-head"><h4>Bank Charges (Recomputed)</h4></div>
        <div className="tb-card-body" style={{ padding: 0 }}>
          <div className="tb-table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Type</th>
                  <th>Description</th>
                  <th style={{ textAlign: "right" }}>Charged</th>
                  <th style={{ textAlign: "right" }}>Recomputed</th>
                  <th style={{ textAlign: "right" }}>Variance</th>
                  <th style={{ textAlign: "right" }}>Var %</th>
                  <th>Flagged</th>
                </tr>
              </thead>
              <tbody>
                {charges.length === 0 && <tr><td colSpan={8} style={{ color: "var(--slate)" }}>No charges loaded.</td></tr>}
                {charges.map((c) => (
                  <tr key={c.id}>
                    <td style={{ fontSize: 12 }}>{c.charge_date}</td>
                    <td><span className="badge badge-slate">{c.charge_type}</span></td>
                    <td style={{ fontSize: 12, color: "var(--slate)", maxWidth: 200, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{c.description}</td>
                    <td style={{ textAlign: "right", fontWeight: 600 }}>{c.amount.toLocaleString(undefined, { minimumFractionDigits: 2 })}</td>
                    <td style={{ textAlign: "right" }}>{c.recomputed_amount?.toLocaleString(undefined, { minimumFractionDigits: 2 }) ?? "-"}</td>
                    <td style={{ textAlign: "right", fontWeight: 600, color: (c.variance || 0) > 0 ? "var(--danger)" : "var(--success)" }}>
                      {c.variance != null ? c.variance.toLocaleString(undefined, { minimumFractionDigits: 2 }) : "-"}
                    </td>
                    <td style={{ textAlign: "right" }}>{c.variance_pct != null ? `${c.variance_pct.toFixed(1)}%` : "-"}</td>
                    <td>{c.flagged ? <span className="badge badge-danger">Yes</span> : <span className="badge badge-success">No</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {sanctions.length > 0 && (
        <div className="tb-card">
          <div className="tb-card-head"><h4>Sanctioned Terms</h4></div>
          <div className="tb-card-body" style={{ padding: 0 }}>
            <div className="tb-table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Fee Type</th>
                    <th style={{ textAlign: "right" }}>Contracted Rate</th>
                    <th style={{ textAlign: "right" }}>Cap Amount</th>
                    <th>Effective From</th>
                    <th>Effective To</th>
                  </tr>
                </thead>
                <tbody>
                  {sanctions.map((s) => (
                    <tr key={s.id}>
                      <td><span className="badge badge-slate">{s.fee_type}</span></td>
                      <td style={{ textAlign: "right" }}>{s.contracted_rate}%</td>
                      <td style={{ textAlign: "right" }}>{s.cap_amount.toLocaleString()}</td>
                      <td style={{ fontSize: 12 }}>{s.effective_from}</td>
                      <td style={{ fontSize: 12 }}>{s.effective_to || "Ongoing"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
