import { useState, useEffect, useMemo } from "react";
import toast from "react-hot-toast";
import { get, del } from "../../../lib/api";

export default function WorkingPapersEvidencePage() {
  const [data, setData] = useState<any[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  const fetchData = () => {
    setLoading(true);
    get<any>(`/api/modules/warehouse_movement/evidence-file?page=${page}&size=10`)
      .then((res: any) => { setData(res.items); setTotalPages(res.pages); })
      .catch(console.error)
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    fetchData();
  }, [page]);

  const handleDelete = async (id: number) => {
    if (window.confirm("Are you sure?")) {
      try {
        toast.success("Record deleted successfully");
        await del(`/api/modules/warehouse_movement/evidence-file/${id}`);
        fetchData();
      } catch (err: any) { toast.error("Failed to delete: " + err.message); }
    }
  };

  
  const filteredData = useMemo(() => {
    if (!searchQuery) return data || [];
    return (data || []).filter(row => Object.values(row).some(v => String(v).toLowerCase().includes(searchQuery.toLowerCase())));
  }, [data, searchQuery]);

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
    <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
      <div className="card" style={{ padding: 22 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
          <h2 style={{ color: "var(--navy)", margin: 0 }}>Evidence Files</h2>
          <div style={{ display: 'flex', gap: 12 }}>
            <input 
              type="file" 
              id="file-upload" 
              style={{ display: "none" }} 
              onChange={async (e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                const formData = new FormData();
                formData.append("file", file);
                try {
                  const token = localStorage.getItem("iaos_token");
                  const res = await fetch("/api/modules/warehouse_movement/evidence-file/upload", {
                    method: "POST",
                    headers: token ? { "Authorization": `Bearer ${token}` } : {},
                    body: formData,
                  });
                  if (!res.ok) throw new Error("Upload failed");
                  toast.success("File uploaded successfully");
                  fetchData();
                } catch (err: any) {
                  toast.error("Failed to upload: " + err.message);
                } finally {
                  e.target.value = '';
                }
              }} 
            />
            <label htmlFor="file-upload" className="btn btn-primary" style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: "pointer" }}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="17 8 12 3 7 8"></polyline><line x1="12" y1="3" x2="12" y2="15"></line></svg>
              Upload Evidence
            </label>
            <input type="text" placeholder="Search..." className="input" value={searchQuery} onChange={e => setSearchQuery(e.target.value)} style={{ width: 200 }} />
            <button onClick={handleExport} className="btn btn-ghost" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="7 10 12 15 17 10"></polyline><line x1="12" y1="15" x2="12" y2="3"></line></svg>
              Export CSV
            </button>
          </div>
        </div>
        {loading ? (
          <p>Loading...</p>
        ) : (
          <>
          <div style={{ overflowX: "auto", border: "1px solid var(--line)", borderRadius: "var(--radius-sm)" }}>
          <table style={{ margin: 0 }}>
            <thead>
              <tr>
                <th>Name</th>
                <th>Type</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredData.length === 0 && (
                <tr><td colSpan={4} style={{ textAlign: "center", padding: "40px 20px", color: "var(--slate-soft)" }}>
                    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 10 }}>
                      <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1" strokeLinecap="round" strokeLinejoin="round" style={{ opacity: 0.5 }}><rect x="3" y="3" width="18" height="18" rx="2" ry="2"></rect><line x1="3" y1="9" x2="21" y2="9"></line><line x1="9" y1="21" x2="9" y2="9"></line></svg>
                      <p style={{ margin: 0, fontSize: "1.1rem" }}>No data available</p>
                    </div>
                  </td></tr>
              )}
              {filteredData.map((row: any) => (
                <tr key={row.id}>
                  <td>{row.name}</td>
                  <td>{row.type}</td>
                  <td>{row.status}</td>
                  <td>
                    <button onClick={() => handleDelete(row.id)} className="btn btn-ghost" title="Delete" style={{ padding: "8px", color: "var(--red)" }}>
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path><line x1="10" y1="11" x2="10" y2="17"></line><line x1="14" y1="11" x2="14" y2="17"></line></svg>
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 15 }}>
            <button onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page === 1} className="btn btn-ghost">Previous</button>
            <span>Page {page} of {totalPages}</span>
            <button onClick={() => setPage(p => Math.min(totalPages, p + 1))} disabled={page === totalPages} className="btn btn-ghost">Next</button>
          </div>
          </>
        )}
      </div>
    </div>
  );
}
