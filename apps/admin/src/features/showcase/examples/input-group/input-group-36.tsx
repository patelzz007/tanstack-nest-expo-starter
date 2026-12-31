import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@repo/ui/components/dropdown-menu";
import { Field } from "@repo/ui/components/field";
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from "@repo/ui/components/input-group";
import { cn } from "@repo/ui/lib/utils";
import { ChevronDownIcon } from "lucide-react";
import * as React from "react";
import { useCallback, useState } from "react";
import { z } from "zod";

const RequestMethodSchema = z.enum(["GET", "POST", "PUT", "PATCH", "DELETE"]);

type RequestMethod = z.infer<typeof RequestMethodSchema>;

const REQUEST_METHODS: readonly RequestMethod[] = RequestMethodSchema.options;

const REQUEST_METHOD_COLORS: Readonly<Record<RequestMethod, string>> = {
  GET: "text-emerald-600 dark:text-emerald-400",
  POST: "text-blue-500",
  PUT: "text-amber-500",
  PATCH: "text-violet-500",
  DELETE: "text-destructive",
};

interface MethodMenuItemProps {
  readonly method: RequestMethod;
  readonly onChoose: (method: RequestMethod) => void;
}

/** One HTTP method; it reports itself, so the menu binds one stable handler and needs no parsing back. */
function MethodMenuItem({ method, onChoose }: MethodMenuItemProps): React.JSX.Element {
  const handleClick = useCallback((): void => {
    onChoose(method);
  }, [method, onChoose]);

  return (
    <DropdownMenuItem className={cn("font-mono text-xs font-semibold", REQUEST_METHOD_COLORS[method])} onClick={handleClick}>
      {method}
    </DropdownMenuItem>
  );
}

export function InputGroup36Example(): React.JSX.Element {
  const [method, setMethod] = useState<RequestMethod>("GET");

  return (
    <Field className="max-w-md">
      <InputGroup>
        <InputGroupAddon>
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <InputGroupButton
                  variant="ghost"
                  className={cn("gap-1.5 font-mono text-xs", REQUEST_METHOD_COLORS[method])}
                  aria-label={`HTTP method: ${method}`}
                />
              }
            >
              {method}
              <ChevronDownIcon className="size-3 opacity-60" aria-hidden="true" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="w-28">
              <DropdownMenuGroup>
                {REQUEST_METHODS.map((item) => (
                  <MethodMenuItem key={item} method={item} onChoose={setMethod} />
                ))}
              </DropdownMenuGroup>
            </DropdownMenuContent>
          </DropdownMenu>
        </InputGroupAddon>

        <InputGroupInput defaultValue="/v1/agents/run" className="font-mono text-xs" aria-label="API endpoint path" />

        <InputGroupAddon align="inline-end">
          <InputGroupButton size="xs" aria-label="Send request">
            Send
          </InputGroupButton>
        </InputGroupAddon>
      </InputGroup>
    </Field>
  );
}
