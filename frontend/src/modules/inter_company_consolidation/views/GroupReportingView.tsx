import React, { useEffect, useState } from "react";
import { get, post, put, del } from "../../../lib/api";

interface Props {
  subpage: string;
  title: string;
  description: string;
}

interface GroupItem {
  id: number;
  entity_name: string;
  entity_type: string; // Parent, Subsidiary, Associate, Joint Venture
  ownership_pct: number;
  consolidation_method: string;
}

export default function GroupReportingView({ subpage, title, description }: Props) {
  const [items, setItems] = useState<GroupItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");

  // Editor State
  const [editingId, setEditingId] = useState<number | null>(null);
  const [entityName, setEntityName] = useState("Cap Corp Parent");
  const [entityType, setEntityType] = useState("Parent");
  const [ownershipPct, setOwnershipPct] = useState(100.0);
  const [consolMethod, setConsolMethod] = useState("Full");

  // Segment reporting state
  const [segments, setSegments] = useState<any[]>([
    { name: "North America Operations", revenue: 45000000, profit: 9200000, assets: 120000000 },
    { name: "Europe & UK Services", revenue: 32000000, profit: 5400000, assets: 95000000 },
    { name: "APAC Manufacturing", revenue: 58000000, profit: 12500000, assets: 150000000 },
  ]);

  // Group reporting packages submission status
  const [submissionStatus, setSubmissionStatus] = useState<any[]>([
    { entity: "Cap Corp Germany GmbH", package: "Q2 Reporting Package", status: "Submitted", date: "2026-07-15" },
    { entity: "Cap Corp USA Inc", package: "Q2 Reporting Package", status: "Submitted", date: "2026-07-16" },
    { entity: "Cap Corp UK Ltd", package: "Q2 Reporting Package", status: "Under Review", date: "2026-07-18" },
    { entity: "Cap Corp India Pvt Ltd", package: "Q2 Reporting Package", status: "Pending", date: "" },
  ]);

  const refreshData = async () => {
    setLoading(true);
    try {
      const data = await get<GroupItem[]>(`/api/modules/inter_company_consolidation/group-structure`);
      setItems(data);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (subpage === "group_structure") {
      refreshData();
    } else {
      setLoading(false);
    }
    resetForm();
  }, [subpage]);

  const resetForm = () => {
    setEditingId(null);
    setEntityName("");
    setEntityType("Subsidiary");
    setOwnershipPct(80.0);
    setConsolMethod("Full");
  };

  const handleEditClick = (item: GroupItem) => {
    setEditingId(item.id);
    setEntityName(item.entity_name);
    setEntityType(item.entity_type);
    setOwnershipPct(item.ownership_pct);
    setConsolMethod(item.consolidation_method);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!entityName.trim()) return;

    const payload = {
      entity_name: entityName,
      entity_type: entityType,
      ownership_pct: Number(ownershipPct),
      consolidation_method: consolMethod,
    };

    try {
      if (editingId !== null) {
        await put(`/api/modules/inter_company_consolidation/group-structure/${editingId}`, payload);
      } else {
        await post(`/api/modules/inter_company_consolidation/group-structure`, payload);
      }
      resetForm();
      refreshData();
    } catch (err) {
      alert("Error saving entity: " + err);
    }
  };

  const handleDelete = async (id: number) => {
    if (!confirm("Are you sure you want to delete this entity from group structure?")) return;
    try {
      await del(`/api/modules/inter_company_consolidation/group-structure/${id}`);
      refreshData();
    } catch (err) {
      alert("Error deleting entity: " + err);
    }
  };

  const seedDefaults = async () => {
    setLoading(true);
    const defaults = [
      { entity_name: "Cap Corp Parent", entity_type: "Parent", ownership_pct: 100.0, consolidation_method: "Full" },
      { entity_name: "Cap Corp Germany GmbH", entity_type: "Subsidiary", ownership_pct: 80.0, consolidation_method: "Full" },
      { entity_name: "Cap Corp USA Inc", entity_type: "Subsidiary", ownership_pct: 100.0, consolidation_method: "Full" },
      { entity_name: "Cap Corp UK Ltd", entity_type: "Associate", ownership_pct: 35.0, consolidation_method: "Equity" },
      { entity_name: "Cap Corp India Pvt Ltd", entity_type: "Joint Venture", ownership_pct: 50.0, consolidation_method: "Equity" },
    ];

    try {
      for (const preset of defaults) {
        await post(`/api/modules/inter_company_consolidation/group-structure`, preset);
      }
      refreshData();
    } catch (err) {
      alert("Seeding failed: " + err);
    } finally {
      setLoading(false);
    }
  };

  const filteredItems = items.filter((it) =>
    it.entity_name.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const getBadgeClass = (status: string) => {
    const s = status.toLowerCase();
    if (["submitted", "full", "parent"].includes(s)) return "badge-success";
    if (["under review", "equity", "subsidiary"].includes(s)) return "badge-gold";
    if (["pending", "associate", "joint venture"].includes(s)) return "badge-slate";
    return "badge-slate";
  };

  const renderGroupStructure = () => (
    <div style={{ display: "grid", gap: 24, gridTemplateColumns: "1.75fr 1fr" }}>
      <div className="card" style={{ display: "flex", flexDirection: "column", height: "fit-content" }}>
        <div style={{ padding: "20px 24px", borderBottom: "1px solid var(--line)" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 16 }}>
            <div>
              <h2 style={{ fontSize: 19, color: "var(--navy)", marginBottom: 4 }}>Group Entity Hierarchy</h2>
              <p style={{ fontSize: 13.5, color: "var(--slate)" }}>{description}</p>
            </div>
            {items.length === 0 && !loading && (
              <button className="btn btn-gold" onClick={seedDefaults} style={{ fontSize: 13, padding: "8px 12px" }}>
                💡 Seed Structure
              </button>
            )}
          </div>
          <div style={{ marginTop: 16, display: "flex", gap: 10 }}>
            <input
              className="input"
              style={{ fontSize: 14 }}
              placeholder="Search group entities..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
            <button className="btn btn-ghost" onClick={refreshData} style={{ padding: "10px" }}>🔄</button>
          </div>
        </div>

        {loading ? (
          <p style={{ padding: 24, textAlign: "center", color: "var(--slate)" }}>Loading structure...</p>
        ) : (
          <div style={{ overflowX: "auto" }}>
            <table>
              <thead>
                <tr>
                  <th>Entity name</th>
                  <th>Type</th>
                  <th>Ownership %</th>
                  <th>Consolidation Method</th>
                  <th style={{ width: 100, textAlign: "right" }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredItems.map((it) => (
                  <tr key={it.id}>
                    <td style={{ fontWeight: 600, color: "var(--navy)" }}>{it.entity_name}</td>
                    <td><span className={`badge ${getBadgeClass(it.entity_type)}`}>{it.entity_type}</span></td>
                    <td>{it.ownership_pct.toFixed(1)}%</td>
                    <td>{it.consolidation_method}</td>
                    <td style={{ textAlign: "right" }}>
                      <button className="btn btn-ghost" style={{ padding: "6px 8px", marginRight: 4 }} onClick={() => handleEditClick(it)}>✏️</button>
                      <button className="btn btn-ghost" style={{ padding: "6px 8px", color: "var(--danger)" }} onClick={() => handleDelete(it.id)}>🗑️</button>
                    </td>
                  </tr>
                ))}
                {filteredItems.length === 0 && (
                  <tr>
                    <td colSpan={5} style={{ textAlign: "center", padding: 32, color: "var(--slate)" }}>
                      No group entities added yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <form className="card" style={{ padding: 24, height: "fit-content" }} onSubmit={handleSubmit}>
        <h3 style={{ color: "var(--navy)", marginBottom: 18, fontSize: 16, borderBottom: "1px solid var(--line)", paddingBottom: 10 }}>
          {editingId !== null ? "Edit Entity" : "Add Entity"}
        </h3>
        <div className="field">
          <label>Entity Name</label>
          <input className="input" value={entityName} onChange={(e) => setEntityName(e.target.value)} required />
        </div>
        <div className="field">
          <label>Entity Type</label>
          <select className="select" value={entityType} onChange={(e) => setEntityType(e.target.value)}>
            <option value="Parent">Parent Company</option>
            <option value="Subsidiary">Subsidiary</option>
            <option value="Associate">Associate</option>
            <option value="Joint Venture">Joint Venture</option>
          </select>
        </div>
        <div className="field">
          <label>Ownership %</label>
          <input type="number" className="input" value={ownershipPct} onChange={(e) => setOwnershipPct(Number(e.target.value))} />
        </div>
        <div className="field">
          <label>Consolidation Method</label>
          <select className="select" value={consolMethod} onChange={(e) => setConsolMethod(e.target.value)}>
            <option value="Full">Full Consolidation</option>
            <option value="Equity">Equity Pickup</option>
            <option value="Proportionate">Proportionate Consolidation</option>
            <option value="None">None</option>
          </select>
        </div>
        <button type="submit" className="btn btn-primary btn-block" style={{ marginTop: 10 }}>
          Save Entity
        </button>
      </form>
    </div>
  );

  const renderSegmentReporting = () => (
    <div className="card" style={{ padding: 24 }}>
      <h3 style={{ color: "var(--navy)", fontSize: 17, marginBottom: 14 }}>Operating Segment Matrix (Ind AS 108)</h3>
      <table style={{ marginTop: 12 }}>
        <thead>
          <tr>
            <th>Segment Description</th>
            <th>Segment Revenue</th>
            <th>Segment Net Profit</th>
            <th>Total Segment Assets</th>
            <th>Status</th>
          </tr>
        </thead>
        <tbody>
          {segments.map((seg, idx) => (
            <tr key={idx}>
              <td style={{ fontWeight: 600 }}>{seg.name}</td>
              <td>₹{seg.revenue.toLocaleString()}</td>
              <td>₹{seg.profit.toLocaleString()}</td>
              <td>₹{seg.assets.toLocaleString()}</td>
              <td><span className="badge badge-success">Mapped</span></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );

  const renderReportingPackages = () => (
    <div className="card" style={{ padding: 24 }}>
      <h3 style={{ color: "var(--navy)", fontSize: 17, marginBottom: 14 }}>Group reporting package submission logs</h3>
      <table style={{ marginTop: 12 }}>
        <thead>
          <tr>
            <th>Group Entity</th>
            <th>Filing Package</th>
            <th>Filing Date</th>
            <th>Validation Status</th>
          </tr>
        </thead>
        <tbody>
          {submissionStatus.map((sub, idx) => (
            <tr key={idx}>
              <td style={{ fontWeight: 600 }}>{sub.entity}</td>
              <td>{sub.package}</td>
              <td>{sub.date || "—"}</td>
              <td><span className={`badge ${getBadgeClass(sub.status)}`}>{sub.status}</span></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );

  if (subpage === "group_structure") return renderGroupStructure();
  if (subpage === "segment_reporting") return renderSegmentReporting();
  return renderReportingPackages();
}
