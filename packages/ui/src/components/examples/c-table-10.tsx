import type { JSX } from "react"
import { Badge, type BadgeProps } from "@repo/ui/components/badge"

import { Button } from "@repo/ui/components/button"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@repo/ui/components/table"
import { SettingsIcon } from "lucide-react"

interface Subscription {
  service: string
  plan: string
  planVariant: BadgeProps["variant"]
  billing: string
  nextBilling: string
  status: string
  statusVariant: BadgeProps["variant"]
}

const subscriptions: Subscription[] = [
  {
    service: "Vercel Pro",
    plan: "Pro",
    planVariant: "default",
    billing: "$20/mo",
    nextBilling: "Mar 1, 2025",
    status: "Active",
    statusVariant: "success-light",
  },
  {
    service: "GitHub Enterprise",
    plan: "Enterprise",
    planVariant: "info",
    billing: "$21/user/mo",
    nextBilling: "Mar 15, 2025",
    status: "Active",
    statusVariant: "success-light",
  },
  {
    service: "Figma Organization",
    plan: "Organization",
    planVariant: "warning-light",
    billing: "$45/editor/mo",
    nextBilling: "Apr 1, 2025",
    status: "Active",
    statusVariant: "success-light",
  },
  {
    service: "Slack Business+",
    plan: "Business+",
    planVariant: "secondary",
    billing: "$12.50/user/mo",
    nextBilling: "—",
    status: "Cancelled",
    statusVariant: "destructive-light",
  },
  {
    service: "Linear Standard",
    plan: "Standard",
    planVariant: "outline",
    billing: "$8/user/mo",
    nextBilling: "Mar 20, 2025",
    status: "Trial",
    statusVariant: "info-light",
  },
]

export function Pattern(): JSX.Element {
  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Service</TableHead>
            <TableHead>Plan</TableHead>
            <TableHead>Billing</TableHead>
            <TableHead>Status</TableHead>
            <TableHead className="text-right">Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {subscriptions.map((sub) => (
            <TableRow key={sub.service}>
              <TableCell>
                <div className="flex flex-col">
                  <span className="text-sm font-medium">{sub.service}</span>
                  <span className="text-muted-foreground text-xs">
                    Next: {sub.nextBilling}
                  </span>
                </div>
              </TableCell>
              <TableCell>
                <Badge variant={sub.planVariant} size="sm">
                  {sub.plan}
                </Badge>
              </TableCell>
              <TableCell className="text-sm">{sub.billing}</TableCell>
              <TableCell>
                <Badge variant={sub.statusVariant} size="sm">
                  {sub.status}
                </Badge>
              </TableCell>
              <TableCell className="text-right">
                <Button variant="ghost" size="sm" className="h-7">
                  <SettingsIcon className="size-3.5" aria-hidden="true" />
                  Manage
                </Button>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  )
}