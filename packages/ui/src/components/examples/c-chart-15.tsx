"use client"

import type { CSSProperties, ReactElement } from "react"
import { Badge } from "@repo/ui/components/badge"
import { Area, AreaChart, CartesianGrid, XAxis } from "recharts"

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@repo/ui/components/card"
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@repo/ui/components/chart"
import { TrendingUpIcon } from "lucide-react"

/** The custom property that colours one tooltip row's swatch. */
interface IndicatorStyle extends CSSProperties {
  "--color-bg": string
}

function indicatorStyle(series: number | string | undefined): IndicatorStyle {
  return { "--color-bg": `var(--color-${series})` }
}

const chartData = [
  { month: "January", connections: 48 },
  { month: "February", connections: 62 },
  { month: "March", connections: 62 },
  { month: "April", connections: 85 },
  { month: "May", connections: 85 },
  { month: "June", connections: 110 },
  { month: "July", connections: 110 },
  { month: "August", connections: 135 },
]

const chartConfig = {
  connections: {
    label: "Connections",
    color: "var(--chart-2)",
  },
} satisfies ChartConfig

// The same config, readable by whatever series name the tooltip passes.
const seriesConfig: ChartConfig = chartConfig

export function Pattern(): ReactElement {
  return (
    <Card className="w-full max-w-md">
      <CardHeader>
        <CardTitle>
          Active Connections
          <Badge variant="success-light" className="ml-2">
            <TrendingUpIcon aria-hidden="true" />
            +257%
          </Badge>
        </CardTitle>
        <CardDescription>Server connection pool over time</CardDescription>
      </CardHeader>
      <CardContent>
        <ChartContainer config={chartConfig}>
          <AreaChart
            accessibilityLayer
            data={chartData}
            margin={{ top: 20, right: 2, bottom: 0, left: 2 }}
          >
            <defs>
              <pattern
                id="chart15-dot-pattern"
                patternUnits="userSpaceOnUse"
                width="5"
                height="5"
              >
                <rect
                  width="5"
                  height="5"
                  fill="var(--color-connections)"
                  opacity="0.08"
                />
                <circle
                  cx="2.5"
                  cy="2.5"
                  r="1"
                  fill="var(--color-connections)"
                  opacity="0.5"
                />
              </pattern>
              <linearGradient
                id="chart15-stroke-grad"
                x1="0"
                y1="0"
                x2="1"
                y2="0"
              >
                <stop
                  offset="0%"
                  stopColor="var(--color-connections)"
                  stopOpacity={0.4}
                />
                <stop
                  offset="100%"
                  stopColor="var(--color-connections)"
                  stopOpacity={1}
                />
              </linearGradient>
            </defs>
            <CartesianGrid vertical={false} strokeDasharray="3 3" />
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
                  labelFormatter={(value) => (
                    <div className="border-border/50 mb-0.5 border-b pb-2">
                      <span className="text-xs font-medium">{value} 2024</span>
                    </div>
                  )}
                  formatter={(value, name) => (
                    <div className="flex w-full items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <div
                          className="h-2.5 w-2.5 shrink-0 rounded-xs bg-(--color-bg)"
                          style={indicatorStyle(name)}
                        />
                        <span className="text-muted-foreground">
                          {seriesConfig[String(name)]
                            ?.label || name}
                        </span>
                      </div>
                      <span className="text-foreground font-semibold tabular-nums">
                        {Number(value).toLocaleString()}
                      </span>
                    </div>
                  )}
                />
              }
            />
            <Area
              dataKey="connections"
              type="stepAfter"
              fill="url(#chart15-dot-pattern)"
              stroke="var(--color-connections)"
              strokeWidth={2}
            />
          </AreaChart>
        </ChartContainer>
      </CardContent>
    </Card>
  )
}