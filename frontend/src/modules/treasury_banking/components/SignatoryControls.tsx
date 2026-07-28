import { useEffect, useState } from "react";
import { get, post } from "../../../lib/api";
import { SLUG, type TransactionApproval, type Signatory } from "../types";

export default function SignatoryControls() {
  const [approvals, setApprovals] = useState<TransactionApproval[]>([]);
  const [signatories, setSignatories] = useState<Signatory[]>([]);
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);

  async function refresh() {
    const [a, s] = await Promise.all([
      get<TransactionApproval[]>(`/api/modules/${SLUG}/transaction-approvals`),
      get<Signatory[]>(`/api/modules/${SLUG}/signatories`),
    ]);
    setApprovals(a);
    setSignatories(s);
    setLoading(false);
  }

  useEffect(() => { refresh(); }, []);

  async function runTest() {
    setRunning(true);
    await post(`/api/modules/${SLUG}/tests/run`, { test_id: "TB-005" });
    await refresh();
    setRunning(false);
  }

  if (loading) return <p style={{ padding: 18 }}>Loading...</p>;

  const flagged = approvals.filter((a) => a.is_authorized === false);

  return (
    <div>
      <div className="tb-actions">
        <button className="btn btn-primary" onClick={runTest} disabled={running}>
          {running ? "Running..." : "Run Signatory vs Approver Test"}
        </button>
      </div>

      <div className="tb-stats" style={{ marginBottom: 20 }}>
        <div className="tb-stat">
          <div className="tb-stat-label">Active Signatories</div>
          <div className="tb-stat-value">{signatories.filter((s) => s.is_active).length}</div>
        </div>
        <div className="tb-stat">
          <div className="tb-stat-label">Transactions Reviewed</div>
          <div className="tb-stat-value">{approvals.length}</div>
        </div>
        <div className="tb-stat">
          <div className="tb-stat-label">Unauthorized Approvers</div>
          <div className="tb-stat-value" style={{ color: flagged.length > 0 ? "var(--danger)" : "var(--success)" }}>{flagged.length}</div>
        </div>
      </div>

      <div className="tb-grid-2">
        <div className="tb-card">
          <div className="tb-card-head"><h4>Transaction Approvals</h4></div>
          <div className="tb-card-body" style={{ padding: 0 }}>
            <div className="tb-table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Ref</th>
                    <th>Approver</th>
                    <th style={{ textAlign: "right" }}>Amount</th>
                    <th>Date</th>
                    <th>Authorized</th>
                  </tr>
                </thead>
                <tbody>
                  {approvals.length === 0 && <tr><td colSpan={5} style={{ color: "var(--slate)" }}>No approvals loaded.</td></tr>}
                  {approvals.map((a) => (
                    <tr key={a.id}>
                      <td style={{ fontFamily: "monospace", fontSize: 12 }}>{a.transaction_ref}</td>
                      <td>{a.approver_name}</td>
                      <td style={{ textAlign: "right", fontWeight: 600 }}>{a.amount.toLocaleString()}</td>
                      <td style={{ fontSize: 12 }}>{a.approval_date}</td>
                      <td>
                        {a.is_authorized === true ? <span className="badge badge-success">Yes</span> :
                         a.is_authorized === false ? <span className="badge badge-danger">No</span> :
                         <span className="badge badge-slate">Unknown</span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <div className="tb-card">
          <div className="tb-card-head"><h4>Authorized Signatories</h4></div>
          <div className="tb-card-body" style={{ padding: 0 }}>
            <div className="tb-table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Designation</th>
                    <th>Mandate</th>
                    <th>From</th>
                    <th>To</th>
                  </tr>
                </thead>
                <tbody>
                  {signatories.length === 0 && <tr><td colSpan={5} style={{ color: "var(--slate)" }}>No signatories loaded.</td></tr>}
                  {signatories.map((s) => (
                    <tr key={s.id}>
                      <td style={{ fontWeight: 600 }}>{s.signatory_name}</td>
                      <td style={{ fontSize: 12 }}>{s.designation}</td>
                      <td><span className="badge badge-slate">{s.mandate_type}</span></td>
                      <td style={{ fontSize: 12 }}>{s.effective_from}</td>
                      <td style={{ fontSize: 12 }}>{s.effective_to || "Current"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
