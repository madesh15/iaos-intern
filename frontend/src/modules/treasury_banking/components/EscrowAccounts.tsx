import { useEffect, useState } from "react";
import { get, post } from "../../../lib/api";
import { SLUG, type EscrowMovement } from "../types";

export default function EscrowAccounts() {
  const [movements, setMovements] = useState<EscrowMovement[]>([]);
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);

  async function refresh() {
    setMovements(await get<EscrowMovement[]>(`/api/modules/${SLUG}/escrow-movements`));
    setLoading(false);
  }

  useEffect(() => { refresh(); }, []);

  async function runTest() {
    setRunning(true);
    await post(`/api/modules/${SLUG}/tests/run`, { test_id: "TB-015" });
    await refresh();
    setRunning(false);
  }

  if (loading) return <p style={{ padding: 18 }}>Loading...</p>;

  const flagged = movements.filter((m) => m.flagged);
  const nonCompliant = movements.filter((m) => m.compliance_status === "non_compliant");

  return (
    <div>
      <div className="tb-actions">
        <button className="btn btn-primary" onClick={runTest} disabled={running}>
          {running ? "Running..." : "Run Escrow & Restricted Account Test"}
        </button>
      </div>

      <div className="tb-stats" style={{ marginBottom: 20 }}>
        <div className="tb-stat">
          <div className="tb-stat-label">Total Movements</div>
          <div className="tb-stat-value">{movements.length}</div>
        </div>
        <div className="tb-stat">
          <div className="tb-stat-label">Non-Compliant</div>
          <div className="tb-stat-value" style={{ color: nonCompliant.length > 0 ? "var(--danger)" : "var(--success)" }}>{nonCompliant.length}</div>
        </div>
        <div className="tb-stat">
          <div className="tb-stat-label">Flagged</div>
          <div className="tb-stat-value" style={{ color: flagged.length > 0 ? "var(--danger)" : "var(--success)" }}>{flagged.length}</div>
        </div>
      </div>

      <div className="tb-card">
        <div className="tb-card-head"><h4>Escrow / Restricted Account Movements</h4></div>
        <div className="tb-card-body" style={{ padding: 0 }}>
          <div className="tb-table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Account</th>
                  <th>Date</th>
                  <th>Ref</th>
                  <th>Description</th>
                  <th style={{ textAlign: "right" }}>Debit</th>
                  <th style={{ textAlign: "right" }}>Credit</th>
                  <th style={{ textAlign: "right" }}>Balance</th>
                  <th>Compliance</th>
                  <th>Flagged</th>
                </tr>
              </thead>
              <tbody>
                {movements.length === 0 && <tr><td colSpan={9} style={{ color: "var(--slate)" }}>No escrow movements loaded.</td></tr>}
                {movements.map((m) => (
                  <tr key={m.id}>
                    <td style={{ fontFamily: "monospace", fontSize: 12 }}>Acct {m.bank_account_id}</td>
                    <td style={{ fontSize: 12 }}>{m.movement_date}</td>
                    <td style={{ fontFamily: "monospace", fontSize: 12 }}>{m.transaction_ref}</td>
                    <td style={{ fontSize: 12, color: "var(--slate)", maxWidth: 200, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                      {m.description}
                    </td>
                    <td style={{ textAlign: "right", color: m.debit > 0 ? "var(--danger)" : "var(--ink)", fontWeight: m.debit > 0 ? 600 : 400 }}>
                      {m.debit > 0 ? m.debit.toLocaleString() : "-"}
                    </td>
                    <td style={{ textAlign: "right", color: m.credit > 0 ? "var(--success)" : "var(--ink)", fontWeight: m.credit > 0 ? 600 : 400 }}>
                      {m.credit > 0 ? m.credit.toLocaleString() : "-"}
                    </td>
                    <td style={{ textAlign: "right", fontWeight: 600 }}>{m.running_balance.toLocaleString()}</td>
                    <td>
                      <span className={`badge badge-${m.compliance_status === "compliant" ? "success" : m.compliance_status === "non_compliant" ? "danger" : "gold"}`}>
                        {m.compliance_status}
                      </span>
                    </td>
                    <td>{m.flagged ? <span className="badge badge-danger">Yes</span> : <span className="badge badge-success">No</span>}</td>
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
