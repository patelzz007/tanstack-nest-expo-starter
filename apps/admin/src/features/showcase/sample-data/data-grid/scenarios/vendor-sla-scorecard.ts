// Scenario 30, Vendor SLA Scorecard: six third-party logistics sites, each with an SLA per area (receiving, storage,
// picking, dispatch, returns), twelve months of attainment against the target (the trend line and the gap-to-target
// bars), open claims, and service credits. The credit is the consumer's own rule, computed here in the data, not by
// the grid (spec §5.9): each missed month earns a share of the monthly fee pro rata to the shortfall, and the year's
// credit is capped at a share of the year's fees.

import { z } from "zod";

import { defineSampleDataset, type SampleKpiInput } from "../toolkit/sample-dataset";
import { COMPANY_WORDS } from "../toolkit/sample-names";
import { MALAYSIAN_STATES } from "../toolkit/sample-places";
import type { SampleRandom } from "../toolkit/sample-random";
import { roundMoneyBetween, SAMPLE_CURRENCY, sampleSeries, sumMinorUnits } from "../toolkit/sample-values";

/** The SLA areas, and the measure of each. */
const AREAS: readonly { readonly area: VendorSlaRow["area"]; readonly sla: string; readonly target: number }[] = [
  { area: "Receiving", sla: "Dock-to-stock within 24 h", target: 95 },
  { area: "Storage", sla: "Inventory accuracy", target: 99 },
  { area: "Picking", sla: "Order accuracy", target: 99.5 },
  { area: "Dispatch", sla: "On-time dispatch", target: 97 },
  { area: "Returns", sla: "Returns processed within 48 h", target: 90 },
];
/** How many sites there are. */
const SITE_COUNT = 6;
/** The share of the monthly fee credited per percentage point of shortfall, and the cap on a year's credit. */
export const VENDOR_CREDIT_PER_POINT = 0.02;
export const VENDOR_CREDIT_CAP = 0.1;

/** One SLA at one site. Attainment and targets are percentages; money is in sen. */
export const VendorSlaRowSchema = z.object({
  id: z.string(),
  site: z.string(),
  vendor: z.string(),
  area: z.enum(["Receiving", "Storage", "Picking", "Dispatch", "Returns"]),
  sla: z.string(),
  target: z.number(),
  attainment: z.array(z.number().min(0).max(100)).length(12),
  gaps: z.array(z.number()).length(12),
  latest: z.number().min(0).max(100),
  gapToTarget: z.number(),
  monthsMissed: z.int().min(0).max(12),
  monthlyFee: z.int().positive(),
  creditUncapped: z.int().min(0),
  creditCap: z.int().min(0),
  credit: z.int().min(0),
  claimsOpen: z.int().min(0),
  status: z.enum(["compliant", "watch", "cure notice"]),
});

/** One SLA row. */
export type VendorSlaRow = z.output<typeof VendorSlaRowSchema>;

/** The status from the months missed: a cure notice from four, a watch from two. */
function statusOf(monthsMissed: number): VendorSlaRow["status"] {
  if (monthsMissed >= 4) {
    return "cure notice";
  }
  return monthsMissed >= 2 ? "watch" : "compliant";
}

/** The SLA rows, site by site. */
function generate(random: SampleRandom, size: number): VendorSlaRow[] {
  const sites = random
    .sample(MALAYSIAN_STATES, SITE_COUNT)
    .map(({ towns: [town] }, index): { readonly site: string; readonly vendor: string } => ({
      site: `${town} DC`,
      vendor: `${COMPANY_WORDS[index]} Logistics Sdn Bhd`,
    }));
  const rows = sites.flatMap(({ site, vendor }, siteIndex): VendorSlaRow[] => {
    // Some sites run worse than others, so the statuses spread.
    const quality = random.decimal(-6, 2, 1);
    return AREAS.map(({ area, sla, target }): VendorSlaRow => {
      const attainment = sampleSeries(random, {
        length: 12,
        start: target + quality,
        volatility: 2.5,
        min: 60,
        max: 100,
        decimals: 1,
      });
      const gaps = attainment.map((value): number => Math.round((value - target) * 10) / 10);
      const monthlyFee = roundMoneyBetween(random, 8000, 40_000);
      const creditUncapped = sumMinorUnits(
        gaps.map((gap): number => Math.round(monthlyFee * Math.max(0, -gap) * VENDOR_CREDIT_PER_POINT)),
      );
      const creditCap = Math.round(monthlyFee * 12 * VENDOR_CREDIT_CAP);
      const monthsMissed = gaps.filter((gap): boolean => gap < 0).length;
      const latest = attainment[attainment.length - 1];
      return {
        id: `s${String(siteIndex + 1)}-${area.toLowerCase()}`,
        site,
        vendor,
        area,
        sla,
        target,
        attainment,
        gaps,
        latest,
        gapToTarget: Math.round((latest - target) * 10) / 10,
        monthsMissed,
        monthlyFee,
        creditUncapped,
        creditCap,
        credit: Math.min(creditUncapped, creditCap),
        claimsOpen: random.weighted<number>([
          { value: 0, weight: 6 },
          { value: 1, weight: 3 },
          { value: 2, weight: 1 },
        ]),
        status: statusOf(monthsMissed),
      };
    });
  });
  return rows.slice(0, size);
}

/** The KPIs: credits due, cure notices, open claims and the average latest attainment. */
function kpis(rows: readonly VendorSlaRow[]): SampleKpiInput[] {
  return [
    {
      id: "credits",
      label: "Service credits",
      format: { type: "currency", currency: SAMPLE_CURRENCY },
      value: { current: sumMinorUnits(rows.map((row): number => row.credit)) },
      source: { columnId: "credit", aggregation: "sum" },
    },
    {
      id: "cureNotices",
      label: "Cure notices",
      format: { type: "number" },
      value: { current: rows.filter((row): boolean => row.status === "cure notice").length, polarity: "lower" },
    },
    {
      id: "claims",
      label: "Open claims",
      format: { type: "number" },
      value: { current: rows.reduce((sum, row): number => sum + row.claimsOpen, 0), polarity: "lower" },
      source: { columnId: "claimsOpen", aggregation: "sum" },
    },
    {
      id: "attainment",
      label: "Average attainment",
      format: { type: "percentage" },
      value: { current: rows.length === 0 ? 0 : rows.reduce((sum, row): number => sum + row.latest, 0) / rows.length },
      source: { columnId: "latest", aggregation: "average" },
    },
  ];
}

/** Scenario 30's dataset. */
export const vendorSlaScorecardDataset = defineSampleDataset<VendorSlaRow>({
  scenario: {
    id: "vendor-sla-scorecard",
    number: "30",
    title: "Vendor SLA Scorecard",
    catalogue: "advanced",
    entry: "DataTable",
    preset: "scorecard",
  },
  mode: "eager",
  rowSchema: VendorSlaRowSchema,
  rowId: (row): string => row.id,
  defaultSize: SITE_COUNT * AREAS.length,
  maxSize: SITE_COUNT * AREAS.length,
  columns: [
    { id: "site", header: "Site", renderer: "text", pin: "left" },
    { id: "vendor", header: "Vendor", renderer: "text" },
    { id: "area", header: "Area", renderer: "badge" },
    { id: "sla", header: "SLA", renderer: "text" },
    { id: "target", header: "Target", renderer: "percentage", format: { type: "percentage" } },
    { id: "attainment", header: "Attainment, 12 months", renderer: "sparkline", variant: "line" },
    { id: "gaps", header: "Gap to target, 12 months", renderer: "sparkline", variant: "bars" },
    { id: "latest", header: "Latest", renderer: "percentage", format: { type: "percentage" }, aggregation: "average" },
    {
      id: "gapToTarget",
      header: "Gap (pp)",
      renderer: "bar",
      variant: "diverging",
      format: { type: "number", maximumFractionDigits: 1 },
    },
    { id: "monthsMissed", header: "Months missed", renderer: "number", format: { type: "number" }, aggregation: "sum" },
    {
      id: "credit",
      header: "Credit",
      renderer: "currency",
      format: { type: "currency", currency: SAMPLE_CURRENCY },
      aggregation: "sum",
    },
    {
      id: "creditCap",
      header: "Cap",
      renderer: "currency",
      format: { type: "currency", currency: SAMPLE_CURRENCY },
      aggregation: "sum",
    },
    { id: "claimsOpen", header: "Claims", renderer: "number", format: { type: "number" }, aggregation: "sum" },
    { id: "status", header: "Status", renderer: "status" },
  ],
  generate,
  kpis,
});
