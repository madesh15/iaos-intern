import { useEffect, useState } from "react";
import { get, post } from "../../../lib/api";
import { SLUG, type FixedDeposit } from "../types";

export default function FixedDeposits() {
  const [fds, setFds] = useState<FixedDeposit[]>([]);
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);

  async function refresh() {
    setFds(await get<FixedDeposit[]>(`/api/modules/${SLUG}/fixed-deposits`));
    setLoading(false);
  }

  useEffect(() => { refresh(); }, []);

  async function runTest() {
    setRunning(true);
    await post(`/api/modules/${SLUG}/tests/run`, { test_id: "TB-007" });
    await refresh();
    setRunning(false);
  }

  if (loading) return <p style={{ padding: 18 }}>Loading...</p>;

  const flagged = fds.filter((f) => f.flagged);
  const totalPrincipal = fds.reduce((s, f) => s + f.principal, 0);

  return (
    <div>
      <div className="tb-actions">
        <button className="btn btn-primary" onClick={runTest} disabled={running}>
          {running ? "Running..." : "Run Fixed Deposit Test"}
        </button>
      </div>

      <div className="tb-stats" style={{ marginBottom: 20 }}>
        <div className="tb-stat">
          <div className="tb-stat-label">Total FDs</div>
          <div className="tb-stat-value">{fds.length}</div>
        </div>
        <div className="tb-stat">
          <div className="tb-stat-label">Total Principal</div>
          <div className="tb-stat-value">{totalPrincipal.toLocaleString()}</div>
        </div>
        <div className="tb-stat">
          <div className="tb-stat-label">Flagged</div>
          <div className="tb-stat-value" style={{ color: flagged.length > 0 ? "var(--danger)" : "var(--success)" }}>{flagged.length}</div>
        </div>
      </div>

      <div className="tb-card">
        <div className="tb-card-head"><h4>Fixed Deposit Register</h4></div>
        <div className="tb-card-body" style={{ padding: 0 }}>
          <div className="tb-table-wrap">
            <table>
              <thead>
                <tr>
                  <th>FD Number</th>
                  <th style={{ textAlign: "right" }}>Principal</th>
                  <th style={{ textAlign: "right" }}>Rate</th>
                  <th>Booking</th>
                  <th>Maturity</th>
                  <th>Status</th>
                  <th>Auto Renew</th>
                  <th>Flagged</th>
                  <th>Reason</th>
                </tr>
              </thead>
              <tbody>
                {fds.length === 0 && <tr><td colSpan={9} style={{ color: "var(--slate)" }}>No FDs loaded.</td></tr>}
                {fds.map((fd) => {
                  const daysToMaturity = Math.ceil((new Date(fd.maturity_date).getTime() - Date.now()) / 86400000);
                  return (
                    <tr key={fd.id}>
                      <td style={{ fontFamily: "monospace", fontSize: 12 }}>{fd.fd_number}</td>
                      <td style={{ textAlign: "right", fontWeight: 600 }}>{fd.principal.toLocaleString()}</td>
                      <td style={{ textAlign: "right" }}>{fd.contracted_rate}%</td>
                      <td style={{ fontSize: 12 }}>{fd.booking_date}</td>
                      <td style={{ fontSize: 12, color: daysToMaturity <= 30 ? "var(--danger)" : "var(--ink)" }}>
                        {fd.maturity_date} {daysToMaturity > 0 && <span style={{ fontSize: 11, color: "var(--slate)" }}>({daysToMaturity}d)</span>}
                      </td>
                      <td><span className={`badge badge-${fd.status === "active" ? "success" : fd.status === "premature_closure" ? "danger" : "gold"}`}>{fd.status}</span></td>
                      <td>{fd.renewal_auto ? <span className="badge badge-success">Yes</span> : <span className="badge badge-slate">No</span>}</td>
                      <td>{fd.flagged ? <span className="badge badge-danger">Yes</span> : <span className="badge badge-success">No</span>}</td>
                      <td style={{ fontSize: 12, color: "var(--slate)", maxWidth: 200, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{fd.flag_reason || "-"}</td>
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
