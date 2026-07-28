import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Icon } from "../../components/Icon";
import ICReconciliationView from "./views/ICReconciliationView";
import ConsolidationView from "./views/ConsolidationView";
import GroupReportingView from "./views/GroupReportingView";
import StandardAuditShellView from "./views/StandardAuditShellView";

interface SubPageConfig {
  id: string;
  title: string;
  description: string;
  category: string;
  engine: "reconciliation" | "consolidation" | "group_reporting" | "shell";
}

const CATEGORIES = [
  "Command & Control",
  "IC Reconciliation & Balances",
  "Consolidation & Adjustments",
  "Group Structures & Reporting",
  "Audit Shell & Execution"
];

const SUB_PAGES: SubPageConfig[] = [
  // Category 1: Command & Control
  {
    id: "module_dashboard",
    title: "Dashboard & KPIs",
    description: "Live risk scores, exception tallies, matched balances percentages, currency translation gains/losses, and audit history trends.",
    category: "Command & Control",
    engine: "shell"
  },
  {
    id: "scope_universe",
    title: "Scope & Audit Universe",
    description: "Definition and boundaries of auditable group entities, subsidiaries, joint ventures, and consolidation scopes.",
    category: "Command & Control",
    engine: "shell"
  },
  {
    id: "risk_control_matrix",
    title: "Risk & Control Matrix",
    description: "Central matrix mapping intercompany and consolidation risks to internal controls, assertions, and process owners.",
    category: "Command & Control",
    engine: "shell"
  },

  // Category 2: IC Reconciliation & Balances
  {
    id: "ic_balance_reconciliation",
    title: "IC Balance Reconciliation",
    description: "Match receivable and payable balances between parent and subsidiary group entities to identify variances.",
    category: "IC Reconciliation & Balances",
    engine: "reconciliation"
  },
  {
    id: "unmatched_ic_difference",
    title: "Unmatched IC Difference",
    description: "List of unmatched intercompany differences, detailing aging analysis, root causes, triage workflow, and assignee comments.",
    category: "IC Reconciliation & Balances",
    engine: "reconciliation"
  },
  {
    id: "ic_pricing_markup",
    title: "IC Pricing & Mark-up",
    description: "Transfer pricing and arm's-length mark-up analysis. Evaluates transactions against statutory mark-up margin thresholds.",
    category: "IC Reconciliation & Balances",
    engine: "reconciliation"
  },
  {
    id: "ic_loan_interest",
    title: "IC Loan & Interest",
    description: "Inter-company loan registers. Reconciles principal loans, interest accruals, rate setups, and statutory compliance.",
    category: "IC Reconciliation & Balances",
    engine: "reconciliation"
  },
  {
    id: "unrealised_profit_stock",
    title: "Unrealised Profit in Stock",
    description: "Evaluates markups on inventory transfers and calculates the unrealised profit values to eliminate from stock.",
    category: "IC Reconciliation & Balances",
    engine: "reconciliation"
  },
  {
    id: "dividend_elimination",
    title: "Dividend Elimination",
    description: "Filing and tracking registers for inter-company dividends paid vs received and matching elimination entries.",
    category: "IC Reconciliation & Balances",
    engine: "reconciliation"
  },

  // Category 3: Consolidation & Adjustments
  {
    id: "consolidation_elimination",
    title: "Consolidation Elimination Testing",
    description: "Tests and validates journal entries for inter-company sales, investments, receivables/payables, and dividends.",
    category: "Consolidation & Adjustments",
    engine: "consolidation"
  },
  {
    id: "minority_nci_computation",
    title: "Minority / NCI Computation",
    description: "Computes Non-controlling Interest (NCI) carrying values and evaluates validation checks on net asset book values.",
    category: "Consolidation & Adjustments",
    engine: "consolidation"
  },
  {
    id: "goodwill_valuation",
    title: "Goodwill & Fair Value Adjustment",
    description: "PPA Goodwill calculations, fair value adjustments logs, and audit logs tracking asset valuation adjustments.",
    category: "Consolidation & Adjustments",
    engine: "consolidation"
  },
  {
    id: "currency_translation",
    title: "Currency Translation (Ind AS 21)",
    description: "Translates subsidiary trial balances to reporting currency. Computes FX reserves and gain/loss variance logs.",
    category: "Consolidation & Adjustments",
    engine: "consolidation"
  },
  {
    id: "associate_jv_equity",
    title: "Associate / JV Equity Method",
    description: "Applies equity pickups on joint ventures and associates and reconciles investments carrying values.",
    category: "Consolidation & Adjustments",
    engine: "consolidation"
  },
  {
    id: "consolidation_journals",
    title: "Consolidation Adjustment Journals",
    description: "Maintains and reviews consolidation adjustment journals, approval queues, modification histories, and attachments.",
    category: "Consolidation & Adjustments",
    engine: "consolidation"
  },

  // Category 4: Group Structures & Reporting
  {
    id: "group_structure",
    title: "Ownership & Group Structure",
    description: "Lists Parent, Subsidiary, JV, and Associate structures with ownership percentages, parent IDs, and consolidation methods.",
    category: "Group Structures & Reporting",
    engine: "group_reporting"
  },
  {
    id: "segment_reporting",
    title: "Segment Reporting Support",
    description: "Audits compliance with Ind AS 108. Maps segment revenues, assets, and net profits to reporting packages.",
    category: "Group Structures & Reporting",
    engine: "group_reporting"
  },
  {
    id: "reporting_packages",
    title: "Group Reporting Package Review",
    description: "Submission tracking, checklist validations, and status approvals for subsidiary reporting package filings.",
    category: "Group Structures & Reporting",
    engine: "group_reporting"
  },

  // Category 5: Audit Shell & Execution
  {
    id: "rule_library",
    title: "Test & Analytics Rule Library",
    description: "Auto-matching parameters, markup thresholds, and currency check rule triggers.",
    category: "Audit Shell & Execution",
    engine: "shell"
  },
  {
    id: "data_sources",
    title: "Data Source & Connector Setup",
    description: "General ledger databases (SAP/Oracle) and live exchange rate API feed connections.",
    category: "Audit Shell & Execution",
    engine: "shell"
  },
  {
    id: "sampling_builder",
    title: "Sampling & Population Builder",
    description: "Statistical and random sampling builder to draw transaction populations for audit checks.",
    category: "Audit Shell & Execution",
    engine: "shell"
  },
  {
    id: "exception_queue",
    title: "Exception & Red Flag Queue",
    description: "Actionable triaging dashboard to review and investigate intercompany and elimination discrepancies.",
    category: "Audit Shell & Execution",
    engine: "shell"
  },
  {
    id: "working_papers",
    title: "Working Papers & Evidence",
    description: "Upload binders for supporting audit programs, balance confirmations, and signoff logs.",
    category: "Audit Shell & Execution",
    engine: "shell"
  },
  {
    id: "observation_log",
    title: "Observation & Finding Log",
    description: "Logs findings on intercompany mismatches, wrong FX translation methods, or missing eliminations.",
    category: "Audit Shell & Execution",
    engine: "shell"
  },
  {
    id: "remediation_tracker",
    title: "Remediation / Action Tracker",
    description: "Tracks remediation plans, assignees, actions taken, and follow-up audit confirmations.",
    category: "Audit Shell & Execution",
    engine: "shell"
  }
];

export default function InterCompanyConsolidationPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const activeId = searchParams.get("sub") || "module_dashboard";

  // Search filter
  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");

  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedQuery(searchQuery);
    }, 200);
    return () => clearTimeout(handler);
  }, [searchQuery]);

  const activePage = SUB_PAGES.find((p) => p.id === activeId) || SUB_PAGES[0];

  const handleSubPageChange = (id: string) => {
    setSearchParams({ sub: id });
  };

  const getFilteredPages = () => {
    if (!debouncedQuery.trim()) return SUB_PAGES;
    return SUB_PAGES.filter(
      (p) =>
        p.title.toLowerCase().includes(debouncedQuery.toLowerCase()) ||
        p.category.toLowerCase().includes(debouncedQuery.toLowerCase()) ||
        p.description.toLowerCase().includes(debouncedQuery.toLowerCase())
    );
  };

  const filteredPages = getFilteredPages();

  return (
    <div
      style={{
        display: "flex",
        height: "calc(100vh - 60px)",
        margin: "-16px",
        background: "var(--canvas)",
      }}
    >
      {/* Subpage Navigation Sidebar */}
      <aside
        style={{
          width: 320,
          background: "var(--surface)",
          borderRight: "1px solid var(--line)",
          display: "flex",
          flexDirection: "column",
          flexShrink: 0,
        }}
      >
        <div style={{ padding: "20px 18px 14px 18px", borderBottom: "1px solid var(--line)" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 14 }}>
            <div
              style={{
                width: 32,
                height: 32,
                borderRadius: "var(--radius-sm)",
                background: "var(--navy)",
                color: "#fff",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Icon name="wallet" size={18} />
            </div>
            <div>
              <h1 style={{ fontSize: 14.5, color: "var(--navy)", fontWeight: 700, margin: 0 }}>Consolidation Hub</h1>
              <span style={{ fontSize: 11, color: "var(--slate-soft)", fontWeight: 600 }}>Inter-Company & Consolidation</span>
            </div>
          </div>

          {/* Search box */}
          <div style={{ position: "relative" }}>
            <input
              className="input"
              style={{ paddingLeft: 34, fontSize: 13, padding: "8px 10px 8px 34px" }}
              placeholder="Search 25 sub-pages..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
            <span style={{ position: "absolute", left: 10, top: 9, color: "var(--slate-soft)", fontSize: 12 }}>🔍</span>
          </div>
        </div>

        {/* Categories list */}
        <div style={{ flex: 1, overflowY: "auto", padding: "14px 10px" }}>
          {CATEGORIES.map((cat) => {
            const pagesInCat = filteredPages.filter((p) => p.category === cat);
            if (pagesInCat.length === 0) return null;

            return (
              <div key={cat} style={{ marginBottom: 18 }}>
                <div
                  style={{
                    fontSize: 10.5,
                    fontWeight: 700,
                    textTransform: "uppercase",
                    letterSpacing: "0.06em",
                    color: "var(--slate)",
                    padding: "0 10px 6px 10px",
                  }}
                >
                  {cat}
                </div>
                <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                  {pagesInCat.map((p) => {
                    const isActive = p.id === activePage.id;
                    return (
                      <button
                        key={p.id}
                        onClick={() => handleSubPageChange(p.id)}
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: 10,
                          padding: "8px 12px",
                          borderRadius: "var(--radius-sm)",
                          background: isActive ? "var(--navy-tint)" : "transparent",
                          color: isActive ? "var(--navy)" : "var(--slate)",
                          fontWeight: isActive ? 600 : 500,
                          fontSize: 13.5,
                          textAlign: "left",
                          transition: "all 0.15s ease",
                          width: "100%",
                          border: "none",
                          cursor: "pointer"
                        }}
                      >
                        <div
                          style={{
                            width: 6,
                            height: 6,
                            borderRadius: "50%",
                            background: isActive ? "var(--gold)" : "transparent",
                            transition: "background 0.15s ease",
                          }}
                        />
                        <span style={{ flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                          {p.title}
                        </span>
                        {isActive && <span style={{ fontSize: 11 }}>➔</span>}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
          {filteredPages.length === 0 && (
            <p style={{ textAlign: "center", padding: 24, fontSize: 13, color: "var(--slate-soft)" }}>
              No audit pages match search parameters.
            </p>
          )}
        </div>
      </aside>

      {/* Main Workspace Area */}
      <main style={{ flex: 1, overflowY: "auto", padding: 24 }}>
        {activePage.engine === "reconciliation" ? (
          <ICReconciliationView
            subpage={activePage.id}
            title={activePage.title}
            description={activePage.description}
          />
        ) : activePage.engine === "consolidation" ? (
          <ConsolidationView
            subpage={activePage.id}
            title={activePage.title}
            description={activePage.description}
          />
        ) : activePage.engine === "group_reporting" ? (
          <GroupReportingView
            subpage={activePage.id}
            title={activePage.title}
            description={activePage.description}
          />
        ) : (
          <StandardAuditShellView
            subpage={activePage.id}
            title={activePage.title}
            description={activePage.description}
          />
        )}
      </main>
    </div>
  );
}
