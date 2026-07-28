import React, { useEffect, useState } from "react";
import { get, post, put, del } from "../../../lib/api";

interface Props {
  subpage: string;
  title: string;
  description: string;
}

interface ConsolItem {
  id: number;
  entity_a: string;
  entity_b: string;
  amount_a: number; // Principal/Debit/Purchase Price
  amount_b: number; // NCI/Credit/Book Value
  currency: string;
  variance: number; // goodwill/translation/etc
  rate: number; // ownership pct / FX rate
  status: string;
}

export default function ConsolidationView({ subpage, title, description }: Props) {
  const [items, setItems] = useState<ConsolItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");

  // Editor State
  const [editingId, setEditingId] = useState<number | null>(null);
  const [entityA, setEntityA] = useState("Cap Corp Parent");
  const [entityB, setEntityB] = useState("Cap Corp Germany GmbH");
  const [amountA, setAmountA] = useState(5000000); // e.g. Purchase price
  const [amountB, setAmountB] = useState(4200000); // e.g. Book value / Credit
  const [currency, setCurrency] = useState("EUR");
  const [rate, setRate] = useState(80.0); // e.g. Ownership pct
  const [status, setStatus] = useState("Pending Review");

  // Goodwill / NCI calculators
  const [purchasePrice, setPurchasePrice] = useState(10000000);
  const [netAssets, setNetAssets] = useState(8000000);
  const [ownershipPct, setOwnershipPct] = useState(80.0);
  const [fairValueAdjustments, setFairValueAdjustments] = useState(500000);

  // FX translations
  const [baseAmount, setBaseAmount] = useState(100000);
  const [fxRate, setFxRate] = useState(84.50); // USD/INR mock rate

  const refreshData = async () => {
    setLoading(true);
    try {
      const data = await get<ConsolItem[]>(`/api/modules/inter_company_consolidation/transactions/${subpage}`);
      setItems(data);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    refreshData();
    resetForm();
  }, [subpage]);

  const resetForm = () => {
    setEditingId(null);
    setEntityA("Cap Corp Parent");
    setEntityB("Cap Corp Germany GmbH");
    setAmountA(5000000);
    setAmountB(4200000);
    setCurrency("EUR");
    setRate(80.0);
    setStatus("Pending Review");
  };

  const handleEditClick = (item: ConsolItem) => {
    setEditingId(item.id);
    setEntityA(item.entity_a);
    setEntityB(item.entity_b);
    setAmountA(item.amount_a);
    setAmountB(item.amount_b);
    setCurrency(item.currency);
    setRate(item.rate);
    setStatus(item.status);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const variance = amountA - (amountB * (rate / 100));

    const payload = {
      entity_a: entityA,
      entity_b: entityB,
      amount_a: Number(amountA),
      amount_b: Number(amountB),
      currency,
      variance,
      rate: Number(rate),
      status,
    };

    try {
      if (editingId !== null) {
        await put(`/api/modules/inter_company_consolidation/transactions/${subpage}/${editingId}`, payload);
      } else {
        await post(`/api/modules/inter_company_consolidation/transactions/${subpage}`, payload);
      }
      resetForm();
      refreshData();
    } catch (err) {
      alert("Error saving record: " + err);
    }
  };

  const handleDelete = async (id: number) => {
    if (!confirm("Are you sure you want to delete this record?")) return;
    try {
      await del(`/api/modules/inter_company_consolidation/transactions/${subpage}/${id}`);
      refreshData();
    } catch (err) {
      alert("Error deleting record: " + err);
    }
  };

  const seedDefaults = async () => {
    setLoading(true);
    let defaults: any[] = [];

    if (subpage === "minority_nci_computation") {
      defaults = [
        { entity_a: "Cap Corp Parent", entity_b: "Cap Corp Germany GmbH", amount_a: 10000000, amount_b: 2000000, currency: "EUR", rate: 80.0, status: "Verified" },
        { entity_a: "Cap Corp Parent", entity_b: "Cap Corp USA Inc", amount_a: 15000000, amount_b: 0, currency: "USD", rate: 100.0, status: "Verified" },
      ];
    } else if (subpage === "goodwill_valuation") {
      defaults = [
        { entity_a: "Cap Corp Germany Acquisition", entity_b: "Net Assets acquired", amount_a: 12000000, amount_b: 10000000, currency: "EUR", rate: 80.0, status: "Audited" },
      ];
    } else if (subpage === "currency_translation") {
      defaults = [
        { entity_a: "USD Cash Translation", entity_b: "INR Report", amount_a: 5000000, amount_b: 422500000, currency: "INR", rate: 84.50, status: "Translated" },
      ];
    } else if (subpage === "consolidation_journals") {
      defaults = [
        { entity_a: "Eliminate Parent Investment", entity_b: "Eliminate Subsidiary Equity", amount_a: 10000000, amount_b: 10000000, currency: "USD", rate: 1.0, status: "Approved" },
        { entity_a: "Eliminate Inter-company Sales", entity_b: "Eliminate Inter-company COGS", amount_a: 350000, amount_b: 350000, currency: "USD", rate: 1.0, status: "Pending Approval" },
      ];
    } else {
      defaults = [
        { entity_a: "Elimination Entry #1", entity_b: "Elimination Entry #2", amount_a: 500000, amount_b: 500000, currency: "USD", rate: 1.0, status: "Verified" },
      ];
    }

    try {
      for (const preset of defaults) {
        await post(`/api/modules/inter_company_consolidation/transactions/${subpage}`, {
          ...preset,
          variance: preset.amount_a - preset.amount_b
        });
      }
      refreshData();
    } catch (err) {
      alert("Seeding failed: " + err);
    } finally {
      setLoading(false);
    }
  };

  const getStatusBadge = (s: string) => {
    const st = s.toLowerCase();
    if (["verified", "audited", "translated", "approved"].includes(st)) return "badge-success";
    if (["pending review", "pending approval"].includes(st)) return "badge-gold";
    if (["error", "failed", "unbalanced"].includes(st)) return "badge-danger";
    return "badge-slate";
  };

  const filteredItems = items.filter(
    (it) =>
      it.entity_a.toLowerCase().includes(searchQuery.toLowerCase()) ||
      it.entity_b.toLowerCase().includes(searchQuery.toLowerCase()) ||
      it.status.toLowerCase().includes(searchQuery.toLowerCase())
  );

  // Compute values for calculators
  const nciVal = netAssets * ((100 - ownershipPct) / 100);
  const totalAdjustedAssets = netAssets + fairValueAdjustments;
  const parentShareAssets = totalAdjustedAssets * (ownershipPct / 100);
  const goodwillVal = purchasePrice - parentShareAssets;

  const translatedVal = baseAmount * fxRate;

  return (
    <div style={{ display: "grid", gap: 24, gridTemplateColumns: "1.75fr 1fr" }}>
      {/* Table List */}
      <div className="card" style={{ display: "flex", flexDirection: "column", height: "fit-content" }}>
        <div style={{ padding: "20px 24px", borderBottom: "1px solid var(--line)" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 16 }}>
            <div style={{ flex: 1 }}>
              <h2 style={{ fontSize: 19, color: "var(--navy)", marginBottom: 4 }}>{title}</h2>
              <p style={{ fontSize: 13.5, color: "var(--slate)" }}>{description}</p>
            </div>
            {items.length === 0 && !loading && (
              <button className="btn btn-gold" onClick={seedDefaults} style={{ fontSize: 13, padding: "8px 12px" }}>
                💡 Seed Defaults
              </button>
            )}
          </div>

          <div style={{ marginTop: 16, display: "flex", gap: 12 }}>
            <div style={{ position: "relative", flex: 1 }}>
              <input
                className="input"
                style={{ paddingLeft: 34, fontSize: 14 }}
                placeholder="Search consolidation journals, details..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
              <span style={{ position: "absolute", left: 10, top: 12, color: "var(--slate-soft)" }}>🔍</span>
            </div>
            <button className="btn btn-ghost" onClick={refreshData} style={{ padding: "8px 10px" }}>🔄</button>
          </div>
        </div>

        {loading ? (
          <p style={{ padding: 24, textAlign: "center", color: "var(--slate)" }}>Loading journals...</p>
        ) : (
          <div style={{ overflowX: "auto" }}>
            <table>
              <thead>
                {subpage === "minority_nci_computation" ? (
                  <tr>
                    <th>Parent Entity</th>
                    <th>Subsidiary Entity</th>
                    <th>Net Asset Book Value</th>
                    <th>Ownership %</th>
                    <th>NCI share</th>
                    <th>Status</th>
                    <th style={{ width: 100, textAlign: "right" }}>Actions</th>
                  </tr>
                ) : subpage === "goodwill_valuation" ? (
                  <tr>
                    <th>Acquisition Entry</th>
                    <th>Net Assets Acquired</th>
                    <th>Purchase Price</th>
                    <th>Ownership %</th>
                    <th>Calculated Goodwill</th>
                    <th>Status</th>
                    <th style={{ width: 100, textAlign: "right" }}>Actions</th>
                  </tr>
                ) : subpage === "currency_translation" ? (
                  <tr>
                    <th>Source item</th>
                    <th>Destination Currency</th>
                    <th>Source Amount</th>
                    <th>FX Translation Rate</th>
                    <th>Translated Amount</th>
                    <th>Status</th>
                    <th style={{ width: 100, textAlign: "right" }}>Actions</th>
                  </tr>
                ) : (
                  <tr>
                    <th>Account (Debit)</th>
                    <th>Account (Credit)</th>
                    <th>Debit Amount</th>
                    <th>Credit Amount</th>
                    <th>Status</th>
                    <th style={{ width: 100, textAlign: "right" }}>Actions</th>
                  </tr>
                )}
              </thead>
              <tbody>
                {filteredItems.map((it) => (
                  <tr key={it.id}>
                    <td style={{ fontWeight: 600, color: "var(--navy)" }}>{it.entity_a}</td>
                    <td>{it.entity_b || "—"}</td>
                    {subpage === "minority_nci_computation" ? (
                      <>
                        <td>{it.amount_a.toLocaleString()} {it.currency}</td>
                        <td>{it.rate.toFixed(2)}%</td>
                        <td>{it.amount_b.toLocaleString()} {it.currency}</td>
                      </>
                    ) : subpage === "goodwill_valuation" ? (
                      <>
                        <td>{it.amount_a.toLocaleString()} {it.currency}</td>
                        <td>{it.rate.toFixed(2)}%</td>
                        <td>{it.variance.toLocaleString()} {it.currency}</td>
                      </>
                    ) : subpage === "currency_translation" ? (
                      <>
                        <td>{it.amount_a.toLocaleString()}</td>
                        <td>{it.rate.toFixed(4)}</td>
                        <td>{it.amount_b.toLocaleString()} {it.currency}</td>
                      </>
                    ) : (
                      <>
                        <td>{it.amount_a.toLocaleString()} {it.currency}</td>
                        <td>{it.amount_b.toLocaleString()} {it.currency}</td>
                      </>
                    )}
                    <td>
                      <span className={`badge ${getStatusBadge(it.status)}`}>{it.status}</span>
                    </td>
                    <td style={{ textAlign: "right", whiteSpace: "nowrap" }}>
                      <button
                        className="btn btn-ghost"
                        style={{ padding: "6px 8px", marginRight: 4, border: "none", background: "none" }}
                        onClick={() => handleEditClick(it)}
                      >
                        ✏️
                      </button>
                      <button
                        className="btn btn-ghost"
                        style={{ padding: "6px 8px", color: "var(--danger)", border: "none", background: "none" }}
                        onClick={() => handleDelete(it.id)}
                      >
                        🗑️
                      </button>
                    </td>
                  </tr>
                ))}
                {filteredItems.length === 0 && (
                  <tr>
                    <td colSpan={7} style={{ textAlign: "center", padding: 32, color: "var(--slate)" }}>
                      No records found.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Calculator Side */}
      <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
        {/* Form Editor */}
        <form className="card" style={{ padding: 24 }} onSubmit={handleSubmit}>
          <h3 style={{ color: "var(--navy)", marginBottom: 18, fontSize: 16, borderBottom: "1px solid var(--line)", paddingBottom: 10 }}>
            {editingId !== null ? "Edit Journal Record" : "Add Journal Entry"}
          </h3>
          <div className="field">
            <label>Entity/Debit Account</label>
            <input className="input" value={entityA} onChange={(e) => setEntityA(e.target.value)} required />
          </div>
          <div className="field">
            <label>Entity/Credit Account</label>
            <input className="input" value={entityB} onChange={(e) => setEntityB(e.target.value)} required />
          </div>
          <div className="field" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
            <div>
              <label>Amount A / Debit</label>
              <input type="number" className="input" value={amountA} onChange={(e) => setAmountA(Number(e.target.value))} />
            </div>
            <div>
              <label>Amount B / Credit</label>
              <input type="number" className="input" value={amountB} onChange={(e) => setAmountB(Number(e.target.value))} />
            </div>
          </div>
          <div className="field" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
            <div>
              <label>Currency</label>
              <input className="input" value={currency} onChange={(e) => setCurrency(e.target.value)} />
            </div>
            <div>
              <label>Rate / Ownership %</label>
              <input type="number" className="input" value={rate} onChange={(e) => setRate(Number(e.target.value))} />
            </div>
          </div>
          <div className="field">
            <label>Status</label>
            <select className="select" value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="Pending Review">Pending Review</option>
              <option value="Approved">Approved</option>
              <option value="Verified">Verified</option>
              <option value="Audited">Audited</option>
              <option value="Translated">Translated</option>
            </select>
          </div>
          <button type="submit" className="btn btn-primary btn-block" style={{ marginTop: 10 }}>
            {editingId !== null ? "Update Entry" : "Post Entry"}
          </button>
        </form>

        {/* Dynamic calculators based on subpages */}
        {subpage === "minority_nci_computation" && (
          <div className="card" style={{ padding: 22 }}>
            <h4 style={{ color: "var(--navy)", fontSize: 15, marginBottom: 12 }}>NCI Calculator</h4>
            <div className="field">
              <label>Total Subsidiary Net Assets</label>
              <input type="number" className="input" value={netAssets} onChange={(e) => setNetAssets(Number(e.target.value))} />
            </div>
            <div className="field">
              <label>Parent Ownership %</label>
              <input type="number" className="input" value={ownershipPct} onChange={(e) => setOwnershipPct(Number(e.target.value))} />
            </div>
            <div style={{ background: "var(--navy-tint)", padding: 12, borderRadius: "var(--radius-sm)", fontSize: 13 }}>
              <div>Non-Controlling Interest (NCI) %: <strong>{(100 - ownershipPct).toFixed(2)}%</strong></div>
              <div style={{ marginTop: 4 }}>NCI Carrying Value: <strong>₹{nciVal.toLocaleString()}</strong></div>
            </div>
          </div>
        )}

        {subpage === "goodwill_valuation" && (
          <div className="card" style={{ padding: 22 }}>
            <h4 style={{ color: "var(--navy)", fontSize: 15, marginBottom: 12 }}>Goodwill / Purchase Price Allocation</h4>
            <div className="field">
              <label>Purchase Price Consideration</label>
              <input type="number" className="input" value={purchasePrice} onChange={(e) => setPurchasePrice(Number(e.target.value))} />
            </div>
            <div className="field">
              <label>Subsidiary Net Identifiable Assets</label>
              <input type="number" className="input" value={netAssets} onChange={(e) => setNetAssets(Number(e.target.value))} />
            </div>
            <div className="field">
              <label>Fair Value Adjustments (FVA)</label>
              <input type="number" className="input" value={fairValueAdjustments} onChange={(e) => setFairValueAdjustments(Number(e.target.value))} />
            </div>
            <div className="field">
              <label>Acquired Ownership %</label>
              <input type="number" className="input" value={ownershipPct} onChange={(e) => setOwnershipPct(Number(e.target.value))} />
            </div>
            <div style={{ background: "var(--navy-tint)", padding: 12, borderRadius: "var(--radius-sm)", fontSize: 13 }}>
              <div>Adjusted Net Assets: <strong>₹{totalAdjustedAssets.toLocaleString()}</strong></div>
              <div>Parent Share (Net Assets): <strong>₹{parentShareAssets.toLocaleString()}</strong></div>
              <div style={{ marginTop: 4 }}>Calculated Goodwill: <strong style={{ color: goodwillVal > 0 ? "var(--gold-strong)" : "var(--success)" }}>₹{goodwillVal.toLocaleString()}</strong></div>
            </div>
          </div>
        )}

        {subpage === "currency_translation" && (
          <div className="card" style={{ padding: 22 }}>
            <h4 style={{ color: "var(--navy)", fontSize: 15, marginBottom: 12 }}>Ind AS 21 Translation Tool</h4>
            <div className="field">
              <label>Source Currency Amount</label>
              <input type="number" className="input" value={baseAmount} onChange={(e) => setBaseAmount(Number(e.target.value))} />
            </div>
            <div className="field">
              <label>Current Exchange Rate</label>
              <input type="number" step="0.001" className="input" value={fxRate} onChange={(e) => setFxRate(Number(e.target.value))} />
            </div>
            <div style={{ background: "var(--navy-tint)", padding: 12, borderRadius: "var(--radius-sm)", fontSize: 13 }}>
              <div>Translated reporting currency value: <strong>₹{translatedVal.toLocaleString()}</strong></div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
