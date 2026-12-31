import { ReplaceTodoSchema, type Todo } from "@repo/contracts";
import { Button } from "@repo/ui/components/button";
import { Checkbox } from "@repo/ui/components/checkbox";
import { DialogClose, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@repo/ui/components/dialog";
import { Label } from "@repo/ui/components/label";
import { revalidateLogic, useForm } from "@tanstack/react-form";
import { type JSX, useRef } from "react";

import { useReplaceTodo } from "../application/todo-commands";
import { useIsLocked } from "../application/todo-queries";
import { LOCKED_REASON } from "../utils/locked-todos";
import { TitleField } from "./title-field";

interface EditTodoProps {
  readonly todo: Todo;
  readonly onDone: () => void;
}

/**
 * A form with everything about a todo that can be changed. Saving replaces the todo as a whole. It stays open until that
 * is done, so that nothing typed is lost when it fails. When the todo is locked in the meantime, it says so and what was
 * typed stays, but cannot be saved.
 */
export function EditTodo({ todo, onDone }: EditTodoProps): JSX.Element {
  const { run, isPending } = useReplaceTodo();
  const isLocked = useIsLocked(todo);
  const input = useRef<HTMLInputElement>(null);
  const form = useForm({
    defaultValues: { title: todo.title, done: todo.done },
    validationLogic: revalidateLogic(),
    validators: { onDynamic: ReplaceTodoSchema },
    onSubmitInvalid: (): void => input.current?.focus(),
    onSubmit: ({ value }): void => {
      run({ id: todo.id, ...value }, onDone);
    },
  });

  return (
    <form
      noValidate
      className="grid gap-6"
      onSubmit={(event): void => {
        event.preventDefault();
        void form.handleSubmit();
      }}
    >
      <DialogHeader>
        <DialogTitle>Edit todo</DialogTitle>
        <DialogDescription aria-live="polite">
          {isLocked ? LOCKED_REASON : "Everyone who has the list open sees the change."}
        </DialogDescription>
      </DialogHeader>
      <div className="grid gap-4">
        <form.Field name="title">
          {({ state, handleChange }): JSX.Element => (
            <TitleField
              label="Title"
              value={state.value}
              errors={state.meta.errors}
              inputRef={input}
              onChange={(title): void => handleChange(title)}
            />
          )}
        </form.Field>
        <form.Field name="done">
          {({ state, handleChange }): JSX.Element => (
            <Label className="min-h-10">
              <Checkbox checked={state.value} onCheckedChange={(done): void => handleChange(done)} />
              Done
            </Label>
          )}
        </form.Field>
      </div>
      <DialogFooter>
        <DialogClose render={<Button variant="outline" />}>Cancel</DialogClose>
        <Button type="submit" loading={isPending} disabled={isLocked}>
          Save changes
        </Button>
      </DialogFooter>
    </form>
  );
}
