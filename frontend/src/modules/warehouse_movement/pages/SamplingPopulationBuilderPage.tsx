import { useState } from "react";
import { get } from "../../../lib/api";
import toast from "react-hot-toast";

export default function SamplingPopulationBuilderPage() {
  const [loading, setLoading] = useState(false);
  const [sampleData, setSampleData] = useState<any[]>([]);
  const [populationCount, setPopulationCount] = useState(0);

  const handleGenerate = async () => {
    setLoading(true);
    try {
      // Fetch data from gate-entry as a proxy for "Goods Receipts"
      const res = await get<any>("/api/modules/warehouse_movement/gate-entry?page=1&size=100");
      const items = res.items || [];
      setPopulationCount(res.total || items.length);
      
      // Select random sample of n=25 or fewer
      const shuffled = [...items].sort(() => 0.5 - Math.random());
      const sample = shuffled.slice(0, Math.min(25, items.length));
      setSampleData(sample);
      toast.success("Sample generated successfully");
    } catch (err: any) {
      toast.error("Failed to fetch data: " + err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ display: "grid", gap: 24, gridTemplateColumns: "1fr 1.5fr" }}>
      <div className="card" style={{ padding: 22 }}>
        <h2 style={{ color: "var(--navy)", margin: "0 0 16px 0" }}>Population Builder</h2>
        <div className="field">
          <label>Data Set</label>
          <select className="select">
            <option>All Goods Receipts</option>
            <option>Dispatches</option>
          </select>
        </div>
        <div className="field">
          <label>Sample Size Method</label>
          <select className="select">
            <option>Random (n=25)</option>
            <option>Monetary Unit Sampling</option>
            <option>High Value Stratified</option>
          </select>
        </div>
        <button onClick={handleGenerate} disabled={loading} className="btn btn-primary btn-block">
          {loading ? "Generating..." : "Generate Sample"}
        </button>
      </div>
      
      <div className="card" style={{ padding: 22 }}>
        <h2 style={{ color: "var(--navy)", margin: "0 0 16px 0" }}>Sample Results</h2>
        <p style={{ color: "var(--slate)" }}>Population: {populationCount} records. Sample: {sampleData.length} selected.</p>
        <div style={{ overflowX: "auto", border: "1px solid var(--line)", borderRadius: "var(--radius-sm)" }}>
          <table style={{ margin: 0 }}>
          <thead>
            <tr>
              <th>ID</th>
              <th>Date / Reason</th>
              <th>Value / Status</th>
            </tr>
          </thead>
          <tbody>
            {sampleData.length === 0 ? (
              <tr><td colSpan={3} style={{textAlign: "center"}}>No sample generated yet</td></tr>
            ) : (
              sampleData.map((row) => (
                <tr key={row.id}>
                  <td><strong>{row.gate_id || row.id}</strong></td>
                  <td>{row.reason || "N/A"}</td>
                  <td>{row.status || "N/A"}</td>
                </tr>
              ))
            )}
          </tbody>
        
        </table>
        </div>
      </div>
    </div>
  );
}
