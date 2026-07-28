import { useEffect, useState } from "react";
import { get, post } from "../../../lib/api";
import { SLUG, type InterBankTransfer } from "../types";

export default function InterBankTransfers() {
  const [transfers, setTransfers] = useState<InterBankTransfer[]>([]);
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);

  async function refresh() {
    setTransfers(await get<InterBankTransfer[]>(`/api/modules/${SLUG}/inter-bank-transfers`));
    setLoading(false);
  }

  useEffect(() => { refresh(); }, []);

  async function runTest() {
    setRunning(true);
    await post(`/api/modules/${SLUG}/tests/run`, { test_id: "TB-012" });
    await refresh();
    setRunning(false);
  }

  if (loading) return <p style={{ padding: 18 }}>Loading...</p>;

  const flagged = transfers.filter((t) => t.flagged);
  const noApproval = transfers.filter((t) => t.has_approval === false);

  return (
    <div>
      <div className="tb-actions">
        <button className="btn btn-primary" onClick={runTest} disabled={running}>
          {running ? "Running..." : "Run Inter-Bank Transfer Review"}
        </button>
      </div>

      <div className="tb-stats" style={{ marginBottom: 20 }}>
        <div className="tb-stat">
          <div className="tb-stat-label">Total Transfers</div>
          <div className="tb-stat-value">{transfers.length}</div>
        </div>
        <div className="tb-stat">
          <div className="tb-stat-label">No Approval</div>
          <div className="tb-stat-value" style={{ color: noApproval.length > 0 ? "var(--danger)" : "var(--success)" }}>{noApproval.length}</div>
        </div>
        <div className="tb-stat">
          <div className="tb-stat-label">Flagged</div>
          <div className="tb-stat-value" style={{ color: flagged.length > 0 ? "var(--danger)" : "var(--success)" }}>{flagged.length}</div>
        </div>
      </div>

      <div className="tb-card">
        <div className="tb-card-head"><h4>Inter-Bank Transfers</h4></div>
        <div className="tb-card-body" style={{ padding: 0 }}>
          <div className="tb-table-wrap">
            <table>
              <thead>
                <tr>
                  <th>From</th>
                  <th>To</th>
                  <th style={{ textAlign: "right" }}>Amount</th>
                  <th>Date</th>
                  <th>Purpose</th>
                  <th>Approved By</th>
                  <th>Has Approval</th>
                  <th>Flagged</th>
                  <th>Reason</th>
                </tr>
              </thead>
              <tbody>
                {transfers.length === 0 && <tr><td colSpan={9} style={{ color: "var(--slate)" }}>No inter-bank transfers loaded.</td></tr>}
                {transfers.map((t) => (
                  <tr key={t.id}>
                    <td style={{ fontFamily: "monospace", fontSize: 12 }}>Acct {t.from_account_id}</td>
                    <td style={{ fontFamily: "monospace", fontSize: 12 }}>Acct {t.to_account_id}</td>
                    <td style={{ textAlign: "right", fontWeight: 600 }}>{t.amount.toLocaleString()}</td>
                    <td style={{ fontSize: 12 }}>{t.transfer_date}</td>
                    <td style={{ fontSize: 12, color: "var(--slate)", maxWidth: 180, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                      {t.purpose || <span style={{ color: "var(--danger)" }}>Missing</span>}
                    </td>
                    <td style={{ fontSize: 12 }}>{t.approved_by || <span className="badge badge-danger">None</span>}</td>
                    <td>
                      {t.has_approval === true ? <span className="badge badge-success">Yes</span> :
                       t.has_approval === false ? <span className="badge badge-danger">No</span> :
                       <span className="badge badge-slate">Unknown</span>}
                    </td>
                    <td>{t.flagged ? <span className="badge badge-danger">Yes</span> : <span className="badge badge-success">No</span>}</td>
                    <td style={{ fontSize: 12, color: "var(--slate)", maxWidth: 200, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{t.flag_reason || "-"}</td>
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
