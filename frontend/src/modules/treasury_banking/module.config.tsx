import type { ModuleConfig } from "../registry";
import TreasuryBankingPage from "./TreasuryBankingPage";

const config: ModuleConfig = {
  slug: "treasury_banking",
  title: "Treasury & Banking",
  description:
    "Bank reconciliation ageing, round-tripping detection, charge recomputation, signatory controls, and 15 signature audit tests.",
  icon: "building",
  group: "Treasury, Assets & Capital",
  component: TreasuryBankingPage,
};

export default config;
