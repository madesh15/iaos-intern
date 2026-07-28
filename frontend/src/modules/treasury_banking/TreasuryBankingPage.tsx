import { useState } from "react";
import { TEST_TABS } from "./types";
import "./treasury.css";
import Dashboard from "./components/Dashboard";
import BankReconciliation from "./components/BankReconciliation";
import RoundTripping from "./components/RoundTripping";
import BankCharges from "./components/BankCharges";
import IdleBalance from "./components/IdleBalance";
import SignatoryControls from "./components/SignatoryControls";
import CashPositioning from "./components/CashPositioning";
import FixedDeposits from "./components/FixedDeposits";
import ForexDeals from "./components/ForexBanking";
import BankGuarantees from "./components/BankGuarantees";
import AutoDebit from "./components/AutoDebit";
import ChequeDD from "./components/ChequeDD";
import InterBankTransfers from "./components/InterBankTransfers";
import FeeBenchmarking from "./components/FeeBenchmarking";
import PositivePay from "./components/PositivePay";
import EscrowAccounts from "./components/EscrowAccounts";
import TestRulesConfig from "./components/TestRulesConfig";
import AllExceptions from "./components/AllExceptions";

export default function TreasuryBankingPage() {
  const [activeTab, setActiveTab] = useState<string>("dashboard");

  function renderPanel() {
    switch (activeTab) {
      case "dashboard": return <Dashboard onNavigate={setActiveTab} />;
      case "TB-001": return <BankReconciliation />;
      case "TB-002": return <RoundTripping />;
      case "TB-003": return <BankCharges />;
      case "TB-004": return <IdleBalance />;
      case "TB-005": return <SignatoryControls />;
      case "TB-006": return <CashPositioning />;
      case "TB-007": return <FixedDeposits />;
      case "TB-008": return <ForexDeals />;
      case "TB-009": return <BankGuarantees />;
      case "TB-010": return <AutoDebit />;
      case "TB-011": return <ChequeDD />;
      case "TB-012": return <InterBankTransfers />;
      case "TB-013": return <FeeBenchmarking />;
      case "TB-014": return <PositivePay />;
      case "TB-015": return <EscrowAccounts />;
      case "rules": return <TestRulesConfig />;
      case "exceptions": return <AllExceptions />;
      default: return <Dashboard onNavigate={setActiveTab} />;
    }
  }

  return (
    <div className="tb-layout">
      <div className="tb-tabs">
        {TEST_TABS.map((tab) => (
          <button
            key={tab.id}
            className={`tb-tab ${activeTab === tab.id ? "active" : ""}`}
            onClick={() => setActiveTab(tab.id)}
          >
            {tab.label}
          </button>
        ))}
      </div>
      <div className="tb-panel">{renderPanel()}</div>
    </div>
  );
}
