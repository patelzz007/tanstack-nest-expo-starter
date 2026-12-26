'use client';

import { Field } from '@repo/ui/components/field';
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from '@repo/ui/components/input-group';
import { StarIcon, CopyIcon } from 'lucide-react';
import { toast } from 'sonner';

export function Pattern() {
  return (
    <Field className="max-w-xs">
      <InputGroup>
        <InputGroupInput placeholder="Component name..." />
        <InputGroupAddon align="inline-end">
          <StarIcon className="size-4 text-muted-foreground" />
          <InputGroupButton
            size="icon-xs"
            variant="ghost"
            onClick={() => toast.success('Copied to clipboard')}
            aria-label="Copy"
          >
            <CopyIcon className="size-4" />
          </InputGroupButton>
        </InputGroupAddon>
      </InputGroup>
    </Field>
  );
}
