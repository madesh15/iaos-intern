import { useState, useEffect } from "react";
import { get } from "../../../lib/api";
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  LineChart, Line, PieChart, Pie, Cell
} from "recharts";

interface DashboardData {
  risk_score: string;
  open_exceptions: number;
  audit_coverage: string;
  trend: string;
  dock_to_stock_trend: { day: string, hours: number }[];
  damage_causes: { name: string, value: number }[];
}

const COLORS = ['#1d3557', '#e63946', '#d4af37', '#457b9d', '#9c27b0', '#ff9800'];

export default function ModuleDashboardPage() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    get<DashboardData>(`/api/modules/warehouse_movement/dashboard?_t=${new Date().getTime()}`)
      .then((res) => {
        setData(res);
      })
      .catch((err) => {
        console.error("Dashboard error:", err);
      })
      .finally(() => {
        setLoading(false);
      });
  }, []);

  if (loading) {
    return <div style={{ padding: 22, color: "var(--slate)" }}>Loading dashboard...</div>;
  }

  const exceptionData = [
    { name: 'Jan', exceptions: 12 },
    { name: 'Feb', exceptions: 19 },
    { name: 'Mar', exceptions: 15 },
    { name: 'Apr', exceptions: 8 },
    { name: 'Current', exceptions: data?.open_exceptions || 0 },
  ];

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 24 }}>
        <div className="card" style={{ padding: 22, textAlign: "center", background: "var(--navy-tint)" }}>
          <h3 style={{ margin: 0, color: "var(--slate)" }}>Risk Score</h3>
          <h1 style={{ margin: "8px 0", color: data?.risk_score === "High" ? "var(--red)" : "var(--navy)" }}>{data?.risk_score || "Medium"}</h1>
        </div>
        <div className="card" style={{ padding: 22, textAlign: "center", background: "#ffebee" }}>
          <h3 style={{ margin: 0, color: "var(--slate)" }}>Open Exceptions</h3>
          <h1 style={{ margin: "8px 0", color: "var(--red)" }}>{data?.open_exceptions || 0}</h1>
        </div>
        <div className="card" style={{ padding: 22, textAlign: "center", background: "#e8f5e9" }}>
          <h3 style={{ margin: 0, color: "var(--slate)" }}>Audit Coverage</h3>
          <h1 style={{ margin: "8px 0", color: "var(--green)" }}>{data?.audit_coverage || "0%"}</h1>
        </div>
        <div className="card" style={{ padding: 22, textAlign: "center", background: "var(--navy-tint)" }}>
          <h3 style={{ margin: 0, color: "var(--slate)" }}>Trend</h3>
          <h1 style={{ margin: "8px 0", color: "var(--navy)" }}>{data?.trend || "Stable"}</h1>
        </div>
      </div>
      
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 24 }}>
        <div className="card" style={{ padding: 24, height: 350, display: "flex", flexDirection: "column" }}>
          <h3 style={{ margin: "0 0 16px 0", color: "var(--navy)" }}>Monthly Exceptions</h3>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={exceptionData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--line)" />
              <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{fill: 'var(--slate)'}} />
              <YAxis axisLine={false} tickLine={false} tick={{fill: 'var(--slate)'}} />
              <Tooltip cursor={{fill: 'var(--canvas)'}} contentStyle={{ borderRadius: 8, border: 'none', boxShadow: '0 4px 12px rgba(0,0,0,0.1)' }} />
              <Bar dataKey="exceptions" fill="var(--navy)" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>

        <div className="card" style={{ padding: 24, height: 350, display: "flex", flexDirection: "column" }}>
          <h3 style={{ margin: "0 0 16px 0", color: "var(--navy)" }}>Dock-to-Stock Times (Hrs)</h3>
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={data?.dock_to_stock_trend?.length ? data.dock_to_stock_trend : [{day: 'Mon', hours: 0}, {day: 'Tue', hours: 0}]} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--line)" />
              <XAxis dataKey="day" axisLine={false} tickLine={false} tick={{fill: 'var(--slate)'}} />
              <YAxis axisLine={false} tickLine={false} tick={{fill: 'var(--slate)'}} />
              <Tooltip contentStyle={{ borderRadius: 8, border: 'none', boxShadow: '0 4px 12px rgba(0,0,0,0.1)' }} />
              <Line type="monotone" dataKey="hours" stroke="var(--gold)" strokeWidth={3} dot={{r: 4, fill: 'var(--gold)'}} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="card" style={{ padding: 24, height: 350, display: "flex", flexDirection: "column" }}>
        <h3 style={{ margin: "0 0 16px 0", color: "var(--navy)" }}>Damage Incidents by Cause</h3>
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={data?.damage_causes?.length ? data.damage_causes : [{ name: 'No Data', value: 100 }]}
              cx="50%"
              cy="50%"
              innerRadius={60}
              outerRadius={90}
              paddingAngle={5}
              dataKey="value"
              label={({name, percent}) => `${name} ${((percent || 0) * 100).toFixed(0)}%`}
            >
              {(data?.damage_causes?.length ? data.damage_causes : [{ name: 'No Data', value: 100 }]).map((_, index) => (
                <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
              ))}
            </Pie>
            <Tooltip contentStyle={{ borderRadius: 8, border: 'none', boxShadow: '0 4px 12px rgba(0,0,0,0.1)' }} />
          </PieChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
