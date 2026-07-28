import React, { useEffect, useState } from "react";
import { get, post, put, del } from "../../../lib/api";
import { Icon } from "../../../components/Icon";

interface Props {
  subpage: string;
  title: string;
  description: string;
}

interface ICItem {
  id: number;
  entity_a: string;
  entity_b: string;
  amount_a: number;
  amount_b: number;
  currency: string;
  variance: number;
  rate: number;
  status: string;
}

export default function ICReconciliationView({ subpage, title, description }: Props) {
  const [items, setItems] = useState<ICItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");

  // Edit / Form State
  const [editingId, setEditingId] = useState<number | null>(null);
  const [entityA, setEntityA] = useState("Cap Corp Parent");
  const [entityB, setEntityB] = useState("Cap Corp UK Ltd");
  const [amountA, setAmountA] = useState(1500000);
  const [amountB, setAmountB] = useState(1485000);
  const [currency, setCurrency] = useState("USD");
  const [rate, setRate] = useState(1.0);
  const [status, setStatus] = useState("Unmatched");

  // Transfer pricing mark-up states
  const [markupPct, setMarkupPct] = useState(15.0);
  const [tpThreshold, setTpThreshold] = useState(12.5);

  // Loan and Interest calculations
  const [loanPrincipal, setLoanPrincipal] = useState(5000000);
  const [interestRate, setInterestRate] = useState(8.5);
  const [accruedInterest, setAccruedInterest] = useState(425000);

  // Comments for unmatched differences
  const [comments, setComments] = useState<Record<number, string[]>>({
    1: ["Difference under investigation due to cut-off timing mismatch.", "Supplier invoice processed in entity B in next period."],
  });
  const [newComment, setNewComment] = useState("");

  const refreshData = async () => {
    setLoading(true);
    try {
      const data = await get<ICItem[]>(`/api/modules/inter_company_consolidation/transactions/${subpage}`);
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
    setEntityB("Cap Corp UK Ltd");
    setAmountA(1500000);
    setAmountB(1485000);
    setCurrency("USD");
    setRate(1.0);
    setStatus("Unmatched");
  };

  const handleEditClick = (item: ICItem) => {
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
    const variance = amountA - amountB;
    const finalStatus = Math.abs(variance) < 0.01 ? "Matched" : status;

    const payload = {
      entity_a: entityA,
      entity_b: entityB,
      amount_a: Number(amountA),
      amount_b: Number(amountB),
      currency,
      variance,
      rate: Number(rate),
      status: finalStatus,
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
      alert("Error saving transaction: " + err);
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
    if (subpage === "ic_balance_reconciliation" || subpage === "unmatched_ic_difference") {
      defaults = [
        { entity_a: "Cap Corp Parent", entity_b: "Cap Corp Germany GmbH", amount_a: 12500000, amount_b: 12500000, currency: "EUR", rate: 1.0, status: "Matched" },
        { entity_a: "Cap Corp Parent", entity_b: "Cap Corp USA Inc", amount_a: 8500000, amount_b: 8400000, currency: "USD", rate: 1.0, status: "Unmatched" },
        { entity_a: "Cap Corp India Pvt Ltd", entity_b: "Cap Corp UK Ltd", amount_a: 4200000, amount_b: 4185000, currency: "GBP", rate: 1.0, status: "Under Review" },
      ];
    } else if (subpage === "ic_pricing_markup") {
      defaults = [
        { entity_a: "Cap Corp Germany GmbH", entity_b: "Cap Corp Parent", amount_a: 12.0, amount_b: 12.5, currency: "% Margin", rate: 1.0, status: "Compliant" },
        { entity_a: "Cap Corp USA Inc", entity_b: "Cap Corp UK Ltd", amount_a: 18.5, amount_b: 15.0, currency: "% Margin", rate: 1.0, status: "Review Required" },
      ];
    } else if (subpage === "ic_loan_interest") {
      defaults = [
        { entity_a: "Cap Corp Parent", entity_b: "Cap Corp India Pvt Ltd", amount_a: 50000000, amount_b: 50000000, currency: "INR", rate: 8.5, status: "Active" },
        { entity_a: "Cap Corp Germany GmbH", entity_b: "Cap Corp UK Ltd", amount_a: 15000000, amount_b: 14950000, currency: "EUR", rate: 4.25, status: "Variance Detected" },
      ];
    } else if (subpage === "unrealised_profit_stock") {
      defaults = [
        { entity_a: "Cap Corp Germany (Seller)", entity_b: "Cap Corp USA (Buyer)", amount_a: 350000, amount_b: 52500, currency: "EUR", rate: 15.0, status: "Eliminated" },
      ];
    } else {
      defaults = [
        { entity_a: "Cap Corp Parent", entity_b: "Cap Corp Germany GmbH", amount_a: 1500000, amount_b: 1500000, currency: "EUR", rate: 1.0, status: "Eliminated" },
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

  const runAutoMatching = async () => {
    setLoading(true);
    try {
      for (const it of items) {
        if (it.status === "Unmatched" && Math.abs(it.variance) < 1.0) {
          await put(`/api/modules/inter_company_consolidation/transactions/${subpage}/${it.id}`, {
            ...it,
            status: "Matched",
          });
        }
      }
      refreshData();
    } catch (err) {
      alert("Auto matching failed: " + err);
    } finally {
      setLoading(false);
    }
  };

  const handleAddComment = (itemId: number) => {
    if (!newComment.trim()) return;
    setComments((prev) => ({
      ...prev,
      [itemId]: [...(prev[itemId] || []), newComment],
    }));
    setNewComment("");
  };

  // Export File (Simulated for PDF/Excel/CSV/Print)
  const handleExport = (format: "csv" | "excel" | "pdf" | "print") => {
    if (format === "print") {
      window.print();
      return;
    }

    let fileContent = "";
    let mimeType = "text/plain";
    let fileName = `${subpage}_export.${format}`;

    if (format === "csv") {
      fileContent = "Entity A,Entity B,Amount A,Amount B,Currency,Variance,Status\n" +
        items.map(it => `"${it.entity_a}","${it.entity_b}",${it.amount_a},${it.amount_b},"${it.currency}",${it.variance},"${it.status}"`).join("\n");
      mimeType = "text/csv";
    } else if (format === "excel") {
      fileContent = "XML EXCEL WORKBOOK DATA MOCK\n" + JSON.stringify(items, null, 2);
      mimeType = "application/vnd.ms-excel";
    } else {
      fileContent = "PDF DOCUMENT EXPORT MOCK\n" + JSON.stringify(items, null, 2);
      mimeType = "application/pdf";
    }

    const blob = new Blob([fileContent], { type: mimeType });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = fileName;
    link.click();
  };

  const filteredItems = items.filter(
    (it) =>
      it.entity_a.toLowerCase().includes(searchQuery.toLowerCase()) ||
      it.entity_b.toLowerCase().includes(searchQuery.toLowerCase()) ||
      it.status.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const getStatusBadge = (s: string) => {
    const st = s.toLowerCase();
    if (["matched", "compliant", "eliminated"].includes(st)) return "badge-success";
    if (["under review", "review required", "active"].includes(st)) return "badge-gold";
    if (["unmatched", "variance detected"].includes(st)) return "badge-danger";
    return "badge-slate";
  };

  return (
    <div style={{ display: "grid", gap: 24, gridTemplateColumns: "1.75fr 1fr" }}>
      {/* List Side */}
      <div className="card" style={{ display: "flex", flexDirection: "column", height: "fit-content" }}>
        <div style={{ padding: "20px 24px", borderBottom: "1px solid var(--line)" }}>
          <div style={{ display: "flex", justifyContent: "use-between", alignItems: "flex-start", gap: 16 }}>
            <div style={{ flex: 1 }}>
              <h2 style={{ fontSize: 19, color: "var(--navy)", marginBottom: 4 }}>{title}</h2>
              <p style={{ fontSize: 13.5, color: "var(--slate)" }}>{description}</p>
            </div>
            <div style={{ display: "flex", gap: 8 }}>
              {subpage === "ic_balance_reconciliation" && items.some(i => i.status === "Unmatched") && (
                <button className="btn btn-primary" onClick={runAutoMatching} style={{ fontSize: 13, padding: "8px 12px" }}>
                  ⚡ Auto Match
                </button>
              )}
              {items.length === 0 && !loading && (
                <button className="btn btn-gold" onClick={seedDefaults} style={{ fontSize: 13, padding: "8px 12px" }}>
                  💡 Seed Defaults
                </button>
              )}
            </div>
          </div>

          <div style={{ marginTop: 16, display: "flex", gap: 12, flexWrap: "wrap" }}>
            <div style={{ position: "relative", flex: 1, minWidth: 200 }}>
              <input
                className="input"
                style={{ paddingLeft: 34, fontSize: 14 }}
                placeholder="Search entities, status..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
              <span style={{ position: "absolute", left: 10, top: 12, color: "var(--slate-soft)" }}>🔍</span>
            </div>
            <div style={{ display: "flex", gap: 6 }}>
              <button className="btn btn-ghost" onClick={() => handleExport("csv")} style={{ padding: "8px 12px", fontSize: 13 }}>CSV</button>
              <button className="btn btn-ghost" onClick={() => handleExport("excel")} style={{ padding: "8px 12px", fontSize: 13 }}>Excel</button>
              <button className="btn btn-ghost" onClick={() => handleExport("pdf")} style={{ padding: "8px 12px", fontSize: 13 }}>PDF</button>
              <button className="btn btn-ghost" onClick={() => handleExport("print")} style={{ padding: "8px 12px", fontSize: 13 }}>Print</button>
              <button className="btn btn-ghost" onClick={refreshData} style={{ padding: "8px 10px" }}>🔄</button>
            </div>
          </div>
        </div>

        {loading ? (
          <p style={{ padding: 24, textAlign: "center", color: "var(--slate)" }}>Loading entries...</p>
        ) : (
          <div style={{ overflowX: "auto" }}>
            <table>
              <thead>
                {subpage === "ic_pricing_markup" ? (
                  <tr>
                    <th>Entity A (Seller)</th>
                    <th>Entity B (Buyer)</th>
                    <th>Charged Margin (%)</th>
                    <th>Statutory Benchmark (%)</th>
                    <th>Status</th>
                    <th style={{ width: 100, textAlign: "right" }}>Actions</th>
                  </tr>
                ) : subpage === "ic_loan_interest" ? (
                  <tr>
                    <th>Lender Entity</th>
                    <th>Borrower Entity</th>
                    <th>Principal Amount</th>
                    <th>Interest Rate (%)</th>
                    <th>Status</th>
                    <th style={{ width: 100, textAlign: "right" }}>Actions</th>
                  </tr>
                ) : subpage === "unrealised_profit_stock" ? (
                  <tr>
                    <th>Seller Entity</th>
                    <th>Buyer Entity</th>
                    <th>Transfer Price</th>
                    <th>Unrealised Margin (%)</th>
                    <th>Status</th>
                    <th style={{ width: 100, textAlign: "right" }}>Actions</th>
                  </tr>
                ) : (
                  <tr>
                    <th>Entity A (Receivable)</th>
                    <th>Entity B (Payable)</th>
                    <th>Balance A</th>
                    <th>Balance B</th>
                    <th>Variance</th>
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
                    {subpage === "ic_pricing_markup" ? (
                      <>
                        <td>{it.amount_a.toFixed(2)}%</td>
                        <td>{it.amount_b.toFixed(2)}%</td>
                      </>
                    ) : subpage === "ic_loan_interest" ? (
                      <>
                        <td>{it.amount_a.toLocaleString()} {it.currency}</td>
                        <td>{it.rate.toFixed(2)}%</td>
                      </>
                    ) : subpage === "unrealised_profit_stock" ? (
                      <>
                        <td>{it.amount_a.toLocaleString()} {it.currency}</td>
                        <td>{it.rate.toFixed(2)}%</td>
                      </>
                    ) : (
                      <>
                        <td>{it.amount_a.toLocaleString()} {it.currency}</td>
                        <td>{it.amount_b.toLocaleString()} {it.currency}</td>
                        <td style={{ fontWeight: 600, color: Math.abs(it.variance) > 0.01 ? "var(--danger)" : "var(--success)" }}>
                          {it.variance.toLocaleString()}
                        </td>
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
                        title="Edit"
                      >
                        ✏️
                      </button>
                      <button
                        className="btn btn-ghost"
                        style={{ padding: "6px 8px", color: "var(--danger)", border: "none", background: "none" }}
                        onClick={() => handleDelete(it.id)}
                        title="Delete"
                      >
                        🗑️
                      </button>
                    </td>
                  </tr>
                ))}
                {filteredItems.length === 0 && (
                  <tr>
                    <td colSpan={6} style={{ textAlign: "center", padding: 32, color: "var(--slate)" }}>
                      No records found. Seed defaults or create one.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Form / Editor Side */}
      <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
        <form className="card" style={{ padding: 24, height: "fit-content" }} onSubmit={handleSubmit}>
          <h3 style={{ color: "var(--navy)", marginBottom: 18, fontSize: 16, borderBottom: "1px solid var(--line)", paddingBottom: 10 }}>
            {editingId !== null ? "Modify Audit Transaction" : "Log Intercompany Item"}
          </h3>

          <div className="field">
            <label>Entity A (Receivable / Seller / Lender)</label>
            <input className="input" value={entityA} onChange={(e) => setEntityA(e.target.value)} required />
          </div>

          <div className="field">
            <label>Entity B (Payable / Buyer / Borrower)</label>
            <input className="input" value={entityB} onChange={(e) => setEntityB(e.target.value)} required />
          </div>

          <div className="field" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
            <div>
              <label>{subpage === "ic_pricing_markup" ? "Charged Margin (%)" : "Balance A (Receivable)"}</label>
              <input
                type="number"
                className="input"
                value={amountA}
                onChange={(e) => setAmountA(Number(e.target.value))}
              />
            </div>
            <div>
              <label>{subpage === "ic_pricing_markup" ? "Benchmark Margin (%)" : "Balance B (Payable)"}</label>
              <input
                type="number"
                className="input"
                value={amountB}
                disabled={subpage === "ic_loan_interest" || subpage === "unrealised_profit_stock"}
                onChange={(e) => setAmountB(Number(e.target.value))}
              />
            </div>
          </div>

          <div className="field" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
            <div>
              <label>Currency / Unit</label>
              <input className="input" value={currency} onChange={(e) => setCurrency(e.target.value)} />
            </div>
            <div>
              <label>{subpage === "ic_loan_interest" ? "Interest Rate (%)" : subpage === "unrealised_profit_stock" ? "Unrealised %" : "FX Rate"}</label>
              <input
                type="number"
                step="0.001"
                className="input"
                value={rate}
                onChange={(e) => setRate(Number(e.target.value))}
              />
            </div>
          </div>

          <div className="field">
            <label>Matching Status</label>
            <select className="select" value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="Matched">Matched</option>
              <option value="Unmatched">Unmatched</option>
              <option value="Under Review">Under Review</option>
              <option value="Active">Active</option>
              <option value="Review Required">Review Required</option>
              <option value="Variance Detected">Variance Detected</option>
              <option value="Eliminated">Eliminated</option>
            </select>
          </div>

          <div style={{ display: "flex", gap: 10, marginTop: 10 }}>
            <button type="submit" className="btn btn-primary" style={{ flex: 1 }}>
              {editingId !== null ? "Update" : "Add Record"}
            </button>
            {editingId !== null && (
              <button type="button" className="btn btn-ghost" onClick={resetForm}>Cancel</button>
            )}
          </div>
        </form>

        {/* Actionable items specific to subpages */}
        {subpage === "unmatched_ic_difference" && items.length > 0 && (
          <div className="card" style={{ padding: 22 }}>
            <h4 style={{ color: "var(--navy)", fontSize: 15, marginBottom: 12 }}>Triage Conversation Thread</h4>
            <div style={{ display: "flex", flexDirection: "column", gap: 10, maxHeight: 150, overflowY: "auto", marginBottom: 12 }}>
              {(comments[items[0].id] || []).map((c, i) => (
                <div key={i} style={{ background: "var(--canvas)", padding: "8px 12px", borderRadius: "var(--radius-sm)", fontSize: 13 }}>
                  <p style={{ color: "var(--slate)", margin: 0 }}>{c}</p>
                </div>
              ))}
            </div>
            <div style={{ display: "flex", gap: 8 }}>
              <input
                className="input"
                style={{ fontSize: 13 }}
                placeholder="Post adjustment note..."
                value={newComment}
                onChange={(e) => setNewComment(e.target.value)}
              />
              <button className="btn btn-primary" onClick={() => handleAddComment(items[0].id)} style={{ padding: "8px 12px", fontSize: 13 }}>
                Post
              </button>
            </div>
          </div>
        )}

        {subpage === "ic_pricing_markup" && (
          <div className="card" style={{ padding: 22 }}>
            <h4 style={{ color: "var(--navy)", fontSize: 15, marginBottom: 12 }}>Arm's Length Benchmark Test</h4>
            <div className="field">
              <label>Statutory TP Benchmark (%)</label>
              <input type="number" className="input" value={tpThreshold} onChange={(e) => setTpThreshold(Number(e.target.value))} />
            </div>
            <div style={{ background: "var(--navy-tint)", padding: 12, borderRadius: "var(--radius-sm)", fontSize: 13 }}>
              <strong>Transfer Pricing Alert Status:</strong>
              {items.some(i => i.amount_a < tpThreshold) ? (
                <p style={{ color: "var(--danger)", margin: "4px 0 0 0" }}>⚠️ Deviation detected! Certain inter-company margins fall below benchmark rate.</p>
              ) : (
                <p style={{ color: "var(--success)", margin: "4px 0 0 0" }}>✓ All logged margins pass the transfer pricing benchmark.</p>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
