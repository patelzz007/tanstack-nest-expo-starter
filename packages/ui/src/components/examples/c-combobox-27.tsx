"use client";

import { Button } from "@repo/ui/components/button";
import {
  Combobox,
  ComboboxCollection,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxGroup,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
  ComboboxSeparator,
  ComboboxTrigger,
  ComboboxValue,
} from "@repo/ui/components/combobox";
import { Field } from "@repo/ui/components/field";
import { cn } from "cn";
import { UsersIcon, LayersIcon, BriefcaseBusinessIcon, GitBranchIcon, PackageIcon, SparklesIcon } from "lucide-react";
import * as React from "react";

type EmptyTeamOption = {
  type: "none";
  id: "no-team";
  label: string;
  searchText: string;
};

type TeamOption = {
  type: "team";
  id: string;
  value: string;
  label: string;
  tone: "lime" | "sky" | "violet" | "amber" | "rose";
  searchText: string;
};

type TeamSelectionItem = EmptyTeamOption | TeamOption;

const noTeamOption: EmptyTeamOption = {
  type: "none",
  id: "no-team",
  label: "No team",
  searchText: "No team clear team remove team empty",
};

const teamOptions: TeamOption[] = [
  {
    type: "team",
    id: "testo-growth",
    value: "testo-growth",
    label: "Testo Growth",
    tone: "lime",
    searchText: "Testo Growth experiments lifecycle activation",
  },
  {
    type: "team",
    id: "atlas-platform",
    value: "atlas-platform",
    label: "Atlas Platform",
    tone: "sky",
    searchText: "Atlas Platform infrastructure systems",
  },
  {
    type: "team",
    id: "nova-studio",
    value: "nova-studio",
    label: "Nova Studio",
    tone: "violet",
    searchText: "Nova Studio design systems creative",
  },
  {
    type: "team",
    id: "pulse-support",
    value: "pulse-support",
    label: "Pulse Support",
    tone: "rose",
    searchText: "Pulse Support product health customer care",
  },
  {
    type: "team",
    id: "orbit-ops",
    value: "orbit-ops",
    label: "Orbit Ops",
    tone: "amber",
    searchText: "Orbit Ops operations dependencies releases",
  },
];

type TeamGroup = {
  id: string;
  items: TeamSelectionItem[];
};

// The list is rendered from these, so that searching narrows each group.
const teamGroups: TeamGroup[] = [
  { id: "none", items: [noTeamOption] },
  { id: "teams", items: teamOptions },
];

const [defaultTeam] = teamOptions;

function EmptyTeamGlyph({ className }: { className?: string }): React.JSX.Element {
  return <UsersIcon className={cn("size-4 shrink-0", className)} />;
}

const teamToneClassName: Record<TeamOption["tone"], string> = {
  lime: "text-lime-600! [&_*]:text-lime-600!",
  sky: "text-sky-600! [&_*]:text-sky-600!",
  violet: "text-violet-600! [&_*]:text-violet-600!",
  amber: "text-amber-600! [&_*]:text-amber-600!",
  rose: "text-rose-600! [&_*]:text-rose-600!",
};

function TeamMark({ team }: { team: TeamOption }): React.JSX.Element {
  const className = cn("size-4 shrink-0", teamToneClassName[team.tone]);

  switch (team.tone) {
    case "sky":
      return <LayersIcon className={className} />;
    case "violet":
      return <BriefcaseBusinessIcon className={className} />;
    case "amber":
      return <GitBranchIcon className={className} />;
    case "rose":
      return <PackageIcon className={className} />;
    case "lime":
    default:
      return <SparklesIcon className={className} />;
  }
}

function TeamTriggerLabel({ value }: { value: TeamSelectionItem }): React.JSX.Element {
  if (value.type === "none") {
    return (
      <span className="flex min-w-0 items-center gap-2">
        <EmptyTeamGlyph className="text-muted-foreground" />
        <span className="truncate">{value.label}</span>
      </span>
    );
  }

  return (
    <span className="flex min-w-0 items-center gap-2">
      <TeamMark team={value} />
      <span className="truncate">{value.label}</span>
    </span>
  );
}

function TeamOptionRow({ option }: { option: TeamSelectionItem }): React.JSX.Element {
  if (option.type === "none") {
    return (
      <span className="flex min-w-0 items-center gap-2">
        <EmptyTeamGlyph className="text-muted-foreground" />
        <span className="truncate">{option.label}</span>
      </span>
    );
  }

  return (
    <span className="flex min-w-0 items-center gap-2">
      <TeamMark team={option} />
      <span className="truncate">{option.label}</span>
    </span>
  );
}

export function Pattern(): React.JSX.Element {
  const [team, setTeam] = React.useState<TeamOption | null>(defaultTeam);
  const selectedTeam = team ?? noTeamOption;

  function handleTeamChange(nextTeam: TeamSelectionItem | null): void {
    setTeam(nextTeam?.type === "team" ? nextTeam : null);
  }

  return (
    <Field className="max-w-xs">
      <Combobox
        items={teamGroups}
        value={selectedTeam}
        onValueChange={handleTeamChange}
        itemToStringLabel={(item: TeamSelectionItem) => item.searchText}
        itemToStringValue={(item: TeamSelectionItem) => item.searchText}
        autoHighlight
      >
        <ComboboxTrigger
          render={<Button type="button" variant="outline" className="w-full justify-between font-normal" aria-label="Team" />}
        >
          <ComboboxValue placeholder="Select team">
            {(shown: TeamSelectionItem) => <TeamTriggerLabel value={shown} />}
          </ComboboxValue>
        </ComboboxTrigger>

        <ComboboxContent className="max-w-(--anchor-width) min-w-(--anchor-width)">
          <ComboboxInput showTrigger={false} placeholder="Select team" className="mb-1" />
          <ComboboxEmpty>No teams found.</ComboboxEmpty>
          <ComboboxList>
            {(group: TeamGroup, index: number) => (
              <React.Fragment key={group.id}>
                {index > 0 ? <ComboboxSeparator /> : null}
                <ComboboxGroup items={group.items}>
                  <ComboboxCollection>
                    {(option: TeamSelectionItem) => (
                      <ComboboxItem key={option.id} value={option}>
                        <TeamOptionRow option={option} />
                      </ComboboxItem>
                    )}
                  </ComboboxCollection>
                </ComboboxGroup>
              </React.Fragment>
            )}
          </ComboboxList>
        </ComboboxContent>
      </Combobox>
    </Field>
  );
}
