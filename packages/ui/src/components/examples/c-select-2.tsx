import { Field } from "@repo/ui/components/field";
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@repo/ui/components/select";
import { ScanIcon, LayoutDashboardIcon, ActivityIcon, ShieldIcon, SettingsIcon } from "lucide-react";
import type { JSX, ReactElement } from "react";

interface IconPlaceholderProps {
  lucide: string;
  tabler: string;
  hugeicons: string;
  phosphor: string;
  remixicon: string;
  className?: string;
}

interface Item {
  label: string;
  value: string | null;
  icon: ReactElement<IconPlaceholderProps>;
}

const items: Item[] = [
  {
    label: "Select an option",
    value: null,
    icon: <ScanIcon className="size-4 text-muted-foreground" />,
  },
  {
    label: "Dashboard",
    value: "dashboard",
    icon: <LayoutDashboardIcon className="size-4 text-muted-foreground" />,
  },
  {
    label: "Activity",
    value: "activity",
    icon: <ActivityIcon className="size-4 text-muted-foreground" />,
  },
  {
    label: "Security",
    value: "security",
    icon: <ShieldIcon className="size-4 text-muted-foreground" />,
  },
  {
    label: "Settings",
    value: "settings",
    icon: <SettingsIcon className="size-4 text-muted-foreground" />,
  },
];

export function Pattern(): JSX.Element {
  return (
    <Field className="max-w-xs">
      <Select defaultValue={items.at(0)} items={items.map((option) => ({ value: option, label: option.label }))}>
        <SelectTrigger className="w-[200px]" aria-label="Section">
          <SelectValue>
            {(item: Item) => (
              <span className="flex items-center gap-2">
                {item?.icon}
                <span>{item?.label}</span>
              </span>
            )}
          </SelectValue>
        </SelectTrigger>
        <SelectContent alignItemWithTrigger={false}>
          <SelectGroup>
            {items.slice(1).map((item) => (
              <SelectItem key={item.value} value={item}>
                {item.icon}
                {item.label}
              </SelectItem>
            ))}
          </SelectGroup>
        </SelectContent>
      </Select>
    </Field>
  );
}
