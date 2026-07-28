import type { ModuleConfig } from "../registry";
import InterCompanyConsolidationPage from "./InterCompanyConsolidationPage";

const config: ModuleConfig = {
  slug: "inter_company_consolidation",
  title: "Inter-Company & Consolidation",
  description: "Ensure inter-company balances eliminate correctly and consolidation is accurate across entities, currencies, and ownership structures.",
  icon: "wallet",
  group: "Finance & Close",
  component: InterCompanyConsolidationPage,
};

export default config;
