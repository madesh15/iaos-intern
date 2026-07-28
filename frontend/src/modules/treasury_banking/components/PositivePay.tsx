import { useEffect, useState } from "react";
import { get, post } from "../../../lib/api";
import { SLUG, type PositivePayInstruction } from "../types";

export default function PositivePay() {
  const [instructions, setInstructions] = useState<PositivePayInstruction[]>([]);
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);

  async function refresh() {
    setInstructions(await get<PositivePayInstruction[]>(`/api/modules/${SLUG}/positive-pay`));
    setLoading(false);
  }

  useEffect(() => { refresh(); }, []);

  async function runTest() {
    setRunning(true);
    await post(`/api/modules/${SLUG}/tests/run`, { test_id: "TB-014" });
    await refresh();
    setRunning(false);
  }

  if (loading) return <p style={{ padding: 18 }}>Loading...</p>;

  const matched = instructions.filter((i) => i.match_status === "matched");
  const mismatched = instructions.filter((i) => i.match_status === "mismatched");
  const pending = instructions.filter((i) => i.match_status === "pending");

  return (
    <div>
      <div className="tb-actions">
        <button className="btn btn-primary" onClick={runTest} disabled={running}>
          {running ? "Running..." : "Run Positive-Pay & Fraud Controls Test"}
        </button>
      </div>

      <div className="tb-stats" style={{ marginBottom: 20 }}>
        <div className="tb-stat">
          <div className="tb-stat-label">Total Instructions</div>
          <div className="tb-stat-value">{instructions.length}</div>
        </div>
        <div className="tb-stat">
          <div className="tb-stat-label">Matched</div>
          <div className="tb-stat-value" style={{ color: "var(--success)" }}>{matched.length}</div>
        </div>
        <div className="tb-stat">
          <div className="tb-stat-label">Mismatched</div>
          <div className="tb-stat-value" style={{ color: mismatched.length > 0 ? "var(--danger)" : "var(--success)" }}>{mismatched.length}</div>
        </div>
        <div className="tb-stat">
          <div className="tb-stat-label">Pending</div>
          <div className="tb-stat-value" style={{ color: "var(--gold)" }}>{pending.length}</div>
        </div>
      </div>

      <div className="tb-card">
        <div className="tb-card-head"><h4>Positive-Pay Register</h4></div>
        <div className="tb-card-body" style={{ padding: 0 }}>
          <div className="tb-table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Instrument #</th>
                  <th>Payee</th>
                  <th style={{ textAlign: "right" }}>Amount</th>
                  <th>Registered</th>
                  <th>Presented Payee</th>
                  <th style={{ textAlign: "right" }}>Presented Amount</th>
                  <th>Match Status</th>
                  <th>Flagged</th>
                  <th>Reason</th>
                </tr>
              </thead>
              <tbody>
                {instructions.length === 0 && <tr><td colSpan={9} style={{ color: "var(--slate)" }}>No positive-pay instructions loaded.</td></tr>}
                {instructions.map((pp) => (
                  <tr key={pp.id}>
                    <td style={{ fontFamily: "monospace", fontSize: 12 }}>{pp.instrument_number}</td>
                    <td>{pp.payee || "-"}</td>
                    <td style={{ textAlign: "right", fontWeight: 600 }}>{pp.amount.toLocaleString()}</td>
                    <td style={{ fontSize: 12 }}>{pp.registered_date}</td>
                    <td style={{ fontSize: 12 }}>{pp.presented_payee || "-"}</td>
                    <td style={{ textAlign: "right" }}>{pp.presented_amount?.toLocaleString() ?? "-"}</td>
                    <td>
                      <span className={`badge badge-${pp.match_status === "matched" ? "success" : pp.match_status === "mismatched" ? "danger" : "gold"}`}>
                        {pp.match_status}
                      </span>
                    </td>
                    <td>{pp.flagged ? <span className="badge badge-danger">Yes</span> : <span className="badge badge-success">No</span>}</td>
                    <td style={{ fontSize: 12, color: "var(--slate)", maxWidth: 200, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{pp.flag_reason || "-"}</td>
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
