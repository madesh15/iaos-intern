import { useEffect, useState } from "react";
import { get, post } from "../../../lib/api";
import { SLUG, type FxDeal } from "../types";

export default function ForexDeals() {
  const [deals, setDeals] = useState<FxDeal[]>([]);
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);

  async function refresh() {
    setDeals(await get<FxDeal[]>(`/api/modules/${SLUG}/fx-deals`));
    setLoading(false);
  }

  useEffect(() => { refresh(); }, []);

  async function runTest() {
    setRunning(true);
    await post(`/api/modules/${SLUG}/tests/run`, { test_id: "TB-008" });
    await refresh();
    setRunning(false);
  }

  if (loading) return <p style={{ padding: 18 }}>Loading...</p>;

  const flagged = deals.filter((d) => d.flagged);
  const totalDealAmount = deals.reduce((s, d) => s + d.deal_amount, 0);

  return (
    <div>
      <div className="tb-actions">
        <button className="btn btn-primary" onClick={runTest} disabled={running}>
          {running ? "Running..." : "Run Forex Controls Test"}
        </button>
      </div>

      <div className="tb-stats" style={{ marginBottom: 20 }}>
        <div className="tb-stat">
          <div className="tb-stat-label">Total Deals</div>
          <div className="tb-stat-value">{deals.length}</div>
        </div>
        <div className="tb-stat">
          <div className="tb-stat-label">Total Deal Amount</div>
          <div className="tb-stat-value">{totalDealAmount.toLocaleString()}</div>
        </div>
        <div className="tb-stat">
          <div className="tb-stat-label">Flagged</div>
          <div className="tb-stat-value" style={{ color: flagged.length > 0 ? "var(--danger)" : "var(--success)" }}>{flagged.length}</div>
        </div>
      </div>

      <div className="tb-card">
        <div className="tb-card-head"><h4>FX Deal Register</h4></div>
        <div className="tb-card-body" style={{ padding: 0 }}>
          <div className="tb-table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Deal #</th>
                  <th>Date</th>
                  <th>Pair</th>
                  <th style={{ textAlign: "right" }}>Deal Rate</th>
                  <th style={{ textAlign: "right" }}>Market Rate</th>
                  <th style={{ textAlign: "right" }}>Deviation %</th>
                  <th style={{ textAlign: "right" }}>Amount</th>
                  <th>Authorized By</th>
                  <th>Flagged</th>
                </tr>
              </thead>
              <tbody>
                {deals.length === 0 && <tr><td colSpan={9} style={{ color: "var(--slate)" }}>No FX deals loaded.</td></tr>}
                {deals.map((d) => (
                  <tr key={d.id}>
                    <td style={{ fontFamily: "monospace", fontSize: 12 }}>{d.deal_number}</td>
                    <td style={{ fontSize: 12 }}>{d.deal_date}</td>
                    <td><span className="badge badge-slate">{d.buy_currency}/{d.sell_currency}</span></td>
                    <td style={{ textAlign: "right", fontWeight: 600 }}>{d.deal_rate.toFixed(4)}</td>
                    <td style={{ textAlign: "right" }}>{d.market_rate_at_booking?.toFixed(4) ?? "-"}</td>
                    <td style={{ textAlign: "right", fontWeight: 600, color: (d.rate_deviation_pct || 0) > 1 ? "var(--danger)" : "var(--ink)" }}>
                      {d.rate_deviation_pct != null ? `${d.rate_deviation_pct.toFixed(2)}%` : "-"}
                    </td>
                    <td style={{ textAlign: "right", fontWeight: 600 }}>{d.deal_amount.toLocaleString()}</td>
                    <td style={{ fontSize: 12 }}>{d.authorized_by || <span className="badge badge-danger">Missing</span>}</td>
                    <td>{d.flagged ? <span className="badge badge-danger">Yes</span> : <span className="badge badge-success">No</span>}</td>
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
