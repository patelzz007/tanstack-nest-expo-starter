import type { Todo } from "@repo/contracts";
import { Checkbox } from "@repo/ui-native/components/checkbox";
import { IconButton } from "@repo/ui-native/components/icon-button";
import { cn } from "@repo/ui-native/lib/cn";
import Trash2Icon from "lucide-react-native/icons/trash-2";
import { memo, type ReactElement, useCallback } from "react";
import { Pressable, Text, View } from "react-native";

import { useUpdateTodo } from "../application/todo-commands";
import { LOCKED_REASON } from "../utils/locked-reason";
import { DeleteTodo } from "./delete-todo";

export interface TodoRowProps {
  readonly todo: Todo;
  readonly onOpen: (id: string) => void;
}

/**
 * One todo in the list: tick it, open it or delete it. A locked one has a lock in its box and can only be opened, which
 * says why. Memoised, because the list draws many.
 */
export const TodoRow = memo(function TodoRow({ todo, onOpen }: TodoRowProps): ReactElement {
  const { id, title, done, locked = false } = todo;
  const lockHint = locked ? { accessibilityHint: LOCKED_REASON } : {};
  const { run } = useUpdateTodo();
  const tick = useCallback((isDone: boolean): void => run({ id, done: isDone }), [id, run]);
  const open = useCallback((): void => onOpen(id), [id, onOpen]);

  return (
    <View className="flex-row items-center gap-1 border-b border-border py-1" testID={`todo-${id}`}>
      <Checkbox
        label={locked ? `${title}, locked` : title}
        labelHidden
        checked={done}
        onChange={tick}
        shape="round"
        locked={locked}
        {...lockHint}
      />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${locked ? "View" : "Edit"} ${title}`}
        onPress={open}
        className="active:bg-surface-selected min-h-11 flex-1 justify-center rounded-md px-2 py-2"
      >
        <Text className={cn("text-body-lg font-sans", done ? "text-muted-foreground line-through" : "text-foreground")}>
          {title}
        </Text>
      </Pressable>
      <DeleteTodo
        todo={todo}
        renderButton={(ask) => (
          <IconButton icon={Trash2Icon} label={`Delete ${title}`} variant="ghost" onPress={ask} disabled={locked} {...lockHint} />
        )}
      />
    </View>
  );
});
