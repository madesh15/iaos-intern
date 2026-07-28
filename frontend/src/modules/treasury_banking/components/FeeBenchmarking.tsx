import { useEffect, useState } from "react";
import { get, post } from "../../../lib/api";
import { SLUG, type BankFeeComparison } from "../types";

export default function FeeBenchmarking() {
  const [comparisons, setComparisons] = useState<BankFeeComparison[]>([]);
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);

  async function refresh() {
    setComparisons(await get<BankFeeComparison[]>(`/api/modules/${SLUG}/fee-comparisons`));
    setLoading(false);
  }

  useEffect(() => { refresh(); }, []);

  async function runTest() {
    setRunning(true);
    await post(`/api/modules/${SLUG}/tests/run`, { test_id: "TB-013" });
    await refresh();
    setRunning(false);
  }

  if (loading) return <p style={{ padding: 18 }}>Loading...</p>;

  const flagged = comparisons.filter((c) => c.flagged);

  return (
    <div>
      <div className="tb-actions">
        <button className="btn btn-primary" onClick={runTest} disabled={running}>
          {running ? "Running..." : "Run Fee Benchmarking Test"}
        </button>
      </div>

      <div className="tb-stats" style={{ marginBottom: 20 }}>
        <div className="tb-stat">
          <div className="tb-stat-label">Fee Types Compared</div>
          <div className="tb-stat-value">{comparisons.length}</div>
        </div>
        <div className="tb-stat">
          <div className="tb-stat-label">Above Benchmark</div>
          <div className="tb-stat-value" style={{ color: flagged.length > 0 ? "var(--danger)" : "var(--success)" }}>{flagged.length}</div>
        </div>
      </div>

      <div className="tb-card">
        <div className="tb-card-head"><h4>Fee Comparison vs Benchmark</h4></div>
        <div className="tb-card-body" style={{ padding: 0 }}>
          <div className="tb-table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Account</th>
                  <th>Fee Type</th>
                  <th style={{ textAlign: "right" }}>Charged Rate</th>
                  <th style={{ textAlign: "right" }}>Benchmark</th>
                  <th style={{ textAlign: "right" }}>Variance %</th>
                  <th style={{ textAlign: "right" }}>Annual Impact</th>
                  <th>Flagged</th>
                </tr>
              </thead>
              <tbody>
                {comparisons.length === 0 && <tr><td colSpan={7} style={{ color: "var(--slate)" }}>No comparisons yet. Run the test.</td></tr>}
                {comparisons.map((c) => (
                  <tr key={c.id}>
                    <td style={{ fontFamily: "monospace", fontSize: 12 }}>Acct {c.bank_account_id}</td>
                    <td><span className="badge badge-slate">{c.fee_type}</span></td>
                    <td style={{ textAlign: "right", fontWeight: 600 }}>{c.charged_rate.toFixed(2)}%</td>
                    <td style={{ textAlign: "right" }}>{c.benchmark_rate.toFixed(2)}%</td>
                    <td style={{ textAlign: "right", fontWeight: 600, color: c.variance_pct > 0 ? "var(--danger)" : "var(--success)" }}>
                      {c.variance_pct > 0 ? "+" : ""}{c.variance_pct.toFixed(1)}%
                    </td>
                    <td style={{ textAlign: "right" }}>{c.annual_impact.toLocaleString(undefined, { minimumFractionDigits: 2 })}</td>
                    <td>{c.flagged ? <span className="badge badge-danger">Yes</span> : <span className="badge badge-success">No</span>}</td>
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
