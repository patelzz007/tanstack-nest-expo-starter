import { useApi } from "@repo/query";
import { useOnline } from "@repo/query/offline";
import { Badge, type BadgeTone } from "@repo/ui-native/components/badge";
import { Button } from "@repo/ui-native/components/button";
import { MutedText, Subheading } from "@repo/ui-native/components/text";
import { useQuery } from "@tanstack/react-query";
import { type ReactElement, useCallback, useState } from "react";
import { View } from "react-native";

import { countLabel } from "../../lib/count-label";

const SECONDS_PER_MINUTE = 60;
const MINUTES_PER_HOUR = 60;

/** How long the API has been up, in the largest unit that fits. */
export function uptimeLabel(seconds: number): string {
  const minutes = Math.floor(seconds / SECONDS_PER_MINUTE);
  if (minutes === 0) return "less than a minute";
  if (minutes < MINUTES_PER_HOUR) return countLabel(minutes, "minute");

  return countLabel(Math.floor(minutes / MINUTES_PER_HOUR), "hour");
}

/** What the card says. */
interface HealthSummary {
  readonly tone: BadgeTone;
  readonly label: string;
  readonly detail: string;
}

/**
 * Whether the API answers at this moment. The stored answer of an earlier visit says nothing about now, so it is not
 * shown: until this visit's own request is done the card says that it is checking.
 */
export function HealthCard(): ReactElement {
  const isOnline = useOnline();
  const [shownAt] = useState((): number => Date.now());
  const { data, dataUpdatedAt, error, isFetchedAfterMount, isFetching, refetch } = useQuery(
    useApi().health.check.queryOptions({}, { refetchOnMount: "always", refetchOnReconnect: "always" }),
  );
  const checkAgain = useCallback((): void => void refetch(), [refetch]);

  // By its time, not by `isFetchedAfterMount`: the stored cache arrives after the card does, and would pass for a fetch.
  const isAnsweredNow = dataUpdatedAt >= shownAt;

  /** Puts the state of the request into words. */
  const summarise = (): HealthSummary => {
    if (!isOnline) return { tone: "neutral", label: "Unknown", detail: "You are offline, so the API cannot be checked." };
    if (isFetchedAfterMount && error !== null) return { tone: "destructive", label: "Not reachable", detail: error.message };
    if (isAnsweredNow && data !== undefined) {
      return { tone: "success", label: "Running", detail: `The API has been up for ${uptimeLabel(data.uptime)}.` };
    }
    return { tone: "neutral", label: "Checking…", detail: "Asking the API whether it is up." };
  };
  const { tone, label, detail } = summarise();

  return (
    <View className="rounded-card gap-3 border border-border bg-card p-4" testID="health-card">
      <View className="flex-row items-center justify-between gap-3">
        <Subheading>API</Subheading>
        <Badge label={label} tone={tone} dot className="self-center" />
      </View>
      <MutedText accessibilityLiveRegion="polite">{detail}</MutedText>
      {isOnline ? (
        <Button
          label="Check again"
          variant="outline"
          size="sm"
          loading={isFetching}
          onPress={checkAgain}
          className="self-start"
        />
      ) : null}
    </View>
  );
}
