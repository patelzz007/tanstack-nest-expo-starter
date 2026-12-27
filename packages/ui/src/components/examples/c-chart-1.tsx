"use client";

import { Badge } from "@repo/ui/components/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@repo/ui/components/card";
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@repo/ui/components/chart";
import { TrendingUpIcon } from "lucide-react";
import type { ReactElement, ComponentProps } from "react";
import { Bar, BarChart, CartesianGrid, XAxis } from "recharts";

const chartData = [
  { month: "Jan", desktop: 300 },
  { month: "Feb", desktop: 550 },
  { month: "Mar", desktop: 400 },
  { month: "Apr", desktop: 630 },
  { month: "May", desktop: 460 },
  { month: "Jun", desktop: 780 },
  { month: "Jul", desktop: 390 },
  { month: "Aug", desktop: 925 },
  { month: "Sep", desktop: 645 },
  { month: "Oct", desktop: 530 },
  { month: "Nov", desktop: 700 },
  { month: "Dec", desktop: 270 },
];

const chartConfig = {
  desktop: {
    label: "Desktop",
    color: "var(--chart-1)",
  },
} satisfies ChartConfig;

// The same config, readable by whatever series name the tooltip passes.
const seriesConfig: ChartConfig = chartConfig;

type TooltipProps = ComponentProps<typeof ChartTooltipContent>;

const renderTooltipLabel: NonNullable<TooltipProps["labelFormatter"]> = (value) => {
  return (
    <div className="mb-0.5 flex flex-col gap-0.5 border-b border-border/50 pb-2">
      <span className="text-xs font-medium">{value} 2024</span>
    </div>
  );
};

const renderTooltipRow: NonNullable<TooltipProps["formatter"]> = (value, name) => (
  <div className="flex w-full items-center justify-between gap-2">
    <div className="flex items-center gap-1.5">
      <div className="h-2.5 w-2.5 shrink-0 rounded-xs bg-chart-1" />
      <span className="text-muted-foreground">{seriesConfig[String(name)]?.label}</span>
    </div>
    <span className="font-semibold text-foreground">${Number(value).toLocaleString()}</span>
  </div>
);

export function ChartBar(): ReactElement {
  return (
    <Card className="w-full max-w-md">
      <CardHeader>
        <CardTitle>
          Revenue Growth
          <Badge variant="success-light" className="ml-2">
            <TrendingUpIcon aria-hidden="true" />
            +5.2%
          </Badge>
        </CardTitle>
        <CardDescription>Monthly revenue performance tracking</CardDescription>
      </CardHeader>
      <CardContent>
        <ChartContainer config={chartConfig}>
          <BarChart accessibilityLayer data={chartData}>
            <CartesianGrid vertical={false} />
            <XAxis
              dataKey="month"
              tickLine={false}
              axisLine={false}
              tickMargin={8}
              tickFormatter={(value) => value.slice(0, 3)}
            />
            <ChartTooltip
              cursor={false}
              content={
                <ChartTooltipContent
                  indicator="dot"
                  className="min-w-40 gap-2.5"
                  labelFormatter={renderTooltipLabel}
                  formatter={renderTooltipRow}
                />
              }
            />
            <Bar dataKey="desktop" fill="var(--color-desktop)" radius={4} />
          </BarChart>
        </ChartContainer>
      </CardContent>
    </Card>
  );
}
