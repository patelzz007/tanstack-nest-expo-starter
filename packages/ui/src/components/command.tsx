import * as React from "react"
import { Autocomplete as AutocompletePrimitive } from "@base-ui/react/autocomplete"
import { cn } from "cn"

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@repo/ui/components/dialog"
import {
  InputGroup,
  InputGroupAddon,
} from "@repo/ui/components/input-group"
import { SearchIcon, CheckIcon } from "lucide-react"

type CommandFilter = (text: string, query: string) => boolean

const containsQuery: CommandFilter = (text, query) =>
  text.toLowerCase().includes(query.trim().toLowerCase())

const CommandContext = React.createContext<{
  query: string
  filter: CommandFilter
}>({ query: "", filter: containsQuery })

/** Narrows to the arrays among React nodes; other iterables have no text here. */
function isNodeList(node: React.ReactNode): node is React.ReactNode[] {
  return node instanceof Array
}

/** The visible text of an item, used to match it against the query. */
function textOf(node: React.ReactNode): string {
  if (isNodeList(node)) return node.map(textOf).join(" ")
  if (React.isValidElement<{ children?: React.ReactNode }>(node)) {
    return node.type === CommandShortcut ? "" : textOf(node.props.children)
  }
  /* What is left that is not an object is text, or renders as nothing. */
  const blank =
    node instanceof Object ||
    node === null ||
    node === undefined ||
    node === true ||
    node === false
  return blank ? "" : `${node}`
}

function Command({
  className,
  children,
  filter = containsQuery,
  ...props
}: React.ComponentProps<"div"> & { filter?: CommandFilter }): React.JSX.Element {
  const [query, setQuery] = React.useState("")

  return (
    <CommandContext.Provider value={{ query, filter }}>
      <AutocompletePrimitive.Root
        inline
        open
        mode="none"
        autoHighlight="always"
        keepHighlight
        value={query}
        onValueChange={(value, details) => {
          // Choosing an item runs its action; it must not replace the search.
          if (details.reason !== "item-press") setQuery(value)
        }}
      >
        <div
          data-slot="command"
          className={cn(
            "flex size-full flex-col overflow-hidden rounded-xl! bg-popover p-1 text-popover-foreground",
            className
          )}
          {...props}
        >
          {children}
        </div>
      </AutocompletePrimitive.Root>
    </CommandContext.Provider>
  )
}

function CommandDialog({
  title = "Command Palette",
  description = "Search for a command to run...",
  children,
  className,
  showCloseButton = false,
  ...props
}: Omit<React.ComponentProps<typeof Dialog>, "children"> & {
  title?: string
  description?: string
  className?: string
  showCloseButton?: boolean
  children: React.ReactNode
}): React.JSX.Element {
  return (
    <Dialog {...props}>
      <DialogHeader className="sr-only">
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription>{description}</DialogDescription>
      </DialogHeader>
      <DialogContent
        className={cn(
          "top-1/3 translate-y-0 overflow-hidden rounded-xl! p-0",
          className
        )}
        showCloseButton={showCloseButton}
      >
        {children}
      </DialogContent>
    </Dialog>
  )
}

function CommandInput({
  className,
  ...props
}: React.ComponentProps<typeof AutocompletePrimitive.Input>): React.JSX.Element {
  return (
    <div data-slot="command-input-wrapper" className="p-1 pb-0">
      <InputGroup className="h-8! rounded-lg! border-input/30 bg-input/30 shadow-none! *:data-[slot=input-group-addon]:pl-2!">
        <AutocompletePrimitive.Input
          data-slot="command-input"
          className={cn(
            "w-full text-sm outline-hidden disabled:cursor-not-allowed disabled:opacity-50",
            className
          )}
          {...props}
        />
        <InputGroupAddon>
          <SearchIcon className="size-4 shrink-0 opacity-50" />
        </InputGroupAddon>
      </InputGroup>
    </div>
  )
}

function CommandList({
  className,
  ...props
}: React.ComponentProps<typeof AutocompletePrimitive.List>): React.JSX.Element {
  return (
    <AutocompletePrimitive.List
      data-slot="command-list"
      className={cn(
        "group/command-list no-scrollbar max-h-72 scroll-py-1 overflow-x-hidden overflow-y-auto outline-none",
        className
      )}
      {...props}
    />
  )
}

function CommandEmpty({ className, ...props }: React.ComponentProps<"div">): React.JSX.Element {
  return (
    <div
      data-slot="command-empty"
      className={cn(
        "py-6 text-center text-sm group-has-data-[slot=command-item]/command-list:hidden",
        className
      )}
      {...props}
    />
  )
}

function CommandGroup({
  className,
  heading,
  children,
  ...props
}: React.ComponentProps<typeof AutocompletePrimitive.Group> & {
  heading?: React.ReactNode
}): React.JSX.Element {
  return (
    <AutocompletePrimitive.Group
      data-slot="command-group"
      className={cn(
        "overflow-hidden p-1 text-foreground not-has-data-[slot=command-item]:hidden",
        className
      )}
      {...props}
    >
      {heading ? (
        <AutocompletePrimitive.GroupLabel
          data-slot="command-group-heading"
          className="px-2 py-1.5 text-xs font-medium text-muted-foreground"
        >
          {heading}
        </AutocompletePrimitive.GroupLabel>
      ) : null}
      {children}
    </AutocompletePrimitive.Group>
  )
}

function CommandSeparator({
  className,
  ...props
}: React.ComponentProps<typeof AutocompletePrimitive.Separator>): React.JSX.Element | null {
  const { query } = React.useContext(CommandContext)

  if (query) return null

  return (
    <AutocompletePrimitive.Separator
      data-slot="command-separator"
      className={cn("-mx-1 h-px bg-border", className)}
      {...props}
    />
  )
}

function CommandItem({
  className,
  children,
  value,
  keywords = [],
  onSelect,
  onClick,
  ...props
}: Omit<
  React.ComponentProps<typeof AutocompletePrimitive.Item>,
  "value" | "onSelect"
> & {
  value?: string
  keywords?: string[]
  onSelect?: (value: string) => void
}): React.JSX.Element | null {
  const { query, filter } = React.useContext(CommandContext)
  const text = value ?? textOf(children).trim()

  if (query && !filter([text, ...keywords].join(" "), query)) return null

  return (
    <AutocompletePrimitive.Item
      data-slot="command-item"
      value={text}
      onClick={(event) => {
        onClick?.(event)
        onSelect?.(text)
      }}
      className={cn(
        "group/command-item relative flex cursor-default items-center gap-2 rounded-sm px-2 py-1.5 text-sm outline-hidden select-none in-data-[slot=dialog-content]:rounded-lg! data-disabled:pointer-events-none data-disabled:opacity-50 data-highlighted:bg-muted data-highlighted:text-foreground [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4 data-highlighted:*:[svg]:text-foreground",
        className
      )}
      {...props}
    >
      {children}
      <CheckIcon className="ml-auto opacity-0 group-has-data-[slot=command-shortcut]/command-item:hidden group-data-[checked=true]/command-item:opacity-100" />
    </AutocompletePrimitive.Item>
  )
}

function CommandShortcut({
  className,
  ...props
}: React.ComponentProps<"span">): React.JSX.Element {
  return (
    <span
      data-slot="command-shortcut"
      className={cn(
        "ml-auto text-xs tracking-widest text-muted-foreground group-data-highlighted/command-item:text-foreground",
        className
      )}
      {...props}
    />
  )
}

export {
  Command,
  CommandDialog,
  CommandInput,
  CommandList,
  CommandEmpty,
  CommandGroup,
  CommandItem,
  CommandShortcut,
  CommandSeparator,
}
