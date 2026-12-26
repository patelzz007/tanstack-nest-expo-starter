'use client';

import { Field } from '@repo/ui/components/field';
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from '@repo/ui/components/input-group';
import { LockIcon, EyeOffIcon, EyeIcon } from 'lucide-react';
import { useState } from 'react';

export function Pattern() {
  const [showPassword, setShowPassword] = useState(false);

  return (
    <Field className="max-w-xs">
      <InputGroup>
        <InputGroupAddon>
          <LockIcon className="size-4 text-muted-foreground" />
        </InputGroupAddon>
        <InputGroupInput type={showPassword ? 'text' : 'password'} placeholder="Enter password" />
        <InputGroupButton
          variant="ghost"
          onClick={() => setShowPassword(!showPassword)}
          aria-label={showPassword ? 'Hide password' : 'Show password'}
        >
          {showPassword ? (
            <EyeOffIcon className="size-4 text-muted-foreground" />
          ) : (
            <EyeIcon className="size-4 text-muted-foreground" />
          )}
        </InputGroupButton>
      </InputGroup>
    </Field>
  );
}
