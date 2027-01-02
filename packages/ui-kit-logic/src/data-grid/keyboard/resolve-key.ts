// Turning a key press, given as plain data (the fields of a `KeyboardEvent` the grid needs), into a typed command.

import type { GridDirection } from "../selection/cell-selection";
import type { GridPlatform } from "./grid-platform";
import { GRID_KEY_BINDINGS, type GridKeyBinding, type GridKeyCommand } from "./key-map";

/** A key press, as data. `code` (the physical key) lets a shortcut work on a keyboard whose letters are not Latin. */
export interface GridKeyInput {
  readonly key: string;
  readonly code?: string | undefined;
  readonly shiftKey: boolean;
  readonly ctrlKey: boolean;
  readonly metaKey: boolean;
  readonly altKey: boolean;
}

/** What the resolution needs besides the key: the platform, the text direction, and optionally another map. */
export interface GridKeyContext {
  readonly platform: GridPlatform;
  readonly direction?: "ltr" | "rtl" | undefined;
  readonly bindings?: readonly GridKeyBinding[] | undefined;
}

const LATIN_LETTER = /^[a-z]$/i;

/** Whether the pressed key is the binding's key: letters ignore case, and fall back to the physical key off Latin layouts. */
function isBindingKey(binding: GridKeyBinding, input: GridKeyInput): boolean {
  if (!LATIN_LETTER.test(binding.key)) {
    return input.key === binding.key;
  }
  if (LATIN_LETTER.test(input.key)) {
    return input.key.toLowerCase() === binding.key;
  }
  return input.code === `Key${binding.key.toUpperCase()}`;
}

/** The modifiers as the platform reads them: the shortcut one, and the other one (Ctrl on a Mac, the Windows key elsewhere). */
function modifiers(input: GridKeyInput, platform: GridPlatform): { readonly shortcut: boolean; readonly other: boolean } {
  return platform === "mac"
    ? { shortcut: input.metaKey, other: input.ctrlKey }
    : { shortcut: input.ctrlKey, other: input.metaKey };
}

/**
 * Whether a key types a character into the cell (Excel's type-to-edit): one character, and no shortcut modifier. Option
 * on a Mac and AltGr (Ctrl+Alt together) elsewhere type characters, so they count; Alt alone elsewhere is a menu key.
 */
function isTypedCharacter(input: GridKeyInput, platform: GridPlatform): boolean {
  if ([...input.key].length !== 1 || input.metaKey) {
    return false;
  }
  return platform === "mac" ? !input.ctrlKey : input.ctrlKey === input.altKey;
}

const MIRRORED: Readonly<Record<GridDirection, GridDirection>> = { up: "up", down: "down", left: "right", right: "left" };

/** A command as a right-to-left grid needs it: the left and right arrows swap, since the first column is on the right. */
function mirror(command: GridKeyCommand): GridKeyCommand {
  if (command.type !== "move" || (command.motion.unit !== "cell" && command.motion.unit !== "data-edge")) {
    return command;
  }
  return { ...command, motion: { unit: command.motion.unit, direction: MIRRORED[command.motion.direction] } };
}

/**
 * The command a key press stands for, or `null` when the grid leaves the key alone. The shortcut modifier is Cmd on
 * macOS and Ctrl elsewhere (answer 51): on a Mac, Ctrl+C is not Copy, and elsewhere, the Windows key is not a shortcut.
 * Alt never takes part in a shortcut, which keeps AltGr (Ctrl+Alt) typing.
 */
export function resolveGridKey(input: GridKeyInput, context: GridKeyContext): GridKeyCommand | null {
  const { shortcut, other } = modifiers(input, context.platform);
  const bindings = context.bindings ?? GRID_KEY_BINDINGS;
  const binding =
    input.altKey || other
      ? undefined
      : bindings.find(
          (candidate) => candidate.modifier === shortcut && candidate.shift === input.shiftKey && isBindingKey(candidate, input),
        );
  if (binding !== undefined) {
    return context.direction === "rtl" ? mirror(binding.command) : binding.command;
  }
  return isTypedCharacter(input, context.platform) ? { type: "type", text: input.key } : null;
}
