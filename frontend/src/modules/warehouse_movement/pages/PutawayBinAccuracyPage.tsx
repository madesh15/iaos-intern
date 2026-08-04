import { useState, useMemo, useEffect } from "react";
import { get } from "../../../lib/api";

export default function PutawayBinAccuracyPage() {
  const [showMismatchOnly, setShowMismatchOnly] = useState(false);
  const [data, setData] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    get<any>("/api/modules/warehouse_movement/putaway-accuracy?page=1&size=100")
      .then((res) => setData(res.items || []))
      .catch(console.error)
      .finally(() => setLoading(false));
  }, []);

  const [searchQuery, setSearchQuery] = useState("");

  const filteredData = useMemo(() => {
    let result = data.filter(d => !showMismatchOnly || d.status === "Mismatch");
    if (searchQuery) {
      result = result.filter(row => Object.values(row).some(v => String(v).toLowerCase().includes(searchQuery.toLowerCase())));
    }
    return result;
  }, [data, showMismatchOnly, searchQuery]);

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

  return (
    <div className="card" style={{ padding: 22 }}>
      <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 16 }}>
        <h2 style={{ color: "var(--navy)", margin: 0 }}>Put-away & Bin Accuracy</h2>
        <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
          <label style={{ display: "flex", alignItems: "center", gap: 8, cursor: "pointer" }}>
            <input type="checkbox" checked={showMismatchOnly} onChange={e => setShowMismatchOnly(e.target.checked)} />
            Show Mismatches Only
          </label>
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
            <th>Task ID</th>
            <th>Item</th>
            <th>Expected Bin</th>
            <th>Actual Bin</th>
            <th>Status</th>
          </tr>
        </thead>
        <tbody>
          {loading ? <tr><td colSpan={5} style={{textAlign: "center"}}>Loading...</td></tr> :
           filteredData.length === 0 ? <tr><td colSpan={5} style={{textAlign: "center"}}>No records found</td></tr> :
           filteredData.map((row: any) => (
            <tr key={row.id}>
              <td><strong>{row.task_id || row.id}</strong></td>
              <td>{row.item}</td>
              <td>{row.expected}</td>
              <td>{row.actual}</td>
              <td><span className={`badge ${row.status === 'Match' ? 'badge-success' : 'badge-danger'}`}>{row.status}</span></td>
            </tr>
          ))}
        </tbody>
      
        </table>
          </div>
        
    </div>
  );
}
