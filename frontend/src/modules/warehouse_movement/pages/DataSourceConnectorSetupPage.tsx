import { useState, useEffect, useMemo } from "react";
import toast from "react-hot-toast";
import { get, post, put, del } from "../../../lib/api";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";

const schema = z.object({
  name: z.string().min(1, "Connector name is required"),
  type: z.enum(["SAP", "Oracle", "Microsoft Dynamics", "NetSuite", "Custom API"]),
  status: z.enum(["Active", "Inactive", "Pending"]),
  sync: z.string().optional(),
});

type FormData = z.infer<typeof schema>;

export default function DataSourceConnectorSetupPage() {
  const [data, setData] = useState<any[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [syncingIds, setSyncingIds] = useState<Set<number>>(new Set());

  const { register, handleSubmit, reset, setValue, formState: { errors } } = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: { name: '', type: 'SAP', status: 'Active', sync: 'Never' }
  });

  const fetchData = () => {
    setLoading(true);
    get<any>(`/api/modules/warehouse_movement/data-source?page=${page}&size=10`)
      .then((res: any) => { setData(res.items); setTotalPages(res.pages); })
      .catch(console.error)
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    fetchData();
  }, [page]);

  const onSubmit = async (formData: FormData) => {
    setIsSubmitting(true);
    try {
      if (editingId) {
        await put(`/api/modules/warehouse_movement/data-source/${editingId}`, formData);
      } else {
        await post(`/api/modules/warehouse_movement/data-source`, formData);
      }
      reset();
      setEditingId(null);
      toast.success("Record saved successfully");
      fetchData();
    } catch (err: any) {
      toast.error("Failed to save: " + err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleEdit = (row: any) => {
    setValue('name', row.name || "");
    // Force cast to avoid TS errors on any
    setValue('type', row.type as any || "SAP");
    setValue('status', row.status as any || "Active");
    setValue('sync', row.sync || "Never");
    setEditingId(row.id);
  };

  const handleDelete = async (id: number) => {
    if (window.confirm("Are you sure?")) {
      try {
        toast.success("Record deleted successfully");
        await del(`/api/modules/warehouse_movement/data-source/${id}`);
        fetchData();
      } catch (err: any) { toast.error("Failed to delete: " + err.message); }
    }
  };

  const handleSync = async (id: number) => {
    setSyncingIds(prev => new Set(prev).add(id));
    toast.success("Sync started in background...");
    try {
      await post(`/api/modules/warehouse_movement/data-source/${id}/sync`);
      fetchData(); // Fetch the "Syncing..." status
      setTimeout(() => {
        fetchData(); // Fetch the Success timestamp after the worker sleeps
        setSyncingIds(prev => {
          const next = new Set(prev);
          next.delete(id);
          return next;
        });
      }, 4000);
    } catch (err: any) {
      toast.error("Sync failed: " + err.message);
      setSyncingIds(prev => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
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
      <div className="card" style={{ padding: 24, background: "var(--canvas)", border: "1px solid var(--line)" }}>
        <h3 style={{ marginTop: 0, color: "var(--navy)" }}>Data Source - New Record</h3>
        <form onSubmit={handleSubmit(onSubmit)} style={{ display: "flex", gap: 10, alignItems: "flex-start", flexWrap: "wrap" }}>
          <div style={{ display: "flex", flexDirection: "column", gap: 5 }}>
            <label style={{ fontSize: "0.85rem" }}>Name</label>
            <input type="text" className="input" {...register("name")} />
            {errors.name && <span style={{ color: "var(--red)", fontSize: "0.75rem", marginTop: "-4px" }}>{errors.name.message}</span>}
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 5 }}>
            <label style={{ fontSize: "0.85rem" }}>Type</label>
            <select className="select" {...register("type")}>
              <option value="SAP">SAP</option>
              <option value="Oracle">Oracle</option>
              <option value="Microsoft Dynamics">Microsoft Dynamics</option>
              <option value="NetSuite">NetSuite</option>
              <option value="Custom API">Custom API</option>
            </select>
            {errors.type && <span style={{ color: "var(--red)", fontSize: "0.75rem", marginTop: "-4px" }}>{errors.type.message}</span>}
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 5 }}>
            <label style={{ fontSize: "0.85rem" }}>Status</label>
            <select className="select" {...register("status")}>
              <option value="Active">Active</option>
              <option value="Inactive">Inactive</option>
              <option value="Pending">Pending</option>
            </select>
            {errors.status && <span style={{ color: "var(--red)", fontSize: "0.75rem", marginTop: "-4px" }}>{errors.status.message}</span>}
          </div>
          <button type="submit" className="btn btn-primary" disabled={isSubmitting} style={{ marginTop: 21 }}>
            {isSubmitting ? "Saving..." : (editingId ? "Update Record" : <span style={{display: "flex", alignItems: "center", gap: 6}}><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line></svg>Add Record</span>)}
          </button>
        </form>
      </div>

      <div className="card" style={{ padding: 22 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
          <h2 style={{ color: "var(--navy)", margin: 0 }}>Data Source Records</h2>
          <div style={{ display: 'flex', gap: 12 }}>
            <input type="text" placeholder="Search..." className="input" value={searchQuery} onChange={e => setSearchQuery(e.target.value)} style={{ width: 200 }} />
            <button onClick={handleExport} className="btn btn-ghost" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="7 10 12 15 17 10"></polyline><line x1="12" y1="15" x2="12" y2="3"></line></svg>
              Export CSV
            </button>
          </div>
        </div>
        {loading && data.length === 0 ? (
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
                <th>Last Sync</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredData.length === 0 && (
                <tr><td colSpan={5} style={{ textAlign: "center", padding: "40px 20px", color: "var(--slate-soft)" }}>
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
                  <td><span className={`badge ${row.status === 'Active' ? 'badge-success' : 'badge-gold'}`}>{row.status}</span></td>
                  <td>
                    {row.sync === "Syncing..." ? (
                       <span style={{ display: "flex", alignItems: "center", gap: 4, color: "var(--blue)" }}>
                         <svg className="spinner" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 12a9 9 0 1 1-6.219-8.56"></path></svg>
                         Syncing...
                       </span>
                    ) : row.sync}
                  </td>
                  <td style={{ display: "flex", gap: 8 }}>
                    <button onClick={() => handleSync(row.id)} disabled={syncingIds.has(row.id) || row.sync === "Syncing..."} className="btn btn-ghost" title="Sync Now" style={{ padding: "8px", color: "var(--blue)" }}>
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="23 4 23 10 17 10"></polyline><polyline points="1 20 1 14 7 14"></polyline><path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"></path></svg>
                    </button>
                    <button onClick={() => handleEdit(row)} className="btn btn-ghost" title="Edit" style={{ padding: "8px" }}>
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path></svg>
                    </button>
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
      <style>{`
        @keyframes spin { 100% { transform: rotate(360deg); } }
        .spinner { animation: spin 1s linear infinite; }
      `}</style>
    </div>
  );
}
