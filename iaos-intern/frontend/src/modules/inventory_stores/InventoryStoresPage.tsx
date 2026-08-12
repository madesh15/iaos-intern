import { useCallback, useEffect, useMemo, useState } from "react";
import { del, get, patch, post } from "../../lib/api";
import { SHELL_COMPONENTS, CsvImportButton } from "./ShellComponents";

const SLUG = "inventory_stores";

/* ── Types ────────────────────────────────────────────────────────────── */
interface Column {
  key: string; label: string; width?: string;
  badge?: (v: unknown) => "success" | "danger" | "gold" | "slate" | "";
  numeric?: boolean;
  date?: boolean;
}
interface FormField {
  key: string; label: string;
  type: "text" | "number" | "date" | "select" | "textarea";
  options?: string[];
  colSpan?: 1 | 2;
}
interface SubPage {
  id: number; label: string; group: "Signature" | "Shell";
  endpoint: string; desc: string;
  columns: Column[]; formFields: FormField[];
}

const SUB_PAGES: SubPage[] = [
  { id:1, label:"Non-Moving & Obsolescence", group:"Signature", endpoint:"non_moving_obsolescence", desc:"Age stock and test provisions",
    columns:[
      {key:"sku",label:"Stock Keeping Unit"},{key:"description",label:"Desc"},{key:"age_days",label:"Age",numeric:true,badge:v=>{const n=Number(v);return n>365?"danger":n>180?"gold":""}},
      {key:"total_value",label:"Value",numeric:true},{key:"provision_amount",label:"Provision",numeric:true},
      {key:"status",label:"Status",badge:v=>v==="Non-Moving"?"slate":v==="Obsolescence"?"gold":"danger"},
    ],
    formFields:[
      {key:"sku",label:"Stock Keeping Unit",type:"text"},{key:"description",label:"Description",type:"text"},{key:"location",label:"Location",type:"text"},
      {key:"quantity",label:"Quantity",type:"number",colSpan:1},{key:"age_days",label:"Age (days)",type:"number",colSpan:1},
      {key:"unit_cost",label:"Unit Cost",type:"number",colSpan:1},{key:"total_value",label:"Total Value",type:"number",colSpan:1},
      {key:"provision_amount",label:"Provision Amt",type:"number",colSpan:1},{key:"provision_pct",label:"Provision %",type:"number",colSpan:1},
      {key:"status",label:"Status",type:"select",options:["Non-Moving","Obsolescence","Obsolete"]},
      {key:"notes",label:"Notes",type:"textarea",colSpan:2},
    ]},
  { id:2, label:"Negative-Stock Detection", group:"Signature", endpoint:"negative_stock", desc:"Issues exceeding available quantity",
    columns:[
      {key:"sku",label:"Stock Keeping Unit"},{key:"current_quantity",label:"Current",numeric:true,badge:v=>Number(v)<0?"danger":""},
      {key:"issued_quantity",label:"Issued",numeric:true},{key:"available_quantity",label:"Available",numeric:true},
      {key:"shortage_qty",label:"Shortage",numeric:true,badge:v=>Number(v)>0?"danger":""},
      {key:"resolved",label:"Resolved",badge:v=>v?"success":"gold"},
    ],
    formFields:[
      {key:"sku",label:"Stock Keeping Unit",type:"text"},{key:"description",label:"Description",type:"text"},{key:"warehouse",label:"Warehouse",type:"text"},
      {key:"current_quantity",label:"Current Qty",type:"number"},{key:"issued_quantity",label:"Issued Qty",type:"number"},
      {key:"available_quantity",label:"Available Qty",type:"number"},{key:"shortage_qty",label:"Shortage Qty",type:"number"},
      {key:"root_cause",label:"Root Cause",type:"text"},{key:"notes",label:"Notes",type:"textarea"},
    ]},
  { id:3, label:"Physical vs Book Reconciliation", group:"Signature", endpoint:"phys_book_recon", desc:"Count variance investigation",
    columns:[
      {key:"sku",label:"Stock Keeping Unit"},{key:"physical_quantity",label:"Physical",numeric:true},{key:"book_quantity",label:"Book",numeric:true},
      {key:"variance_qty",label:"Var Qty",numeric:true,badge:v=>Math.abs(Number(v))>0?"danger":""},
      {key:"variance_value",label:"Var Value",numeric:true},{key:"adjusted",label:"Adjusted",badge:v=>v?"success":"slate"},
    ],
    formFields:[
      {key:"sku",label:"Stock Keeping Unit",type:"text"},{key:"description",label:"Description",type:"text",colSpan:2},{key:"location",label:"Location",type:"text"},
      {key:"physical_quantity",label:"Physical Qty",type:"number"},{key:"book_quantity",label:"Book Qty",type:"number"},
      {key:"variance_qty",label:"Variance Qty",type:"number"},{key:"variance_value",label:"Variance Value",type:"number"},
      {key:"unit_cost",label:"Unit Cost",type:"number"},{key:"reason",label:"Reason",type:"text",colSpan:2},{key:"notes",label:"Notes",type:"textarea",colSpan:2},
    ]},
  { id:4, label:"Valuation Method Consistency", group:"Signature", endpoint:"valuation_consistency", desc:"FIFO/weighted-avg correctness",
    columns:[
      {key:"sku",label:"Stock Keeping Unit"},{key:"valuation_method",label:"Method"},{key:"unit_cost",label:"Cost",numeric:true},
      {key:"expected_cost",label:"Expected",numeric:true},{key:"variance",label:"Variance",numeric:true,badge:v=>Math.abs(Number(v))>0.01?"danger":""},
      {key:"consistent",label:"Consistent",badge:v=>v?"success":"danger"},
    ],
    formFields:[
      {key:"sku",label:"Stock Keeping Unit",type:"text"},{key:"description",label:"Description",type:"text"},{key:"valuation_method",label:"Method",type:"select",options:["FIFO","Weighted Avg","Standard","LIFO"]},
      {key:"unit_cost",label:"Unit Cost",type:"number"},{key:"expected_cost",label:"Expected Cost",type:"number"},{key:"variance",label:"Variance",type:"number"},
      {key:"quantity",label:"Quantity",type:"number"},{key:"period",label:"Period",type:"text"},{key:"notes",label:"Notes",type:"textarea"},
    ]},
  { id:5, label:"Movement without GRN/Issue", group:"Signature", endpoint:"movement_no_doc", desc:"Stock moves lacking documents",
    columns:[
      {key:"sku",label:"Stock Keeping Unit"},{key:"movement_type",label:"Type"},{key:"quantity",label:"Qty",numeric:true},
      {key:"from_location",label:"From"},{key:"to_location",label:"To"},{key:"approved",label:"Approved",badge:v=>v?"success":"danger"},
    ],
    formFields:[
      {key:"sku",label:"Stock Keeping Unit",type:"text"},{key:"description",label:"Description",type:"text",colSpan:2},
      {key:"movement_type",label:"Type",type:"select",options:["Transfer","Receipt","Issue","Return"]},
      {key:"from_location",label:"From Location",type:"text"},{key:"to_location",label:"To Location",type:"text"},{key:"quantity",label:"Quantity",type:"number"},
      {key:"document_ref",label:"Document Ref",type:"text"},{key:"notes",label:"Notes",type:"textarea",colSpan:2},
    ]},
  { id:6, label:"Slow-Moving & Excess Analytics", group:"Signature", endpoint:"slow_moving_excess", desc:"Days-of-cover by Stock Keeping Unit",
    columns:[
      {key:"sku",label:"Stock Keeping Unit"},{key:"category",label:"Category",badge:v=>v==="Dead Stock"?"danger":v==="Excess"?"gold":"slate"},
      {key:"days_of_cover",label:"Days Cover",numeric:true,badge:v=>Number(v)>180?"danger":Number(v)>90?"gold":""},
      {key:"excess_qty",label:"Excess Qty",numeric:true},{key:"excess_value",label:"Excess Value",numeric:true},
    ],
    formFields:[
      {key:"sku",label:"Stock Keeping Unit",type:"text"},{key:"description",label:"Description",type:"text"},
      {key:"category",label:"Category",type:"select",options:["Slow-Moving","Excess","Dead Stock"]},
      {key:"quantity",label:"Quantity",type:"number"},{key:"monthly_usage",label:"Monthly Usage",type:"number"},
      {key:"days_of_cover",label:"Days of Cover",type:"number"},{key:"reorder_point",label:"Reorder Point",type:"number"},
      {key:"excess_qty",label:"Excess Qty",type:"number"},{key:"excess_value",label:"Excess Value",type:"number"},{key:"notes",label:"Notes",type:"textarea"},
    ]},
  { id:7, label:"Shrinkage & Pilferage", group:"Signature", endpoint:"shrinkage_pilferage", desc:"Unexplained stock loss trends",
    columns:[
      {key:"sku",label:"Stock Keeping Unit"},{key:"loss_quantity",label:"Loss Qty",numeric:true,badge:v=>Number(v)>0?"danger":""},
      {key:"loss_value",label:"Loss Value",numeric:true},{key:"loss_type",label:"Type",badge:v=>v==="Theft"?"danger":v==="Pilferage"?"gold":"slate"},
      {key:"period",label:"Period"},{key:"reported",label:"Reported",badge:v=>v?"success":"gold"},
    ],
    formFields:[
      {key:"sku",label:"Stock Keeping Unit",type:"text"},{key:"description",label:"Description",type:"text"},
      {key:"loss_quantity",label:"Loss Qty",type:"number"},{key:"loss_value",label:"Loss Value",type:"number"},
      {key:"loss_type",label:"Loss Type",type:"select",options:["Shrinkage","Pilferage","Theft","Damage"]},
      {key:"period",label:"Period",type:"text"},{key:"root_cause",label:"Root Cause",type:"text",colSpan:2},{key:"notes",label:"Notes",type:"textarea",colSpan:2},
    ]},
  { id:8, label:"Stock-in-Transit Ageing", group:"Signature", endpoint:"stock_in_transit", desc:"Long-pending in-transit balances",
    columns:[
      {key:"sku",label:"Stock Keeping Unit"},{key:"po_reference",label:"PO Ref"},{key:"quantity",label:"Qty",numeric:true},{key:"value",label:"Value",numeric:true},
      {key:"days_in_transit",label:"Days",numeric:true,badge:v=>Number(v)>30?"danger":Number(v)>14?"gold":""},
      {key:"status",label:"Status",badge:v=>v==="Delayed"?"danger":v==="Received"?"success":"slate"},
    ],
    formFields:[
      {key:"sku",label:"Stock Keeping Unit",type:"text"},{key:"description",label:"Description",type:"text"},{key:"po_reference",label:"PO Reference",type:"text"},
      {key:"quantity",label:"Quantity",type:"number"},{key:"value",label:"Value",type:"number"},{key:"source_location",label:"Source",type:"text"},
      {key:"destination",label:"Destination",type:"text"},{key:"days_in_transit",label:"Days in Transit",type:"number"},
      {key:"status",label:"Status",type:"select",options:["In Transit","Delayed","Received"]},{key:"notes",label:"Notes",type:"textarea"},
    ]},
  { id:9, label:"Consignment & Third-Party Stock", group:"Signature", endpoint:"consignment_stock", desc:"Reconcile stock held elsewhere",
    columns:[
      {key:"sku",label:"Stock Keeping Unit"},{key:"consignor",label:"Consignor"},{key:"held_quantity",label:"Held",numeric:true},
      {key:"owned_quantity",label:"Owned",numeric:true},{key:"variance_qty",label:"Variance",numeric:true,badge:v=>Math.abs(Number(v))>0?"danger":""},
    ],
    formFields:[
      {key:"sku",label:"Stock Keeping Unit",type:"text"},{key:"description",label:"Description",type:"text"},{key:"location",label:"Location",type:"text"},
      {key:"held_quantity",label:"Held Qty",type:"number"},{key:"owned_quantity",label:"Owned Qty",type:"number"},{key:"consignor",label:"Consignor",type:"text"},
      {key:"agreement_ref",label:"Agreement Ref",type:"text"},{key:"value",label:"Value",type:"number"},{key:"variance_qty",label:"Variance Qty",type:"number"},
      {key:"notes",label:"Notes",type:"textarea",colSpan:2},
    ]},
  { id:10, label:"Cut-off at Period-End", group:"Signature", endpoint:"cutoff_period", desc:"Receipts/issues near close",
    columns:[
      {key:"sku",label:"Stock Keeping Unit"},{key:"transaction_type",label:"Type"},{key:"quantity",label:"Qty",numeric:true},{key:"value",label:"Value",numeric:true},
      {key:"document_ref",label:"Doc Ref"},{key:"misstated",label:"Misstated",badge:v=>v?"danger":"success"},
    ],
    formFields:[
      {key:"sku",label:"Stock Keeping Unit",type:"text"},{key:"description",label:"Description",type:"text"},
      {key:"transaction_type",label:"Trans Type",type:"select",options:["Receipt","Issue","Return","Adjustment"]},
      {key:"quantity",label:"Quantity",type:"number"},{key:"value",label:"Value",type:"number"},{key:"document_ref",label:"Document Ref",type:"text"},
      {key:"notes",label:"Notes",type:"textarea",colSpan:2},
    ]},
  { id:11, label:"Reorder & Safety-Stock Review", group:"Signature", endpoint:"reorder_safety_stock", desc:"Test min/max and overstocking",
    columns:[
      {key:"sku",label:"Stock Keeping Unit"},{key:"current_stock",label:"Current",numeric:true},
      {key:"reorder_point",label:"Reorder",numeric:true},{key:"safety_stock",label:"Safety",numeric:true},
      {key:"min_quantity",label:"Min",numeric:true},{key:"max_quantity",label:"Max",numeric:true},
    ],
    formFields:[
      {key:"sku",label:"Stock Keeping Unit",type:"text"},{key:"description",label:"Description",type:"text"},
      {key:"min_quantity",label:"Min Qty",type:"number"},{key:"max_quantity",label:"Max Qty",type:"number"},
      {key:"reorder_point",label:"Reorder Point",type:"number"},{key:"safety_stock",label:"Safety Stock",type:"number"},
      {key:"current_stock",label:"Current Stock",type:"number"},{key:"lead_time_days",label:"Lead Time (days)",type:"number"},
      {key:"monthly_usage",label:"Monthly Usage",type:"number"},{key:"notes",label:"Notes",type:"textarea",colSpan:2},
    ]},
  { id:12, label:"Batch / Expiry Tracking", group:"Signature", endpoint:"batch_expiry", desc:"Near-expiry and expired stock",
    columns:[
      {key:"sku",label:"Stock Keeping Unit"},{key:"batch_number",label:"Batch"},{key:"quantity",label:"Qty",numeric:true},
      {key:"expiry_date",label:"Expiry",date:true},{key:"days_to_expiry",label:"Days Left",numeric:true,badge:v=>{const n=Number(v);return n<=0?"danger":n<=30?"gold":"success"}},
      {key:"status",label:"Status",badge:v=>v==="Expired"?"danger":v==="Expiring Soon"?"gold":"success"},
    ],
    formFields:[
      {key:"sku",label:"Stock Keeping Unit",type:"text"},{key:"description",label:"Description",type:"text"},{key:"batch_number",label:"Batch No",type:"text"},
      {key:"quantity",label:"Quantity",type:"number"},{key:"expiry_date",label:"Expiry Date",type:"date"},{key:"location",label:"Location",type:"text"},
      {key:"unit_cost",label:"Unit Cost",type:"number"},{key:"total_value",label:"Total Value",type:"number"},
      {key:"status",label:"Status",type:"select",options:["Active","Expiring Soon","Expired"]},{key:"notes",label:"Notes",type:"textarea",colSpan:2},
    ]},
  { id:13, label:"Scrap & Wastage Accounting", group:"Signature", endpoint:"scrap_wastage", desc:"Abnormal scrap booking",
    columns:[
      {key:"sku",label:"Stock Keeping Unit"},{key:"scrap_quantity",label:"Scrap Qty",numeric:true,badge:v=>Number(v)>0?"danger":""},
      {key:"scrap_value",label:"Scrap Value",numeric:true},{key:"scrap_type",label:"Type",badge:v=>v==="Abnormal"?"danger":"slate"},
      {key:"reason",label:"Reason"},
    ],
    formFields:[
      {key:"sku",label:"Stock Keeping Unit",type:"text"},{key:"description",label:"Description",type:"text"},
      {key:"scrap_quantity",label:"Scrap Qty",type:"number"},{key:"scrap_value",label:"Scrap Value",type:"number"},
      {key:"reason",label:"Reason",type:"text",colSpan:2},{key:"scrap_type",label:"Scrap Type",type:"select",options:["Normal","Abnormal","Damage","Obsolescence"]},
      {key:"authorized_by",label:"Authorized By",type:"text"},{key:"disposal_method",label:"Disposal Method",type:"text"},
      {key:"notes",label:"Notes",type:"textarea",colSpan:2},
    ]},
  { id:14, label:"Cycle-Count Programme", group:"Signature", endpoint:"cycle_count", desc:"Coverage and accuracy of cycle counts",
    columns:[
      {key:"sku",label:"Stock Keeping Unit"},{key:"count_date",label:"Count Date",date:true},{key:"system_quantity",label:"System",numeric:true},
      {key:"physical_quantity",label:"Physical",numeric:true},{key:"variance_qty",label:"Variance",numeric:true,badge:v=>Math.abs(Number(v))>0?"danger":""},
      {key:"accuracy_pct",label:"Accuracy %",numeric:true,badge:v=>{const n=Number(v);return n<95?"danger":n<99?"gold":"success"}},
    ],
    formFields:[
      {key:"sku",label:"Stock Keeping Unit",type:"text"},{key:"description",label:"Description",type:"text"},{key:"location",label:"Location",type:"text"},
      {key:"counted_by",label:"Counted By",type:"text"},{key:"system_quantity",label:"System Qty",type:"number"},{key:"physical_quantity",label:"Physical Qty",type:"number"},
      {key:"cycle_group",label:"Cycle Group",type:"select",options:["A","B","C"]},{key:"notes",label:"Notes",type:"textarea",colSpan:2},
    ]},
  { id:15, label:"Inventory Provision Adequacy", group:"Signature", endpoint:"provision_adequacy", desc:"NRV vs cost write-down testing",
    columns:[
      {key:"sku",label:"Stock Keeping Unit"},{key:"total_cost",label:"Cost",numeric:true},{key:"net_realizable_value",label:"NRV",numeric:true},
      {key:"provision_required",label:"Provision",numeric:true},{key:"shortfall_excess",label:"Shortfall",numeric:true,badge:v=>Number(v)>0?"danger":""},
      {key:"impairment_pct",label:"Impair%",numeric:true,badge:v=>Number(v)>50?"danger":Number(v)>20?"gold":""},
    ],
    formFields:[
      {key:"sku",label:"Stock Keeping Unit",type:"text"},{key:"description",label:"Description",type:"text"},
      {key:"quantity",label:"Quantity",type:"number"},{key:"unit_cost",label:"Unit Cost",type:"number"},
      {key:"total_cost",label:"Total Cost",type:"number"},{key:"net_realizable_value",label:"NRV",type:"number"},
      {key:"nrv_per_unit",label:"NRV per Unit",type:"number"},{key:"provision_required",label:"Provision Required",type:"number"},
      {key:"existing_provision",label:"Existing Provision",type:"number"},{key:"impairment_pct",label:"Impairment %",type:"number"},
      {key:"notes",label:"Notes",type:"textarea",colSpan:2},
    ]},
  { id:16, label:"Module Dashboard & KPIs", group:"Shell", endpoint:"dashboard", desc:"Live risk score, open exceptions, coverage % and trend",
    columns:[
      {key:"risk_score",label:"Risk Score",numeric:true,badge:v=>{const n=Number(v);return n>=4?"danger":n>=3?"gold":"success"}},
      {key:"open_exceptions",label:"Open Exceptions",numeric:true,badge:v=>Number(v)>0?"danger":""},
      {key:"coverage_pct",label:"Coverage %",numeric:true,badge:v=>{const n=Number(v);return n<50?"danger":n<80?"gold":"success"}},
      {key:"trend",label:"Trend",badge:v=>v==="Declining"?"danger":v==="Critical"?"danger":"success"},
    ],
    formFields:[
      {key:"risk_score",label:"Risk Score (1-5)",type:"number"},{key:"open_exceptions",label:"Open Exceptions",type:"number"},
      {key:"coverage_pct",label:"Coverage %",type:"number"},{key:"trend",label:"Trend",type:"select",options:["Stable","Improving","Declining","Critical"]},
      {key:"notes",label:"Notes",type:"textarea",colSpan:2},
    ]},
  { id:17, label:"Scope & Audit Universe", group:"Shell", endpoint:"scope_audit", desc:"Define the auditable units/entities/processes in scope",
    columns:[
      {key:"entity",label:"Entity"},{key:"process",label:"Process"},{key:"location",label:"Location"},
      {key:"risk_rating",label:"Risk",badge:v=>v==="Critical"?"danger":v==="High"?"gold":v==="Low"?"success":"slate"},
    ],
    formFields:[
      {key:"entity",label:"Entity",type:"text"},{key:"process",label:"Process",type:"text",colSpan:2},{key:"location",label:"Location",type:"text"},
      {key:"risk_rating",label:"Risk Rating",type:"select",options:["Low","Medium","High","Critical"]},
      {key:"notes",label:"Notes",type:"textarea",colSpan:2},
    ]},
  { id:18, label:"Risk & Control Matrix (RCM)", group:"Shell", endpoint:"rcm", desc:"Catalogue risks, controls, assertions and control owners",
    columns:[
      {key:"risk_description",label:"Risk"},{key:"control_description",label:"Control"},{key:"assertion",label:"Assertion"},
      {key:"control_owner",label:"Owner"},{key:"effectiveness",label:"Effectiveness",badge:v=>v==="Ineffective"?"danger":v==="Partially Effective"?"gold":v==="Effective"?"success":"slate"},
    ],
    formFields:[
      {key:"risk_description",label:"Risk Description",type:"textarea",colSpan:2},{key:"control_description",label:"Control Description",type:"textarea",colSpan:2},
      {key:"assertion",label:"Assertion",type:"text"},{key:"control_owner",label:"Control Owner",type:"text"},
      {key:"control_type",label:"Control Type",type:"select",options:["Preventive","Detective","Corrective"]},
      {key:"frequency",label:"Frequency",type:"select",options:["Daily","Weekly","Monthly","Quarterly","Annually"]},
      {key:"effectiveness",label:"Effectiveness",type:"select",options:["Not Tested","Effective","Ineffective","Partially Effective"]},
      {key:"notes",label:"Notes",type:"textarea",colSpan:2},
    ]},
  { id:19, label:"Test & Analytics Rule Library", group:"Shell", endpoint:"test_rules", desc:"Configure automated red-flag rules and thresholds",
    columns:[
      {key:"rule_name",label:"Rule"},{key:"threshold",label:"Threshold"},{key:"severity",label:"Severity",badge:v=>v==="Critical"?"danger":v==="High"?"gold":"slate"},
      {key:"active",label:"Active",badge:v=>v?"success":"slate"},
    ],
    formFields:[
      {key:"rule_name",label:"Rule Name",type:"text"},{key:"description",label:"Description",type:"textarea",colSpan:2},
      {key:"threshold",label:"Threshold",type:"text"},{key:"severity",label:"Severity",type:"select",options:["Low","Medium","High","Critical"]},
      {key:"notes",label:"Notes",type:"textarea",colSpan:2},
    ]},
  { id:20, label:"Data Source & Connector Setup", group:"Shell", endpoint:"data_sources", desc:"Map ERP tables/APIs/uploads that feed this module",
    columns:[
      {key:"source_name",label:"Name"},      {key:"source_type",label:"Type"},
      {key:"active",label:"Active",badge:v=>v?"success":"slate"},
    ],
    formFields:[
      {key:"source_name",label:"Source Name",type:"text"},{key:"source_type",label:"Source Type",type:"select",options:["ERP","API","Upload","Database"]},
      {key:"connection_string",label:"Connection String",type:"text",colSpan:2},{key:"table_or_query",label:"Table / Query",type:"text",colSpan:2},
      {key:"notes",label:"Notes",type:"textarea",colSpan:2},
    ]},
  { id:21, label:"Sampling & Population Builder", group:"Shell", endpoint:"sampling", desc:"Draw statistical or judgemental samples",
    columns:[
      {key:"population_name",label:"Population"},{key:"population_size",label:"Size",numeric:true},{key:"sample_size",label:"Sample",numeric:true},
      {key:"sampling_method",label:"Method"},{key:"confidence_level",label:"Confidence%",numeric:true},
    ],
    formFields:[
      {key:"population_name",label:"Population Name",type:"text"},{key:"population_size",label:"Population Size",type:"number"},
      {key:"sample_size",label:"Sample Size",type:"number"},{key:"sampling_method",label:"Method",type:"select",options:["Statistical","Judgmental","Random","Stratified"]},
      {key:"confidence_level",label:"Confidence Level %",type:"number"},{key:"materiality",label:"Materiality",type:"number"},
      {key:"notes",label:"Notes",type:"textarea",colSpan:2},
    ]},
  { id:22, label:"Exception & Red-Flag Queue", group:"Shell", endpoint:"exception_queue", desc:"Triage system-generated exceptions",
    columns:[
      {key:"exception_type",label:"Type"},{key:"description",label:"Desc"},{key:"severity",label:"Severity",badge:v=>v==="Critical"?"danger":v==="High"?"gold":"slate"},
      {key:"status",label:"Status",badge:v=>v==="Open"?"danger":v==="In Progress"?"gold":"success"},
      {key:"assigned_to",label:"Assigned"},
    ],
    formFields:[
      {key:"exception_type",label:"Exception Type",type:"text"},{key:"description",label:"Description",type:"textarea",colSpan:2},
      {key:"severity",label:"Severity",type:"select",options:["Low","Medium","High","Critical"]},
      {key:"status",label:"Status",type:"select",options:["Open","In Progress","Closed","Dismissed"]},
      {key:"assigned_to",label:"Assigned To",type:"text"},{key:"disposition",label:"Disposition",type:"text"},
      {key:"notes",label:"Notes",type:"textarea",colSpan:2},
    ]},
  { id:23, label:"Working Papers & Evidence", group:"Shell", endpoint:"working_papers", desc:"Attach evidence, tick-marks and reviewer sign-off",
    columns:[
      {key:"title",label:"Title"},{key:"reference",label:"Reference"},{key:"evidence_type",label:"Type"},
      {key:"status",label:"Status",badge:v=>v==="Approved"?"success":v==="Reviewed"?"gold":"slate"},
    ],
    formFields:[
      {key:"title",label:"Title",type:"text",colSpan:2},{key:"reference",label:"Reference",type:"text"},
      {key:"evidence_type",label:"Evidence Type",type:"select",options:["Document","Screenshot","Database Extract","Interview","Other"]},
      {key:"tick_marks",label:"Tick Marks",type:"text"},{key:"reviewed_by",label:"Reviewed By",type:"text"},
      {key:"status",label:"Status",type:"select",options:["Draft","Reviewed","Approved"]},
      {key:"notes",label:"Notes",type:"textarea",colSpan:2},
    ]},
  { id:24, label:"Observation & Finding Log", group:"Shell", endpoint:"findings", desc:"Raise, grade, and route findings specific to this domain",
    columns:[
      {key:"finding_title",label:"Finding"},{key:"severity",label:"Severity",badge:v=>v==="Critical"?"danger":v==="High"?"gold":"slate"},
      {key:"category",label:"Category"},{key:"status",label:"Status",badge:v=>v==="Open"?"danger":v==="In Progress"?"gold":"success"},
      {key:"raised_by",label:"Raised By"},
    ],
    formFields:[
      {key:"finding_title",label:"Finding Title",type:"text"},{key:"description",label:"Description",type:"textarea",colSpan:2},
      {key:"severity",label:"Severity",type:"select",options:["Low","Medium","High","Critical"]},
      {key:"category",label:"Category",type:"select",options:["Process","System","People","External"]},
      {key:"status",label:"Status",type:"select",options:["Open","In Progress","Closed","Dismissed"]},
      {key:"raised_by",label:"Raised By",type:"text"},{key:"notes",label:"Notes",type:"textarea",colSpan:2},
    ]},
  { id:25, label:"Remediation / Action Tracker", group:"Shell", endpoint:"remediation", desc:"Track CAPA items, owners, due dates and re-testing",
    columns:[
      {key:"action_title",label:"Action"},{key:"owner",label:"Owner"},{key:"due_date",label:"Due Date",date:true},
      {key:"priority",label:"Priority",badge:v=>v==="Critical"?"danger":v==="High"?"gold":"slate"},
      {key:"status",label:"Status",badge:v=>v==="Completed"?"success":v==="In Progress"?"gold":"slate"},
    ],
    formFields:[
      {key:"action_title",label:"Action Title",type:"text"},{key:"description",label:"Description",type:"textarea",colSpan:2},
      {key:"finding_ref",label:"Finding Ref",type:"text"},{key:"owner",label:"Owner",type:"text"},{key:"due_date",label:"Due Date",type:"date"},
      {key:"status",label:"Status",type:"select",options:["Open","In Progress","Completed","Closed"]},
      {key:"priority",label:"Priority",type:"select",options:["Low","Medium","High","Critical"]},
      {key:"retest_status",label:"Retest Status",type:"select",options:["Pending","Passed","Failed"]},
      {key:"notes",label:"Notes",type:"textarea",colSpan:2},
    ]},
];

/* ── Helpers ──────────────────────────────────────────────────────────── */
function badgeClass(b: "success" | "danger" | "gold" | "slate" | ""): string {
  if (!b) return "";
  return `badge-${b}`;
}

function fmt(val: unknown): string {
  if (val === null || val === undefined) return "—";
  if (typeof val === "boolean") return val ? "Yes" : "No";
  return String(val);
}

function fmtDate(val: unknown): string {
  if (!val) return "—";
  const d = typeof val === "string" ? new Date(val) : val as Date;
  return d instanceof Date && !isNaN(d.getTime())
    ? d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" })
    : String(val);
}

function fmtNum(val: unknown): string {
  const n = Number(val);
  if (isNaN(n)) return fmt(val);
  return new Intl.NumberFormat("en-IN", { minimumFractionDigits: 0, maximumFractionDigits: 2 }).format(n);
}

function makeDefaultForm(sp: SubPage): Record<string, string> {
  const o: Record<string, string> = {};
  sp.formFields.forEach((f) => {
    if (f.type === "number") o[f.key] = "0";
    else if (f.type === "date") o[f.key] = "";
    else if (f.options) o[f.key] = f.options[0];
    else o[f.key] = "";
  });
  return o;
}

/* ── Badge color chip key ─────────────────────────────────────────────── */
const BADGE_MAP: Record<string, string> = {
  success: "#12805c", gold: "#9a6f1f", danger: "#b42318", slate: "#51607a",
};

/* ── Overview card (landing page) ─────────────────────────────────────── */
function OverviewGrid({ onSelect, counts }: { onSelect: (sp: SubPage) => void; counts: Record<number, number> }) {
  return (
    <div>
      <div style={{ marginBottom: 24 }}>
        <h2 style={{ fontSize: 22 }}>Inventory & Stores</h2>
        <p style={{ color: "var(--slate)", marginTop: 4 }}>25 audit use cases across Signature checks and Shell support pages</p>
      </div>
      {(["Signature", "Shell"] as const).map((group) => (
        <div key={group} style={{ marginBottom: 28 }}>
          <div style={{ fontSize: 13, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.5px", color: "var(--slate-soft)", marginBottom: 12 }}>
            {group}
          </div>
          <div style={{ display: "grid", gap: 12, gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))" }}>
            {SUB_PAGES.filter((s) => s.group === group).map((sp) => {
              const n = counts[sp.id] ?? 0;
              return (
                <button key={sp.id} onClick={() => onSelect(sp)}
                  style={{ textAlign: "left", padding: 16, borderRadius: "var(--radius)", border: "1px solid var(--line)", background: "var(--surface)", cursor: "pointer", transition: "box-shadow .15s, border-color .15s", boxShadow: "var(--shadow-xs)" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
                    <span style={{ fontSize: 20, fontWeight: 700, color: "var(--navy)" }}>#{sp.id}</span>
                    <span style={{ fontSize: 13, fontWeight: 600, color: "var(--slate)", background: "var(--navy-tint)", padding: "2px 10px", borderRadius: 999 }}>{n} rec.</span>
                  </div>
                  <div style={{ fontWeight: 600, fontSize: 14, color: "var(--ink)", marginBottom: 2 }}>{sp.label}</div>
                  <div style={{ fontSize: 12, color: "var(--slate-soft)" }}>{sp.desc}</div>
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}

/* ── Main Component ───────────────────────────────────────────────────── */
export default function InventoryStoresPage() {
  const [active, setActive] = useState<SubPage | null>(null);
  const [items, setItems] = useState<Record<string, unknown>[]>([]);
  const [form, setForm] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [counts, setCounts] = useState<Record<number, number>>({});

  const load = useCallback((sp: SubPage) => {
    setLoading(true);
    setSearch("");
    get<Record<string, unknown>[]>(`/api/modules/${SLUG}/${sp.endpoint}`)
      .then((data) => { setItems(data ?? []); setCounts((c) => ({ ...c, [sp.id]: data?.length ?? 0 })); })
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    SUB_PAGES.forEach((sp) => {
      get<Record<string, unknown>[]>(`/api/modules/${SLUG}/${sp.endpoint}`)
        .then((data) => setCounts((c) => ({ ...c, [sp.id]: data?.length ?? 0 })));
    });
  }, []);

  useEffect(() => {
    if (active) {
      setForm(makeDefaultForm(active));
      load(active);
    }
  }, [active, load]);

  const filtered = useMemo(
    () => search ? items.filter((r) => Object.values(r).some((v) => String(v).toLowerCase().includes(search.toLowerCase()))) : items,
    [items, search],
  );

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!active) return;
    const payload: Record<string, unknown> = {};
    active.formFields.forEach((f) => {
      payload[f.key] = f.type === "number" ? Number(form[f.key]) : form[f.key];
    });
    if (editingId != null) {
      await patch(`/api/modules/${SLUG}/${active.endpoint}/${editingId}`, payload);
    } else {
      await post(`/api/modules/${SLUG}/${active.endpoint}`, payload);
    }
    setForm(makeDefaultForm(active));
    setEditingId(null);
    setShowForm(false);
    load(active);
  }

  function handleEditClick(row: Record<string, unknown>) {
    if (!active) return;
    const next: Record<string, string> = {};
    active.formFields.forEach((f) => {
      const v = row[f.key];
      next[f.key] = v === null || v === undefined ? "" : String(v);
    });
    setForm(next);
    setEditingId(row.id as number);
    setShowForm(true);
  }

  function handleAddClick() {
    if (!active) return;
    setForm(makeDefaultForm(active));
    setEditingId(null);
    setShowForm(true);
  }

  function closeForm() {
    setShowForm(false);
    setEditingId(null);
    if (active) setForm(makeDefaultForm(active));
  }

  async function handleDelete(id: number) {
    if (!active) return;
    await del(`/api/modules/${SLUG}/${active.endpoint}/${id}`);
    load(active);
  }

  if (!active) {
    return (
      <div style={{ padding: "24px 32px", maxWidth: 1100, margin: "0 auto" }}>
        <OverviewGrid onSelect={(sp) => setActive(sp)} counts={counts} />
      </div>
    );
  }

  return (
    <div style={{ display: "grid", gap: 0, gridTemplateColumns: "240px 1fr", minHeight: "calc(100vh - 140px)" }}>
      {/* ── Slim Sidebar ── */}
      <nav style={{ background: "var(--surface)", borderRight: "1px solid var(--line)", padding: "12px 8px", overflowY: "auto" }}>
        <button onClick={() => setActive(null)}
          style={{ width: "100%", textAlign: "left", padding: "8px 10px", marginBottom: 8, fontSize: 13, fontWeight: 600, color: "var(--slate)", background: "var(--canvas)", borderRadius: "var(--radius-sm)", border: "none", cursor: "pointer" }}>
          ← All use cases
        </button>
        {(["Signature", "Shell"] as const).map((group) => (
          <div key={group} style={{ marginBottom: 12 }}>
            <div style={{ fontSize: 10, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.8px", color: "var(--slate-soft)", padding: "6px 8px 4px" }}>
              {group}
            </div>
            {SUB_PAGES.filter((s) => s.group === group).map((sp) => (
              <button key={sp.id} onClick={() => setActive(sp)}
                style={{
                  display: "flex", alignItems: "center", gap: 8, width: "100%", textAlign: "left",
                  padding: "7px 10px", fontSize: 12.5, border: "none", borderRadius: "var(--radius-sm)",
                  cursor: "pointer", marginBottom: 2,
                  background: active?.id === sp.id ? "var(--navy)" : "transparent",
                  color: active?.id === sp.id ? "#fff" : "var(--text)",
                  fontWeight: active?.id === sp.id ? 600 : 400,
                  transition: "background .1s",
                }}>
                <span style={{ fontWeight: 700, fontSize: 11, opacity: 0.7, minWidth: 18 }}>{sp.id}</span>
                <span style={{ flex: 1 }}>{sp.label}</span>
                <span style={{ fontSize: 10, padding: "1px 6px", borderRadius: 999, background: active?.id === sp.id ? "rgba(255,255,255,0.2)" : "var(--navy-tint)", color: active?.id === sp.id ? "#fff" : "var(--slate-soft)" }}>
                  {counts[sp.id] ?? 0}
                </span>
              </button>
            ))}
          </div>
        ))}
      </nav>

      {/* ── Content ── */}
      <div style={{ padding: "20px 28px", overflowY: "auto", background: "var(--canvas)" }}>
        {/* Header */}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 20 }}>
          <div>
            <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 2 }}>
              <span style={{ fontSize: 12, fontWeight: 700, color: "var(--slate-soft)", background: "var(--navy-tint)", padding: "2px 10px", borderRadius: 999 }}>
                #{active.id} · {active.group}
              </span>
              {!SHELL_COMPONENTS[active.id] && <span style={{ fontSize: 12, color: "var(--slate-soft)" }}>{items.length} records</span>}
            </div>
            <h2 style={{ fontSize: 20, margin: 0 }}>{active.label}</h2>
            <p style={{ color: "var(--slate)", fontSize: 13, marginTop: 2 }}>{active.desc}</p>
          </div>
          {!SHELL_COMPONENTS[active.id] && (
            <div style={{ display: "flex", gap: 8 }}>
              <div style={{ position: "relative" }}>
                <input className="input" style={{ width: 200, padding: "8px 12px", fontSize: 13 }} placeholder="Search…" value={search} onChange={(e) => setSearch(e.target.value)} />
              </div>
              <button className="btn btn-primary" style={{ padding: "8px 18px", fontSize: 13, whiteSpace: "nowrap" }} onClick={handleAddClick}>
                + Add record
              </button>
              <CsvImportButton
                endpoint={active.endpoint}
                columns={active.formFields.map((f) => ({
                  key: f.key,
                  label: f.label,
                  type: f.type === "number" ? "number" : f.type === "date" ? "date" : "text",
                }))}
                onDone={() => load(active)}
              />
            </div>
          )}
        </div>

        {/* Shell Component or Generic CRUD */}
        {SHELL_COMPONENTS[active.id] ? (
          <ShellRenderer Component={SHELL_COMPONENTS[active.id]} />
        ) : (
          <>
            {/* Summary row */}
            <div style={{ display: "flex", gap: 12, marginBottom: 18, flexWrap: "wrap" }}>
              <div className="card" style={{ padding: "12px 18px", display: "flex", alignItems: "center", gap: 10 }}>
                <span style={{ fontSize: 24, fontWeight: 700, color: "var(--navy)" }}>{items.length}</span>
                <span style={{ fontSize: 12, color: "var(--slate-soft)" }}>Total<br/>Records</span>
              </div>
              <div className="card" style={{ padding: "12px 18px" }}>
                <span style={{ fontSize: 12, color: "var(--slate-soft)" }}>Today</span>
                <div style={{ fontSize: 13, fontWeight: 600, color: "var(--ink)" }}>{new Date().toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" })}</div>
              </div>
            </div>

            {/* Table */}
            <div className="card" style={{ overflow: "hidden" }}>
              {loading ? (
                <p style={{ padding: 18, color: "var(--slate)" }}>Loading…</p>
              ) : (
                <table>
                  <thead>
                    <tr>
                      <th style={{ width: 40 }}>#</th>
                      {active.columns.map((c) => <th key={c.key} style={c.width ? { width: c.width } : undefined}>{c.label}</th>)}
                      <th style={{ width: 140 }}></th>
                    </tr>
                  </thead>
                  <tbody>
                    {filtered.map((row, i) => (
                      <tr key={row.id as number}>
                        <td style={{ color: "var(--slate-soft)", fontSize: 12 }}>{i + 1}</td>
                        {active.columns.map((c) => {
                          const val = row[c.key];
                          const badge = c.badge?.(val);
                          return (
                            <td key={c.key}>
                              {badge ? (
                                <span className={`badge ${badgeClass(badge)}`}>
                                  <span style={{ width: 6, height: 6, borderRadius: "50%", background: BADGE_MAP[badge] ?? "var(--slate)", display: "inline-block" }} />
                                  {c.date ? fmtDate(val) : c.numeric ? fmtNum(val) : fmt(val)}
                                </span>
                              ) : c.date ? (
                                fmtDate(val)
                              ) : c.numeric ? (
                                fmtNum(val)
                              ) : (
                                fmt(val)
                              )}
                            </td>
                          );
                        })}
                        <td style={{ textAlign: "right", whiteSpace: "nowrap" }}>
                          <button className="btn btn-ghost" style={{ padding: "3px 10px", fontSize: 12, marginRight: 6 }}
                            onClick={() => handleEditClick(row)}>Edit</button>
                          <button className="btn btn-ghost" style={{ padding: "3px 10px", fontSize: 12 }}
                            onClick={() => handleDelete(row.id as number)}>Delete</button>
                        </td>
                      </tr>
                    ))}
                    {filtered.length === 0 && (
                      <tr><td colSpan={active.columns.length + 2} style={{ color: "var(--slate-soft)", textAlign: "center", padding: 28 }}>
                        {search ? "No matches." : "No records yet. Click + Add record to start."}
                      </td></tr>
                    )}
                  </tbody>
                </table>
              )}
            </div>
          </>
        )}
      </div>

      {/* ── Modal Form (Signature only) ── */}
      {showForm && !SHELL_COMPONENTS[active.id] && (
        <div style={{ position: "fixed", inset: 0, background: "rgba(15,23,42,0.45)", zIndex: 1000, display: "flex", alignItems: "center", justifyContent: "center" }}
          onClick={(e) => { if (e.target === e.currentTarget) closeForm(); }}>
          <div className="card" style={{ width: 560, maxHeight: "85vh", overflowY: "auto", padding: 0 }}>
            <form onSubmit={handleSubmit}>
              <div style={{ padding: "18px 24px", borderBottom: "1px solid var(--line-soft)", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <h3 style={{ fontSize: 17, margin: 0 }}>{editingId != null ? "Edit" : "Add"} — {active.label}</h3>
                <button type="button" onClick={closeForm} style={{ fontSize: 20, color: "var(--slate-soft)", background: "none", border: "none", cursor: "pointer" }}>✕</button>
              </div>
              <div style={{ padding: "18px 24px" }}>
                <div style={{ display: "grid", gap: "0 16px", gridTemplateColumns: "1fr 1fr" }}>
                  {active.formFields.map((f) => (
                    <div className="field" key={f.key} style={{ gridColumn: f.colSpan === 2 ? "1 / -1" : undefined }}>
                      <label>{f.label}</label>
                      {f.type === "textarea" ? (
                        <textarea className="input" rows={3} value={form[f.key] ?? ""}
                          onChange={(e) => setForm({ ...form, [f.key]: e.target.value })} />
                      ) : f.type === "select" ? (
                        <select className="select" value={form[f.key] ?? ""}
                          onChange={(e) => setForm({ ...form, [f.key]: e.target.value })}>
                          {f.options?.map((o) => <option key={o}>{o}</option>)}
                        </select>
                      ) : f.type === "date" ? (
                        <input className="input" type="date" value={form[f.key] ?? ""}
                          onChange={(e) => setForm({ ...form, [f.key]: e.target.value })} />
                      ) : (
                        <input className="input" type={f.type === "number" ? "number" : "text"}
                          value={form[f.key] ?? ""}
                          onChange={(e) => setForm({ ...form, [f.key]: e.target.value })} />
                      )}
                    </div>
                  ))}
                </div>
              </div>
              <div style={{ padding: "14px 24px", borderTop: "1px solid var(--line-soft)", display: "flex", justifyContent: "flex-end", gap: 10 }}>
                <button type="button" className="btn btn-ghost" onClick={closeForm}>Cancel</button>
                <button type="submit" className="btn btn-primary">{editingId != null ? "Update record" : "Save record"}</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

/* ── Shell component wrapper ──────────────────────────────────────────── */
function ShellRenderer({ Component }: { Component: React.FC }) {
  return (
    <div style={{ minHeight: 300 }}>
      <Component />
    </div>
  );
}
