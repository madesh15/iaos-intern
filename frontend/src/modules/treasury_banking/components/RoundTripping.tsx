import { useEffect, useState } from "react";
import { get, post } from "../../../lib/api";
import { SLUG, type RoundTrippingCluster } from "../types";

export default function RoundTripping() {
  const [clusters, setClusters] = useState<RoundTrippingCluster[]>([]);
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);

  async function refresh() {
    setClusters(await get<RoundTrippingCluster[]>(`/api/modules/${SLUG}/roundtrip-clusters`));
    setLoading(false);
  }

  useEffect(() => { refresh(); }, []);

  async function runTest() {
    setRunning(true);
    await post(`/api/modules/${SLUG}/tests/run`, { test_id: "TB-002" });
    await refresh();
    setRunning(false);
  }

  if (loading) return <p style={{ padding: 18 }}>Loading...</p>;

  return (
    <div>
      <div className="tb-actions">
        <button className="btn btn-primary" onClick={runTest} disabled={running}>
          {running ? "Running..." : "Run Round-Tripping Detection"}
        </button>
      </div>

      <div className="tb-stats" style={{ marginBottom: 20 }}>
        <div className="tb-stat">
          <div className="tb-stat-label">Clusters Detected</div>
          <div className="tb-stat-value" style={{ color: clusters.length > 0 ? "var(--danger)" : "var(--success)" }}>{clusters.length}</div>
        </div>
        <div className="tb-stat">
          <div className="tb-stat-label">Total Amount</div>
          <div className="tb-stat-value">{clusters.reduce((s, c) => s + c.total_amount, 0).toLocaleString()}</div>
        </div>
      </div>

      {clusters.length === 0 ? (
        <div className="tb-card">
          <div className="tb-card-body" style={{ textAlign: "center", padding: 40, color: "var(--slate)" }}>
            No round-tripping clusters detected. Run the test to analyze transfers.
          </div>
        </div>
      ) : (
        clusters.map((cluster) => (
          <div key={cluster.id} className="tb-card" style={{ marginBottom: 16 }}>
            <div className="tb-card-head">
              <div>
                <span style={{ fontFamily: "monospace", fontSize: 12, fontWeight: 700, color: "var(--gold-strong)" }}>{cluster.cluster_ref}</span>
                <span style={{ marginLeft: 12 }}>
                  <span className={`badge badge-${cluster.risk_rating === "high" ? "danger" : "gold"}`}>{cluster.risk_rating}</span>
                </span>
              </div>
              <span style={{ fontSize: 13, color: "var(--slate)" }}>
                {cluster.time_span_hours.toFixed(0)}h window
              </span>
            </div>
            <div className="tb-card-body">
              <div style={{ display: "flex", gap: 16, marginBottom: 16 }}>
                <div>
                  <div style={{ fontSize: 12, color: "var(--slate-soft)", fontWeight: 600 }}>Total Amount</div>
                  <div style={{ fontSize: 18, fontWeight: 700, fontFamily: "var(--font-head)" }}>{cluster.total_amount.toLocaleString()}</div>
                </div>
                <div>
                  <div style={{ fontSize: 12, color: "var(--slate-soft)", fontWeight: 600 }}>Accounts Involved</div>
                  <div style={{ fontSize: 18, fontWeight: 700, fontFamily: "var(--font-head)" }}>{cluster.accounts_involved}</div>
                </div>
              </div>

              <h4 style={{ fontSize: 13, marginBottom: 10 }}>Transfer Chain</h4>
              <div className="tb-table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>From</th>
                      <th>To</th>
                      <th style={{ textAlign: "right" }}>Amount</th>
                      <th>Date</th>
                      <th>Ref</th>
                      <th>Narration</th>
                    </tr>
                  </thead>
                  <tbody>
                    {cluster.links.map((link) => (
                      <tr key={link.id}>
                        <td style={{ fontFamily: "monospace", fontSize: 12 }}>Account {link.from_account_id}</td>
                        <td style={{ fontFamily: "monospace", fontSize: 12 }}>Account {link.to_account_id}</td>
                        <td style={{ textAlign: "right", fontWeight: 600 }}>{link.amount.toLocaleString()}</td>
                        <td style={{ fontSize: 12 }}>{link.transfer_date?.split("T")[0]}</td>
                        <td style={{ fontFamily: "monospace", fontSize: 12 }}>{link.transaction_ref}</td>
                        <td style={{ fontSize: 12, color: "var(--slate)", maxWidth: 200, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                          {link.narration}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        ))
      )}
    </div>
  );
}
