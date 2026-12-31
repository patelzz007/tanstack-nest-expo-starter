"use client";

// The chart of the chart panel: one bar per top-level group, its height the group's total. This module is the only
// one of the analytics features that imports Recharts, and it is loaded lazily, so the chunk is fetched only when a
// person opens the panel. Heights are plotted as numbers (a chart cannot draw a decimal); the exact written totals
// are in the tooltip and in the panel's list beside the chart, so no number a person reads is a float.

import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@repo/ui/components/chart";
import * as React from "react";
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";

/** One bar: the group's name, its plotted height, and its exact written total. */
export interface GroupChartPoint {
  readonly key: string;
  readonly name: string;
  readonly value: number | null;
  readonly text: string;
}

/** The props of {@link GroupChart}. */
export interface GroupChartProps {
  readonly points: readonly GroupChartPoint[];
  /** The chart's name, such as "Sum of Amount by Region". */
  readonly title: string;
  /** The measure's name, for the tooltip. */
  readonly measure: string;
}

/** The bar chart of the groups' totals. */
export default function GroupChart({ points, title, measure }: GroupChartProps): React.JSX.Element {
  const config: ChartConfig = { value: { label: measure, color: "var(--chart-1)" } };
  const texts = new Map(points.map((point) => [point.name, point.text]));
  return (
    <ChartContainer config={config} aria-label={title} className="h-64 w-full">
      <BarChart data={[...points]} accessibilityLayer>
        <CartesianGrid vertical={false} />
        <XAxis dataKey="name" tickLine={false} axisLine={false} />
        <YAxis tickLine={false} axisLine={false} width={48} />
        <ChartTooltip
          content={
            <ChartTooltipContent
              className="tabular-nums"
              formatter={(_value, _name, item) => texts.get(String(item.payload.name))}
            />
          }
        />
        <Bar dataKey="value" fill="var(--color-value)" radius={4} />
      </BarChart>
    </ChartContainer>
  );
}
