import { useEffect, useState } from "react";
import { get, post } from "../../../lib/api";
import { SLUG, type StandingInstruction } from "../types";

export default function AutoDebit() {
  const [instructions, setInstructions] = useState<StandingInstruction[]>([]);
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);

  async function refresh() {
    setInstructions(await get<StandingInstruction[]>(`/api/modules/${SLUG}/standing-instructions`));
    setLoading(false);
  }

  useEffect(() => { refresh(); }, []);

  async function runTest() {
    setRunning(true);
    await post(`/api/modules/${SLUG}/tests/run`, { test_id: "TB-010" });
    await refresh();
    setRunning(false);
  }

  if (loading) return <p style={{ padding: 18 }}>Loading...</p>;

  const flagged = instructions.filter((i) => i.flagged);
  const active = instructions.filter((i) => i.is_active);

  return (
    <div>
      <div className="tb-actions">
        <button className="btn btn-primary" onClick={runTest} disabled={running}>
          {running ? "Running..." : "Run Auto-Debit / SI Test"}
        </button>
      </div>

      <div className="tb-stats" style={{ marginBottom: 20 }}>
        <div className="tb-stat">
          <div className="tb-stat-label">Total Instructions</div>
          <div className="tb-stat-value">{instructions.length}</div>
          <div className="tb-stat-sub">{active.length} active</div>
        </div>
        <div className="tb-stat">
          <div className="tb-stat-label">Flagged</div>
          <div className="tb-stat-value" style={{ color: flagged.length > 0 ? "var(--danger)" : "var(--success)" }}>{flagged.length}</div>
        </div>
      </div>

      <div className="tb-card">
        <div className="tb-card-head"><h4>Standing Instructions / Auto-Debit Mandates</h4></div>
        <div className="tb-card-body" style={{ padding: 0 }}>
          <div className="tb-table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Mandate ID</th>
                  <th>Payee</th>
                  <th>Purpose</th>
                  <th style={{ textAlign: "right" }}>Max Amount</th>
                  <th>Frequency</th>
                  <th>Approved By</th>
                  <th>In Vendor Master</th>
                  <th>Active</th>
                  <th>Flagged</th>
                  <th>Reason</th>
                </tr>
              </thead>
              <tbody>
                {instructions.length === 0 && <tr><td colSpan={10} style={{ color: "var(--slate)" }}>No standing instructions loaded.</td></tr>}
                {instructions.map((si) => (
                  <tr key={si.id}>
                    <td style={{ fontFamily: "monospace", fontSize: 12 }}>{si.mandate_id}</td>
                    <td style={{ fontWeight: 600 }}>{si.payee_name}</td>
                    <td style={{ fontSize: 12, color: "var(--slate)" }}>{si.purpose || "-"}</td>
                    <td style={{ textAlign: "right", fontWeight: 600 }}>{si.max_amount.toLocaleString()}</td>
                    <td><span className="badge badge-slate">{si.frequency}</span></td>
                    <td style={{ fontSize: 12 }}>{si.approved_by || <span className="badge badge-danger">None</span>}</td>
                    <td>
                      {si.in_vendor_master === true ? <span className="badge badge-success">Yes</span> :
                       si.in_vendor_master === false ? <span className="badge badge-danger">No</span> :
                       <span className="badge badge-slate">Unknown</span>}
                    </td>
                    <td>{si.is_active ? <span className="badge badge-success">Active</span> : <span className="badge badge-slate">Inactive</span>}</td>
                    <td>{si.flagged ? <span className="badge badge-danger">Yes</span> : <span className="badge badge-success">No</span>}</td>
                    <td style={{ fontSize: 12, color: "var(--slate)", maxWidth: 200, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{si.flag_reason || "-"}</td>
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
