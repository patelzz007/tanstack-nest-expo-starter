// The data grid showcase's sample data (issue #51, Phase 11): every scenario's dataset, the catalogue of scenarios in
// order, and the parts of the toolkit a demo needs. Showcase only (answer 25): the showcase feature's own index.ts does
// not export this, so no app page can reach it.

import { adCampaignPerformanceDataset } from "./scenarios/ad-campaign-performance";
import { agentMonitoringDataset } from "./scenarios/agent-monitoring";
import { approvalQueueDataset } from "./scenarios/approval-queue";
import { auditLogDataset } from "./scenarios/audit-log";
import { brandScorecardDataset } from "./scenarios/brand-scorecard";
import { campaignTargetReviewDataset } from "./scenarios/campaign-target-review";
import { categoryForecastDataset } from "./scenarios/category-forecast";
import { categoryMarginDataset } from "./scenarios/category-margin";
import { complianceTrackerDataset } from "./scenarios/compliance-tracker";
import { customerManagementDataset } from "./scenarios/customer-management";
import { factoryScorecardDataset } from "./scenarios/factory-scorecard";
import { familyBudgetDataset } from "./scenarios/family-budget";
import { fourplexProFormaDataset } from "./scenarios/fourplex-pro-forma";
import { freightCargoServicesDataset } from "./scenarios/freight-cargo-services";
import { hrScorecardDataset } from "./scenarios/hr-scorecard";
import { inventoryManagerDataset } from "./scenarios/inventory-manager";
import { invoiceManagerDataset } from "./scenarios/invoice-manager";
import { jobScheduleDataset } from "./scenarios/job-schedule";
import { orderManagementDataset } from "./scenarios/order-management";
import { productCatalogueDataset } from "./scenarios/product-catalogue";
import { productKpiGridDataset } from "./scenarios/product-kpi-grid";
import { projectBudgetDataset } from "./scenarios/project-budget";
import { projectManagementDataset } from "./scenarios/project-management";
import { prospectDatabaseDataset } from "./scenarios/prospect-database";
import { regionalStorePnlDataset } from "./scenarios/regional-store-pnl";
import { resourcePlanningDataset } from "./scenarios/resource-planning";
import { retailPnlOutlookDataset } from "./scenarios/retail-pnl-outlook";
import { revenueAnalyticsDataset } from "./scenarios/revenue-analytics";
import { riskRegisterDataset } from "./scenarios/risk-register";
import { salesToTargetDataset } from "./scenarios/sales-to-target";
import { scaleUpIndexDataset } from "./scenarios/scale-up-index";
import { serviceVisitPlannerDataset } from "./scenarios/service-visit-planner";
import { sloReliabilityIndexDataset } from "./scenarios/slo-reliability-index";
import { stockMixDataset } from "./scenarios/stock-mix";
import { storeKpiBoardDataset } from "./scenarios/store-kpi-board";
import { strategyScorecardDataset } from "./scenarios/strategy-scorecard";
import { subscriptionManagementDataset } from "./scenarios/subscription-management";
import { supplierQualityBoardDataset } from "./scenarios/supplier-quality-board";
import { supportScorecardDataset } from "./scenarios/support-scorecard";
import { technicianCapacityDataset } from "./scenarios/technician-capacity";
import { vendorSlaScorecardDataset } from "./scenarios/vendor-sla-scorecard";
import { wholesaleOnboardingDataset } from "./scenarios/wholesale-onboarding";
import type { SampleScenario } from "./toolkit/sample-dataset";

export * from "./scenarios/ad-campaign-performance";
export * from "./scenarios/regional-store-pnl";
export * from "./scenarios/campaign-target-review";
export * from "./scenarios/slo-reliability-index";
export * from "./scenarios/wholesale-onboarding";
export * from "./scenarios/stock-mix";
export * from "./scenarios/fourplex-pro-forma";
export * from "./scenarios/product-kpi-grid";
export * from "./scenarios/service-visit-planner";
export * from "./scenarios/technician-capacity";
export * from "./scenarios/factory-scorecard";
export * from "./scenarios/freight-cargo-services";
export * from "./scenarios/hr-scorecard";
export * from "./scenarios/strategy-scorecard";
export * from "./scenarios/retail-pnl-outlook";
export * from "./scenarios/store-kpi-board";
export * from "./scenarios/support-scorecard";
export * from "./scenarios/supplier-quality-board";
export * from "./scenarios/category-forecast";
export * from "./scenarios/scale-up-index";
export * from "./scenarios/sales-to-target";
export * from "./scenarios/job-schedule";
export * from "./scenarios/prospect-database";
export * from "./scenarios/category-margin";
export * from "./scenarios/brand-scorecard";
export * from "./scenarios/project-budget";
export * from "./scenarios/invoice-manager";
export * from "./scenarios/family-budget";
export * from "./scenarios/inventory-manager";
export * from "./scenarios/vendor-sla-scorecard";
export * from "./scenarios/customer-management";
export * from "./scenarios/order-management";
export * from "./scenarios/product-catalogue";
export * from "./scenarios/revenue-analytics";
export * from "./scenarios/project-management";
export * from "./scenarios/resource-planning";
export * from "./scenarios/audit-log";
export * from "./scenarios/approval-queue";
export * from "./scenarios/risk-register";
export * from "./scenarios/compliance-tracker";
export * from "./scenarios/agent-monitoring";
export * from "./scenarios/subscription-management";
// The data the 34 free examples share (owner answer 4): not scenarios, so not in SAMPLE_SCENARIOS.
export * from "./free/team-members";
export * from "./free/performance-matrix";
export type {
  SampleColumnHint,
  SampleDataset,
  SampleKpi,
  SampleOptions,
  SamplePresetName,
  SampleScenario,
} from "./toolkit/sample-dataset";
export type { SampleRows } from "./toolkit/sample-rows";
export type { SampleWorkbook, SampleWorkbookCheck } from "./toolkit/sample-workbook";
export { SAMPLE_AS_OF_MS, SAMPLE_MONTHS, SAMPLE_WINDOW_END_MS, SAMPLE_WINDOW_START_MS } from "./toolkit/sample-time";
export { SAMPLE_QUERY_REPLACED, withSampleLatency } from "./toolkit/sample-latency";
export { SAMPLE_CURRENCY, SAMPLE_LOCALE } from "./toolkit/sample-values";

/** The 42 scenarios in catalogue order: the 30 ReUI Advanced ones (spec §8), then the 12 extra ones (spec §8.2). */
export const SAMPLE_SCENARIOS: readonly SampleScenario[] = [
  adCampaignPerformanceDataset.scenario,
  regionalStorePnlDataset.scenario,
  campaignTargetReviewDataset.scenario,
  sloReliabilityIndexDataset.scenario,
  wholesaleOnboardingDataset.scenario,
  stockMixDataset.scenario,
  fourplexProFormaDataset.scenario,
  productKpiGridDataset.scenario,
  serviceVisitPlannerDataset.scenario,
  technicianCapacityDataset.scenario,
  factoryScorecardDataset.scenario,
  freightCargoServicesDataset.scenario,
  hrScorecardDataset.scenario,
  strategyScorecardDataset.scenario,
  retailPnlOutlookDataset.scenario,
  storeKpiBoardDataset.scenario,
  supportScorecardDataset.scenario,
  supplierQualityBoardDataset.scenario,
  categoryForecastDataset.scenario,
  scaleUpIndexDataset.scenario,
  salesToTargetDataset.scenario,
  jobScheduleDataset.scenario,
  prospectDatabaseDataset.scenario,
  categoryMarginDataset.scenario,
  brandScorecardDataset.scenario,
  projectBudgetDataset.scenario,
  invoiceManagerDataset.scenario,
  familyBudgetDataset.scenario,
  inventoryManagerDataset.scenario,
  vendorSlaScorecardDataset.scenario,
  customerManagementDataset.scenario,
  orderManagementDataset.scenario,
  productCatalogueDataset.scenario,
  revenueAnalyticsDataset.scenario,
  projectManagementDataset.scenario,
  resourcePlanningDataset.scenario,
  auditLogDataset.scenario,
  approvalQueueDataset.scenario,
  riskRegisterDataset.scenario,
  complianceTrackerDataset.scenario,
  agentMonitoringDataset.scenario,
  subscriptionManagementDataset.scenario,
];
