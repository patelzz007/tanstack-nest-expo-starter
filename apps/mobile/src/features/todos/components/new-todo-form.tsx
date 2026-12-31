import { CreateTodoSchema } from "@repo/contracts";
import { Button } from "@repo/ui-native/components/button";
import { TextField } from "@repo/ui-native/components/text-field";
import { useForm } from "@tanstack/react-form";
import { type ReactElement, useCallback } from "react";
import { View } from "react-native";

import { useCreateTodo } from "../application/todo-commands";

const NewTodoSchema = CreateTodoSchema.pick({ title: true });

/**
 * Adds a todo. The field is empty again at once and the button is never blocked, also while the server has yet to
 * answer: the todo is already in the list, and offline the answer can take days.
 */
export function NewTodoForm(): ReactElement {
  const { run } = useCreateTodo();
  const form = useForm({
    defaultValues: { title: "" },
    validators: { onSubmit: NewTodoSchema },
    onSubmit: ({ value, formApi }): void => {
      run(value);
      formApi.reset();
    },
  });
  const submit = useCallback((): void => void form.handleSubmit(), [form]);

  return (
    <View className="flex-row items-start gap-2">
      <form.Field name="title">
        {({ state, handleChange }) => (
          <TextField
            label="New todo"
            value={state.value}
            onChange={handleChange}
            error={state.meta.errors.at(0)?.message}
            returnKeyType="done"
            onSubmitEditing={submit}
            className="flex-1"
            testID="new-todo-title"
          />
        )}
      </form.Field>
      <Button label="Add" onPress={submit} accessibilityLabel="Add todo" />
    </View>
  );
}
