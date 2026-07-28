import { useEffect, useState } from "react";
import { get, patch } from "../../../lib/api";
import { SLUG, type TestException, type TestRegistryEntry } from "../types";

export default function AllExceptions() {
  const [exceptions, setExceptions] = useState<TestException[]>([]);
  const [registry, setRegistry] = useState<TestRegistryEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterTest, setFilterTest] = useState<string>("");
  const [filterStatus, setFilterStatus] = useState<string>("");

  async function refresh() {
    let url = `/api/modules/${SLUG}/exceptions?`;
    if (filterTest) url += `test_id=${filterTest}&`;
    if (filterStatus) url += `status=${filterStatus}&`;
    const [e, r] = await Promise.all([
      get<TestException[]>(url),
      get<TestRegistryEntry[]>(`/api/modules/${SLUG}/tests/registry`),
    ]);
    setExceptions(e);
    setRegistry(r);
    setLoading(false);
  }

  useEffect(() => { refresh(); }, [filterTest, filterStatus]);

  async function updateStatus(excId: number, newStatus: string) {
    await patch(`/api/modules/${SLUG}/exceptions/${excId}`, { status: newStatus });
    await refresh();
  }

  if (loading) return <p style={{ padding: 18 }}>Loading...</p>;

  const totalAmount = exceptions.reduce((s, e) => s + e.amount, 0);
  const critical = exceptions.filter((e) => e.risk_rating === "critical" || e.risk_rating === "high");

  return (
    <div>
      <div className="tb-actions" style={{ gap: 8 }}>
        <select className="select" style={{ width: 250 }} value={filterTest} onChange={(e) => setFilterTest(e.target.value)}>
          <option value="">All Tests</option>
          {registry.map((t) => (
            <option key={t.test_id} value={t.test_id}>{t.test_id} — {t.test_name}</option>
          ))}
        </select>
        <select className="select" style={{ width: 160 }} value={filterStatus} onChange={(e) => setFilterStatus(e.target.value)}>
          <option value="">All Statuses</option>
          <option value="open">Open</option>
          <option value="acknowledged">Acknowledged</option>
          <option value="in_progress">In Progress</option>
          <option value="resolved">Resolved</option>
          <option value="dismissed">Dismissed</option>
        </select>
      </div>

      <div className="tb-stats" style={{ marginBottom: 20 }}>
        <div className="tb-stat">
          <div className="tb-stat-label">Total Exceptions</div>
          <div className="tb-stat-value">{exceptions.length}</div>
        </div>
        <div className="tb-stat">
          <div className="tb-stat-label">Critical / High</div>
          <div className="tb-stat-value" style={{ color: critical.length > 0 ? "var(--danger)" : "var(--success)" }}>{critical.length}</div>
        </div>
        <div className="tb-stat">
          <div className="tb-stat-label">Total Amount</div>
          <div className="tb-stat-value">{totalAmount.toLocaleString()}</div>
        </div>
      </div>

      <div className="tb-card">
        <div className="tb-card-body" style={{ padding: 0 }}>
          <div className="tb-table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Test</th>
                  <th>Entity</th>
                  <th>Account</th>
                  <th>Ref</th>
                  <th>Reason</th>
                  <th style={{ textAlign: "right" }}>Amount</th>
                  <th>Risk</th>
                  <th>Date</th>
                  <th>Status</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {exceptions.length === 0 && <tr><td colSpan={10} style={{ color: "var(--slate)" }}>No exceptions found.</td></tr>}
                {exceptions.map((e) => (
                  <tr key={e.id}>
                    <td><span style={{ fontFamily: "monospace", fontSize: 12, fontWeight: 700, color: "var(--gold-strong)" }}>{e.test_id}</span></td>
                    <td style={{ fontSize: 12 }}>{e.entity || "-"}</td>
                    <td style={{ fontFamily: "monospace", fontSize: 12 }}>{e.account_number || "-"}</td>
                    <td style={{ fontFamily: "monospace", fontSize: 12 }}>{e.transaction_ref || "-"}</td>
                    <td style={{ fontSize: 12, color: "var(--slate)", maxWidth: 250, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                      {e.exception_reason}
                    </td>
                    <td style={{ textAlign: "right", fontWeight: 600 }}>{e.amount.toLocaleString()}</td>
                    <td>
                      <span className={`badge badge-${e.risk_rating === "critical" || e.risk_rating === "high" ? "danger" : e.risk_rating === "medium" ? "gold" : "success"}`}>
                        {e.risk_rating}
                      </span>
                    </td>
                    <td style={{ fontSize: 12, color: "var(--slate)" }}>{e.date_flagged}</td>
                    <td>
                      <span className={`badge badge-${e.status === "open" ? "danger" : e.status === "resolved" ? "success" : "gold"}`}>
                        {e.status}
                      </span>
                    </td>
                    <td>
                      {e.status === "open" && (
                        <select
                          className="select"
                          style={{ width: 110, padding: "4px 8px", fontSize: 11 }}
                          onChange={(ev) => updateStatus(e.id, ev.target.value)}
                        >
                          <option value="">Action...</option>
                          <option value="acknowledged">Acknowledge</option>
                          <option value="in_progress">In Progress</option>
                          <option value="resolved">Resolve</option>
                          <option value="dismissed">Dismiss</option>
                        </select>
                      )}
                    </td>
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
