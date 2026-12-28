import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@repo/ui/components/breadcrumb";
import { HouseIcon, LayoutDashboardIcon, SettingsIcon } from "lucide-react";
import * as React from "react";

import { BREADCRUMB_SAMPLE_HREF } from "@/features/showcase/examples/breadcrumb/breadcrumb-sample";

export function Breadcrumb5Example(): React.JSX.Element {
  return (
    <Breadcrumb>
      <BreadcrumbList>
        <BreadcrumbItem>
          <BreadcrumbLink href={BREADCRUMB_SAMPLE_HREF} className="flex items-center gap-1.5">
            <HouseIcon className="size-4" />
            Home
          </BreadcrumbLink>
        </BreadcrumbItem>
        <BreadcrumbSeparator />
        <BreadcrumbItem>
          <BreadcrumbLink href={BREADCRUMB_SAMPLE_HREF} className="flex items-center gap-1.5">
            <LayoutDashboardIcon className="size-4" />
            Components
          </BreadcrumbLink>
        </BreadcrumbItem>
        <BreadcrumbSeparator />
        <BreadcrumbItem>
          <BreadcrumbPage className="flex items-center gap-1.5">
            <SettingsIcon className="size-4" />
            Settings
          </BreadcrumbPage>
        </BreadcrumbItem>
      </BreadcrumbList>
    </Breadcrumb>
  );
}
