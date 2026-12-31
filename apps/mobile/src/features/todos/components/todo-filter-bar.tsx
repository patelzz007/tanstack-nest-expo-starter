import { InputGroup } from "@repo/ui-native/components/input-group";
import { SegmentedControl, type SegmentedOption } from "@repo/ui-native/components/segmented-control";
import SearchIcon from "lucide-react-native/icons/search";
import { type ReactElement, useCallback, useState } from "react";
import { View } from "react-native";

import type { TodoListParams } from "../models/todo-list-params";

/** As much as the API accepts. */
const MAX_TEXT_LENGTH = 200;

type Shown = "all" | NonNullable<TodoListParams["done"]>;

const OPTIONS: readonly SegmentedOption<Shown>[] = [
  { value: "all", label: "All" },
  { value: "false", label: "To do" },
  { value: "true", label: "Done" },
];

export interface TodoFilterBarProps {
  readonly params: TodoListParams;
  readonly onChange: (change: Partial<TodoListParams>) => void;
}

/** The search box and the filter above the list. */
export function TodoFilterBar({ params, onChange }: TodoFilterBarProps): ReactElement {
  // The box keeps its own text: a native input that waits for the address to change loses letters.
  const [text, setText] = useState(params.text ?? "");
  const search = useCallback(
    (typed: string): void => {
      setText(typed);
      onChange({ text: typed === "" ? undefined : typed });
    },
    [onChange],
  );
  const show = useCallback((shown: Shown): void => onChange({ done: shown === "all" ? undefined : shown }), [onChange]);

  return (
    <View className="gap-3">
      <InputGroup
        value={text}
        onChange={search}
        leadingIcon={SearchIcon}
        placeholder="Search todos"
        accessibilityLabel="Search todos"
        maxLength={MAX_TEXT_LENGTH}
        autoCapitalize="none"
        autoCorrect={false}
        returnKeyType="search"
        testID="todo-search"
      />
      <SegmentedControl label="Show" options={OPTIONS} value={params.done ?? "all"} onChange={show} />
    </View>
  );
}
