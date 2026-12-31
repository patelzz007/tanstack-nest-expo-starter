import { ReplaceTodoSchema, type Todo } from "@repo/contracts";
import { Button } from "@repo/ui-native/components/button";
import { Checkbox } from "@repo/ui-native/components/checkbox";
import { TextField } from "@repo/ui-native/components/text-field";
import { useForm } from "@tanstack/react-form";
import { type ReactElement, useCallback } from "react";
import { View } from "react-native";

import { useReplaceTodo } from "../application/todo-commands";

export interface EditTodoFormProps {
  readonly todo: Todo;
  readonly onSaved: () => void;
}

/**
 * Changes a todo as a whole. While nothing has been typed the fields follow what others change; after that they stay as
 * typed, and saving wins. The screen closes at once, because the change is already visible in the list. A locked todo is
 * shown in the same form, which then takes no changes.
 */
export function EditTodoForm({ todo, onSaved }: EditTodoFormProps): ReactElement {
  const { locked = false } = todo;
  const { run } = useReplaceTodo();
  const form = useForm({
    defaultValues: { title: todo.title, done: todo.done },
    validators: { onSubmit: ReplaceTodoSchema },
    onSubmit: ({ value }): void => {
      run({ id: todo.id, ...value });
      onSaved();
    },
  });
  const submit = useCallback((): void => void form.handleSubmit(), [form]);

  return (
    <View className="gap-4">
      <form.Field name="title">
        {({ state, handleChange }) => (
          <TextField
            label="Title"
            value={state.value}
            onChange={handleChange}
            error={state.meta.errors.at(0)?.message}
            disabled={locked}
            testID="edit-todo-title"
          />
        )}
      </form.Field>
      <form.Field name="done">
        {({ state, handleChange }) => <Checkbox label="Done" checked={state.value} onChange={handleChange} locked={locked} />}
      </form.Field>
      <Button label="Save changes" onPress={submit} disabled={locked} />
    </View>
  );
}
