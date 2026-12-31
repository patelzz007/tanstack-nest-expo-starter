import { CreateTodoSchema } from "@repo/contracts";
import { Button } from "@repo/ui/components/button";
import { revalidateLogic, useForm } from "@tanstack/react-form";
import { type JSX, useRef } from "react";

import { useCreateTodo } from "../application/todo-commands";
import { TitleField } from "./title-field";

const NewTodoSchema = CreateTodoSchema.pick({ title: true });

/** Adds a todo. It is in the list at once, and the field is ready for the next one. */
export function AddTodo(): JSX.Element {
  const { run } = useCreateTodo();
  const input = useRef<HTMLInputElement>(null);
  // Titles of todos that were refused, which leave the list again. They wait here until the field is empty.
  const refused = useRef<string[]>([]);
  const form = useForm({
    defaultValues: { title: "" },
    // Complains when the form is sent, and from then on while typing.
    validationLogic: revalidateLogic(),
    validators: { onDynamic: NewTodoSchema },
    onSubmitInvalid: (): void => input.current?.focus(),
    onSubmit: ({ value, formApi }): void => {
      /** Puts a refused title back in the field, to send it once more, without overwriting what was typed since. */
      const restore = (): void => {
        if (formApi.state.values.title === "") formApi.setFieldValue("title", refused.current.shift() ?? "");
      };
      run(value, (): void => {
        refused.current.push(value.title);
        restore();
      });
      formApi.reset();
      restore();
      input.current?.focus();
    },
  });

  return (
    <form
      noValidate
      className="flex items-start gap-2"
      onSubmit={(event): void => {
        event.preventDefault();
        void form.handleSubmit();
      }}
    >
      <form.Field name="title">
        {({ state, handleChange }): JSX.Element => (
          <TitleField
            label="New todo"
            value={state.value}
            errors={state.meta.errors}
            inputRef={input}
            onChange={(title): void => handleChange(title)}
          />
        )}
      </form.Field>
      {/* Level with the input, which has its label above it. */}
      <Button type="submit" className="mt-6.75">
        Add
      </Button>
    </form>
  );
}
