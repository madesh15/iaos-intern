import { useEffect, useState } from "react";
import { get, post, patch } from "../../../lib/api";
import { SLUG, type TestRuleConfig, type TestRegistryEntry } from "../types";

export default function TestRulesConfig() {
  const [rules, setRules] = useState<TestRuleConfig[]>([]);
  const [registry, setRegistry] = useState<TestRegistryEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedTest, setSelectedTest] = useState<string>("");
  const [newParam, setNewParam] = useState({ parameter_name: "", parameter_value: "", description: "" });

  async function refresh() {
    const [r, reg] = await Promise.all([
      get<TestRuleConfig[]>(`/api/modules/${SLUG}/test-rules`),
      get<TestRegistryEntry[]>(`/api/modules/${SLUG}/tests/registry`),
    ]);
    setRules(r);
    setRegistry(reg);
    setLoading(false);
  }

  useEffect(() => { refresh(); }, []);

  const filtered = selectedTest ? rules.filter((r) => r.test_id === selectedTest) : rules;

  async function addRule(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedTest || !newParam.parameter_name || !newParam.parameter_value) return;
    await post(`/api/modules/${SLUG}/test-rules`, {
      test_id: selectedTest,
      ...newParam,
      data_type: "number",
    });
    setNewParam({ parameter_name: "", parameter_value: "", description: "" });
    await refresh();
  }

  async function updateValue(ruleId: number, newValue: string) {
    await patch(`/api/modules/${SLUG}/test-rules/${ruleId}`, { parameter_value: newValue });
    await refresh();
  }

  if (loading) return <p style={{ padding: 18 }}>Loading...</p>;

  return (
    <div>
      <div className="tb-actions">
        <select
          className="select"
          style={{ width: 300 }}
          value={selectedTest}
          onChange={(e) => setSelectedTest(e.target.value)}
        >
          <option value="">All Tests</option>
          {registry.map((t) => (
            <option key={t.test_id} value={t.test_id}>{t.test_id} — {t.test_name}</option>
          ))}
        </select>
      </div>

      <div className="tb-card" style={{ marginBottom: 24 }}>
        <div className="tb-card-head"><h4>Existing Rule Parameters</h4></div>
        <div className="tb-card-body" style={{ padding: 0 }}>
          <div className="tb-table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Test ID</th>
                  <th>Parameter</th>
                  <th>Value</th>
                  <th>Description</th>
                  <th>Last Modified</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {filtered.length === 0 && <tr><td colSpan={6} style={{ color: "var(--slate)" }}>No rules configured for this test.</td></tr>}
                {filtered.map((rule) => (
                  <tr key={rule.id}>
                    <td><span style={{ fontFamily: "monospace", fontSize: 12, fontWeight: 700, color: "var(--gold-strong)" }}>{rule.test_id}</span></td>
                    <td style={{ fontWeight: 600 }}>{rule.parameter_name}</td>
                    <td>
                      <input
                        className="input"
                        style={{ width: 120, padding: "6px 10px", fontSize: 13 }}
                        defaultValue={rule.parameter_value}
                        onBlur={(e) => {
                          if (e.target.value !== rule.parameter_value) updateValue(rule.id, e.target.value);
                        }}
                      />
                    </td>
                    <td style={{ fontSize: 12, color: "var(--slate)" }}>{rule.description || "-"}</td>
                    <td style={{ fontSize: 12, color: "var(--slate)" }}>{rule.last_modified?.split("T")[0]}</td>
                    <td></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <div className="tb-card">
        <div className="tb-card-head"><h4>Add New Rule Parameter</h4></div>
        <div className="tb-card-body">
          <form onSubmit={addRule} style={{ display: "flex", gap: 12, alignItems: "flex-end", flexWrap: "wrap" }}>
            <div className="field" style={{ margin: 0, flex: 1, minWidth: 200 }}>
              <label>Test</label>
              <select
                className="select"
                value={selectedTest}
                onChange={(e) => setSelectedTest(e.target.value)}
                required
              >
                <option value="">Select test...</option>
                {registry.map((t) => (
                  <option key={t.test_id} value={t.test_id}>{t.test_id} — {t.test_name}</option>
                ))}
              </select>
            </div>
            <div className="field" style={{ margin: 0, flex: 1, minWidth: 200 }}>
              <label>Parameter Name</label>
              <input
                className="input"
                value={newParam.parameter_name}
                onChange={(e) => setNewParam({ ...newParam, parameter_name: e.target.value })}
                placeholder="e.g. flag_threshold_days"
                required
              />
            </div>
            <div className="field" style={{ margin: 0, flex: 1, minWidth: 120 }}>
              <label>Value</label>
              <input
                className="input"
                value={newParam.parameter_value}
                onChange={(e) => setNewParam({ ...newParam, parameter_value: e.target.value })}
                placeholder="e.g. 60"
                required
              />
            </div>
            <div className="field" style={{ margin: 0, flex: 2, minWidth: 200 }}>
              <label>Description</label>
              <input
                className="input"
                value={newParam.description}
                onChange={(e) => setNewParam({ ...newParam, description: e.target.value })}
                placeholder="Optional description"
              />
            </div>
            <button className="btn btn-primary" type="submit">Add Rule</button>
          </form>
        </div>
      </div>
    </div>
  );
}
