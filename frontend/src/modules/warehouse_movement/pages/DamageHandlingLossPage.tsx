import { useState, useMemo, useEffect } from "react";
import { get } from "../../../lib/api";
import { useCurrency } from "../CurrencyContext";

export default function DamageHandlingLossPage() {
  const [incidents, setIncidents] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const { formatCurrency } = useCurrency();

  useEffect(() => {
    get<any>("/api/modules/warehouse_movement/damage-incident?page=1&size=100")
      .then((res) => setIncidents(res.items || []))
      .catch(console.error)
      .finally(() => setLoading(false));
  }, []);

  const [searchQuery, setSearchQuery] = useState("");

  const filteredData = useMemo(() => {
    if (!searchQuery) return incidents || [];
    return (incidents || []).filter(row => Object.values(row).some(v => String(v).toLowerCase().includes(searchQuery.toLowerCase())));
  }, [incidents, searchQuery]);

  const handleExport = () => {
    if (!filteredData || filteredData.length === 0) return;
    const headers = Object.keys(filteredData[0]).join(",");
    const csv = [headers, ...filteredData.map(row => Object.values(row).map(v => `"${v}"`).join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "export.csv";
    a.click();
  };

  const totalLoss = useMemo(() => {
    return incidents.reduce((sum, inc) => sum + (Number(inc.value) || 0), 0);
  }, [incidents]);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
      <div className="card" style={{ padding: 22, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <div>
          <h2 style={{ color: "var(--navy)", margin: "0 0 8px 0" }}>Total Loss Value (MTD)</h2>
          <h1 style={{ margin: 0, color: "var(--red)" }}>{formatCurrency(totalLoss)}</h1>
        </div>
        <div style={{ width: 200, height: 60, background: "linear-gradient(90deg, #ffebee 0%, #ffcdd2 100%)", borderRadius: 8, display: "flex", alignItems: "center", justifyContent: "center", color: "var(--red)", fontWeight: "bold" }}>
          +12% vs Last Month
        </div>
      </div>
      
      <div className="card" style={{ padding: 22 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
          <h2 style={{ color: "var(--navy)", margin: 0 }}>Damage Incidents</h2>
          <div style={{ display: 'flex', gap: 12 }}>
            <input type="text" placeholder="Search..." className="input" value={searchQuery} onChange={e => setSearchQuery(e.target.value)} style={{ width: 200 }} />
            <button onClick={handleExport} className="btn btn-ghost" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="7 10 12 15 17 10"></polyline><line x1="12" y1="15" x2="12" y2="3"></line></svg>
              Export CSV
            </button>
          </div>
        </div>
        <div style={{ overflowX: "auto", border: "1px solid var(--line)", borderRadius: "var(--radius-sm)" }}>
          <table style={{ margin: 0 }}>
          <thead>
            <tr>
              <th>Incident</th>
              <th>Item</th>
              <th>Cause Tag</th>
              <th>Loss Value</th>
              <th>Date</th>
            </tr>
          </thead>
          <tbody>
            {loading ? <tr><td colSpan={5} style={{textAlign: "center"}}>Loading...</td></tr> : 
             filteredData.length === 0 ? <tr><td colSpan={5} style={{textAlign: "center"}}>No incidents found</td></tr> :
             filteredData.map((row: any) => (
              <tr key={row.id}>
                <td><strong>{row.incident_id || row.id}</strong></td>
                <td>{row.item}</td>
                <td><span className="badge badge-gold">{row.cause}</span></td>
                <td>{formatCurrency(row.value)}</td>
                <td>{row.date}</td>
              </tr>
            ))}
          </tbody>
        
        </table>
          </div>
        
      </div>
    </div>
  );
}
