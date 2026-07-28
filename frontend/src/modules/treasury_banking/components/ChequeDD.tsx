import { useEffect, useState } from "react";
import { get, post } from "../../../lib/api";
import { SLUG, type Instrument } from "../types";

export default function ChequeDD() {
  const [instruments, setInstruments] = useState<Instrument[]>([]);
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);

  async function refresh() {
    setInstruments(await get<Instrument[]>(`/api/modules/${SLUG}/instruments`));
    setLoading(false);
  }

  useEffect(() => { refresh(); }, []);

  async function runTest() {
    setRunning(true);
    await post(`/api/modules/${SLUG}/tests/run`, { test_id: "TB-011" });
    await refresh();
    setRunning(false);
  }

  if (loading) return <p style={{ padding: 18 }}>Loading...</p>;

  const stale = instruments.filter((i) => i.status === "stale");
  const outstanding = instruments.filter((i) => i.status === "outstanding");
  const flagged = instruments.filter((i) => i.flagged);

  return (
    <div>
      <div className="tb-actions">
        <button className="btn btn-primary" onClick={runTest} disabled={running}>
          {running ? "Running..." : "Run Cheque & DD Controls Test"}
        </button>
      </div>

      <div className="tb-stats" style={{ marginBottom: 20 }}>
        <div className="tb-stat">
          <div className="tb-stat-label">Total Instruments</div>
          <div className="tb-stat-value">{instruments.length}</div>
        </div>
        <div className="tb-stat">
          <div className="tb-stat-label">Outstanding</div>
          <div className="tb-stat-value">{outstanding.length}</div>
        </div>
        <div className="tb-stat">
          <div className="tb-stat-label">Stale</div>
          <div className="tb-stat-value" style={{ color: stale.length > 0 ? "var(--danger)" : "var(--success)" }}>{stale.length}</div>
        </div>
        <div className="tb-stat">
          <div className="tb-stat-label">Flagged</div>
          <div className="tb-stat-value" style={{ color: flagged.length > 0 ? "var(--danger)" : "var(--success)" }}>{flagged.length}</div>
        </div>
      </div>

      <div className="tb-card">
        <div className="tb-card-head"><h4>Cheque & DD Register</h4></div>
        <div className="tb-card-body" style={{ padding: 0 }}>
          <div className="tb-table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Number</th>
                  <th>Type</th>
                  <th>Payee</th>
                  <th style={{ textAlign: "right" }}>Amount</th>
                  <th>Issue Date</th>
                  <th>Validity Expiry</th>
                  <th style={{ textAlign: "right" }}>Days Outstanding</th>
                  <th>Status</th>
                  <th>Flagged</th>
                </tr>
              </thead>
              <tbody>
                {instruments.length === 0 && <tr><td colSpan={9} style={{ color: "var(--slate)" }}>No instruments loaded.</td></tr>}
                {instruments.map((inst) => (
                  <tr key={inst.id}>
                    <td style={{ fontFamily: "monospace", fontSize: 12 }}>{inst.instrument_number}</td>
                    <td><span className="badge badge-slate">{inst.type.toUpperCase()}</span></td>
                    <td>{inst.payee || "-"}</td>
                    <td style={{ textAlign: "right", fontWeight: 600 }}>{inst.amount.toLocaleString()}</td>
                    <td style={{ fontSize: 12 }}>{inst.issue_date}</td>
                    <td style={{ fontSize: 12, color: new Date(inst.validity_expiry) < new Date() ? "var(--danger)" : "var(--ink)" }}>
                      {inst.validity_expiry}
                    </td>
                    <td style={{ textAlign: "right", fontWeight: 700, color: inst.days_outstanding > 180 ? "var(--danger)" : inst.days_outstanding > 90 ? "var(--gold)" : "var(--ink)" }}>
                      {inst.days_outstanding}
                    </td>
                    <td>
                      <span className={`badge badge-${inst.status === "stale" || inst.status === "cancelled" ? "danger" : inst.status === "cleared" ? "success" : "gold"}`}>
                        {inst.status}
                      </span>
                    </td>
                    <td>{inst.flagged ? <span className="badge badge-danger">Yes</span> : <span className="badge badge-success">No</span>}</td>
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
