import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@repo/ui/components/dropdown-menu";
import { Field } from "@repo/ui/components/field";
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from "@repo/ui/components/input-group";
import { ChevronDownIcon } from "lucide-react";
import * as React from "react";
import { useCallback, useState } from "react";

interface ChoiceMenuItemProps {
  readonly choice: string;
  readonly onChoose: (choice: string) => void;
  readonly children: React.ReactNode;
}

/** A menu row that reports its own choice, so the menu binds one stable handler. */
function ChoiceMenuItem({ choice, onChoose, children }: ChoiceMenuItemProps): React.JSX.Element {
  const handleClick = useCallback((): void => {
    onChoose(choice);
  }, [choice, onChoose]);

  return <DropdownMenuItem onClick={handleClick}>{children}</DropdownMenuItem>;
}

export function InputGroup12Example(): React.JSX.Element {
  const [country, setCountry] = useState("+1");

  return (
    <Field className="w-full max-w-xs">
      <InputGroup>
        <InputGroupAddon>
          <DropdownMenu>
            <DropdownMenuTrigger render={<InputGroupButton variant="ghost" />}>
              <span className="tabular-nums">{country}</span>
              <ChevronDownIcon />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="min-w-24">
              <ChoiceMenuItem choice="+1" onChoose={setCountry}>
                +1 (US)
              </ChoiceMenuItem>
              <ChoiceMenuItem choice="+44" onChoose={setCountry}>
                +44 (UK)
              </ChoiceMenuItem>
              <ChoiceMenuItem choice="+61" onChoose={setCountry}>
                +61 (AU)
              </ChoiceMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </InputGroupAddon>
        <InputGroupInput type="tel" placeholder="123 456 7890" />
      </InputGroup>
    </Field>
  );
}
