// The showcase's table of contents: every kit component with a page, grouped by family. The navigation, the search and
// the generator (its API reference reads each entry's `modules`) read it.

export type ShowcaseFamilyId =
  | "family-actions"
  | "family-form-inputs"
  | "family-selection"
  | "family-overlays"
  | "family-disclosure-navigation"
  | "family-feedback-status"
  | "family-data-display"
  | "family-media-content";

/** One component with a page: its folder of examples, its exported name, the kit modules it documents. */
export interface ShowcaseEntry {
  readonly slug: string;
  readonly name: string;
  readonly modules: readonly string[];
  readonly description: string;
}

export interface ShowcaseFamily {
  readonly id: ShowcaseFamilyId;
  readonly title: string;
  readonly components: readonly ShowcaseEntry[];
}

export const SHOWCASE_FAMILIES: readonly ShowcaseFamily[] = [
  {
    id: "family-actions",
    title: "Actions",
    components: [
      {
        slug: "button",
        name: "Button",
        modules: ["button"],
        description:
          "The primary action control: six variants, five sizes and four icon sizes, with built-in loading, disabled and invalid states.",
      },
      {
        slug: "button-group",
        name: "ButtonGroup",
        modules: ["button-group"],
        description: "Joins related buttons (and a text segment) into one segmented control, horizontally or vertically.",
      },
      {
        slug: "toggle",
        name: "Toggle",
        modules: ["toggle"],
        description: "A two-state button for an on/off option, such as a formatting mark.",
      },
      {
        slug: "toggle-group",
        name: "ToggleGroup",
        modules: ["toggle-group"],
        description: "A set of toggles where one or several can be pressed — a segmented picker when the spacing is zero.",
      },
      { slug: "kbd", name: "Kbd", modules: ["kbd"], description: "Renders a keyboard key or a shortcut chord." },
    ],
  },
  {
    id: "family-form-inputs",
    title: "Form inputs",
    components: [
      {
        slug: "field",
        name: "Field",
        modules: ["field"],
        description:
          "Lays out a label, its control, a hint and an error message — vertically or horizontally — and groups fields into a fieldset.",
      },
      {
        slug: "label",
        name: "Label",
        modules: ["label"],
        description: "The accessible caption of a form control, linked to it by htmlFor.",
      },
      {
        slug: "input",
        name: "Input",
        modules: ["input"],
        description: "A single-line text input in three sizes, with loading, disabled and invalid states.",
      },
      {
        slug: "input-group",
        name: "InputGroup",
        modules: ["input-group"],
        description: "An input with icons, text or buttons attached on either side.",
      },
      { slug: "textarea", name: "Textarea", modules: ["textarea"], description: "A multi-line text input in three sizes." },
      {
        slug: "password-input",
        name: "PasswordInput",
        modules: ["password-input"],
        description: "A password input with a show/hide toggle and a Caps Lock warning.",
      },
      {
        slug: "password-strength-meter",
        name: "PasswordStrengthMeter",
        modules: ["password-strength-meter"],
        description: "Shows how strong a password is, with a checklist of the rules it still misses.",
      },
      {
        slug: "input-otp",
        name: "InputOTP",
        modules: ["input-otp"],
        description: "Entry for a one-time code, one character per slot.",
      },
      {
        slug: "number-field",
        name: "NumberField",
        modules: ["number-field"],
        description: "A numeric input with increment and decrement buttons and a drag-to-scrub label.",
      },
      {
        slug: "phone-input",
        name: "PhoneInput",
        modules: ["phone-input"],
        description: "A phone number input with a searchable country picker, formatted as you type.",
      },
      {
        slug: "native-select",
        name: "NativeSelect",
        modules: ["native-select"],
        description: "The browser's own select, styled like the kit — best for long lists on touch devices.",
      },
      {
        slug: "autocomplete",
        name: "Autocomplete",
        modules: ["autocomplete"],
        description: "A free-text input that suggests matching values as you type.",
      },
      {
        slug: "color-picker",
        name: "ColorPicker",
        modules: ["color-picker"],
        description: "Picks a colour from an area, sliders, swatches or typed values in several formats.",
      },
      {
        slug: "rating",
        name: "Rating",
        modules: ["rating"],
        description: "Shows a score out of a number of stars, or lets the user pick one.",
      },
      {
        slug: "signature-pad",
        name: "SignaturePad",
        modules: ["signature-pad"],
        description: "A drawing surface for a handwritten signature, with undo, redo and clear.",
      },
      {
        slug: "file-upload",
        name: "useFileUpload",
        modules: ["hooks/use-file-upload"],
        description: "Picks and validates files (type, size, count) by drop or dialog; uploading is the caller's job.",
      },
    ],
  },
  {
    id: "family-selection",
    title: "Selection",
    components: [
      {
        slug: "checkbox",
        name: "Checkbox",
        modules: ["checkbox"],
        description: "A boolean choice, in three sizes, including the indeterminate (mixed) state.",
      },
      {
        slug: "radio-group",
        name: "RadioGroup",
        modules: ["radio-group"],
        description: "A single choice from a short list of options.",
      },
      { slug: "switch", name: "Switch", modules: ["switch"], description: "Turns a setting on or off immediately." },
      {
        slug: "slider",
        name: "Slider",
        modules: ["slider"],
        description: "Picks a number, or a range with two thumbs, by dragging along a track.",
      },
      { slug: "select", name: "Select", modules: ["select"], description: "Picks one or several values from a list in a popup." },
      {
        slug: "combobox",
        name: "Combobox",
        modules: ["combobox"],
        description: "A searchable select: type to filter the options, then pick one or several.",
      },
      {
        slug: "emoji-picker",
        name: "EmojiPicker",
        modules: ["emoji-picker"],
        description: "A searchable emoji grid with categories, recent picks and skin tones.",
      },
      {
        slug: "calendar",
        name: "Calendar",
        modules: ["calendar", "calendar-caption"],
        description: "A month grid for picking one day, several days or a range.",
      },
      {
        slug: "date-picker",
        name: "DatePicker",
        modules: ["date-picker"],
        description: "A trigger that opens a calendar to pick one day (yyyy-MM-dd).",
      },
      {
        slug: "multi-date-picker",
        name: "MultiDatePicker",
        modules: ["multi-date-picker"],
        description: "A trigger that opens a calendar to pick several days, up to a limit.",
      },
      {
        slug: "time-picker",
        name: "TimePicker",
        modules: ["time-picker"],
        description: "Picks a time of day from hour, minute and period columns, or by typing.",
      },
      {
        slug: "date-selector",
        name: "DateSelector",
        modules: ["date-selector"],
        description: "Picks a day, month, quarter, half-year or year — or a range of them — as a filter value.",
      },
      {
        slug: "cascader",
        name: "Cascader",
        modules: [
          "components/cascader/cascader",
          "components/cascader/cascader-columns",
          "components/cascader/cascader-context",
          "components/cascader/cascader-footer",
          "components/cascader/cascader-item",
          "components/cascader/cascader-nav",
          "components/cascader/cascader-types",
          "components/cascader/cascader-virtual",
        ],
        description: "Picks a value from a hierarchy, one column per level, with search and async loading.",
      },
    ],
  },
  {
    id: "family-overlays",
    title: "Overlays",
    components: [
      {
        slug: "dialog",
        name: "Dialog",
        modules: ["dialog"],
        description: "A modal window for a focused task; it traps focus until closed.",
      },
      {
        slug: "alert-dialog",
        name: "AlertDialog",
        modules: ["alert-dialog"],
        description: "A modal that asks for an explicit confirmation before a consequential action.",
      },
      { slug: "sheet", name: "Sheet", modules: ["sheet"], description: "A panel that slides in from an edge of the screen." },
      {
        slug: "drawer",
        name: "Drawer",
        modules: ["drawer"],
        description: "A bottom panel that can be swiped away — the touch-friendly sheet.",
      },
      { slug: "popover", name: "Popover", modules: ["popover"], description: "Rich, interactive content anchored to a trigger." },
      {
        slug: "hover-card",
        name: "HoverCard",
        modules: ["hover-card"],
        description: "A preview card shown while hovering or focusing a link.",
      },
      { slug: "tooltip", name: "Tooltip", modules: ["tooltip"], description: "A short text label shown on hover or focus." },
      {
        slug: "dropdown-menu",
        name: "DropdownMenu",
        modules: ["dropdown-menu"],
        description: "A menu of actions, checkboxes, radio items and submenus opened from a button.",
      },
      {
        slug: "context-menu",
        name: "ContextMenu",
        modules: ["context-menu"],
        description: "The same menu, opened by right-clicking (or long-pressing) an area.",
      },
      {
        slug: "command",
        name: "Command",
        modules: ["command"],
        description: "A searchable list of commands, navigable with the keyboard.",
      },
    ],
  },
  {
    id: "family-disclosure-navigation",
    title: "Disclosure & navigation",
    components: [
      {
        slug: "accordion",
        name: "Accordion",
        modules: ["accordion", "accordion-context", "accordion-parts"],
        description: "Stacked sections that expand and collapse one at a time or together.",
      },
      {
        slug: "collapsible",
        name: "Collapsible",
        modules: ["collapsible"],
        description: "Shows and hides one region behind a trigger.",
      },
      {
        slug: "tabs",
        name: "Tabs",
        modules: ["tabs"],
        description: "Switches between panels of related content, in a filled or an underline style.",
      },
      {
        slug: "breadcrumb",
        name: "Breadcrumb",
        modules: ["breadcrumb"],
        description: "Shows where the page sits in the hierarchy, with collapsible middle levels.",
      },
      { slug: "pagination", name: "Pagination", modules: ["pagination"], description: "Moves between the pages of a long list." },
      {
        slug: "stepper",
        name: "Stepper",
        modules: ["stepper"],
        description: "Shows progress through a multi-step flow; the parent decides which step is active.",
      },
      {
        slug: "tree",
        name: "Tree",
        modules: ["tree", "tree-branch"],
        description: "A hierarchical, keyboard-navigable list of expandable folders and leaves.",
      },
      {
        slug: "scroll-area",
        name: "ScrollArea",
        modules: ["scroll-area"],
        description: "A scroll container with a themed, overlay scrollbar.",
      },
      {
        slug: "navigation-menu",
        name: "NavigationMenu",
        modules: ["navigation-menu"],
        description: "A site navigation bar with dropdown panels of links.",
      },
      {
        slug: "menubar",
        name: "Menubar",
        modules: ["menubar"],
        description: "A desktop-style row of menus (File, Edit, View…).",
      },
      {
        slug: "scrollspy",
        name: "Scrollspy",
        modules: ["scrollspy"],
        description: "Highlights the navigation link of the section currently in view.",
      },
      {
        slug: "timeline",
        name: "Timeline",
        modules: ["timeline"],
        description: "A vertical or horizontal sequence of dated events with indicators.",
      },
      {
        slug: "questionnaire",
        name: "Questionnaire",
        modules: ["questionnaire"],
        description: "A one-question-at-a-time flow with progress, skipping and a final submit.",
      },
      {
        slug: "sidebar",
        name: "Sidebar",
        modules: ["sidebar", "sidebar-context", "sidebar-parts", "sidebar-progress"],
        description: "The collapsible app navigation panel, shown here in a bounded frame.",
      },
      {
        slug: "resizable",
        name: "Resizable",
        modules: ["resizable"],
        description: "Panels the user can resize by dragging the handle between them.",
      },
    ],
  },
  {
    id: "family-feedback-status",
    title: "Feedback & status",
    components: [
      {
        slug: "alert",
        name: "Alert",
        modules: ["alert"],
        description: "An inline message about the page or the current task, in five tones.",
      },
      {
        slug: "toast",
        name: "Toast",
        modules: ["toast"],
        description: "A transient notification that stacks in a corner of the screen.",
      },
      {
        slug: "progress",
        name: "Progress",
        modules: ["progress"],
        description: "Shows how far a task has advanced, as a bar with an optional label and value.",
      },
      {
        slug: "spinner",
        name: "Spinner",
        modules: ["spinner"],
        description: "An indeterminate busy indicator for small, unpredictable waits.",
      },
      {
        slug: "skeleton",
        name: "Skeleton",
        modules: ["skeleton"],
        description: "Placeholder bones that hold a layout's shape while it loads.",
      },
      {
        slug: "empty",
        name: "Empty",
        modules: ["empty"],
        description: "The empty state of a list or a page, with a call to action.",
      },
      { slug: "badge", name: "Badge", modules: ["badge"], description: "A small label for a count, a status or a category." },
      {
        slug: "status-badge",
        name: "StatusBadge",
        modules: ["status-badge"],
        description: "A badge coloured by a semantic tone (success, warning, danger…) rather than a raw variant.",
      },
      {
        slug: "trace",
        name: "Trace",
        modules: ["trace"],
        description: "A step-by-step log of a running process, each step collapsible to its detail.",
      },
    ],
  },
  {
    id: "family-data-display",
    title: "Data display",
    components: [
      { slug: "card", name: "Card", modules: ["card"], description: "A surface that groups a header, content and footer." },
      {
        slug: "stat-card",
        name: "StatCard",
        modules: ["stat-card"],
        description: "A metric tile: a label, a value, a hint and an icon.",
      },
      {
        slug: "kpi-stat-card",
        name: "KpiStatCard",
        modules: ["kpi-stat-card"],
        description: "A KPI tile with its change against the previous period, and a loading state.",
      },
      {
        slug: "table",
        name: "Table",
        modules: ["table"],
        description: "The semantic table primitives: header, body, footer and caption.",
      },
      {
        slug: "data-table",
        name: "DataTable",
        modules: ["components/data-table/data-table"],
        description:
          "The records table: search, filters, sorting, paging, row and bulk actions, export, column controls, tree and detail rows, editing and virtual scrolling.",
      },
      {
        slug: "icon-tile",
        name: "IconTile",
        modules: ["icon-tile"],
        description: "A tinted square that frames an icon, in nine tones and three sizes.",
      },
      {
        slug: "relative-time",
        name: "RelativeTime",
        modules: ["relative-time"],
        description: "A time shown relative to now (“5 minutes ago”), kept up to date.",
      },
      {
        slug: "separator",
        name: "Separator",
        modules: ["separator"],
        description: "A thin rule between groups of content, horizontal or vertical.",
      },
      {
        slug: "item",
        name: "Item",
        modules: ["item"],
        description: "A list row with media, a title, a description and actions.",
      },
      {
        slug: "frame",
        name: "Frame",
        modules: ["frame"],
        description: "A framed panel that groups related content, with a header and a footer.",
      },
      {
        slug: "icon-stack",
        name: "IconStack",
        modules: ["icon-stack"],
        description: "Overlaps several icons or avatars into one compact stack.",
      },
      {
        slug: "file-type",
        name: "FileType",
        modules: ["file-type"],
        description: "A file icon labelled with its type (PDF, XLSX…), coloured by category.",
      },
      {
        slug: "chart",
        name: "ChartContainer",
        modules: ["chart"],
        description: "Recharts charts themed with the kit's chart tokens, with tooltips and legends.",
      },
      {
        slug: "marker",
        name: "Marker",
        modules: ["marker"],
        description: "A small pointer that marks a position — a step, a value or a point on a chart.",
      },
      {
        slug: "gantt",
        name: "Gantt",
        modules: [
          "components/gantt/gantt",
          "components/gantt/gantt-types",
          "components/gantt/gantt-view",
          "components/gantt/gantt-nav",
          "components/gantt/gantt-lib",
          "components/gantt/gantt-i18n",
        ],
        description: "A timeline of tasks as bars, with dependencies, drag-to-reschedule and zoom levels.",
      },
      {
        slug: "event-calendar",
        name: "EventCalendar",
        modules: [
          "components/event-calendar/event-calendar",
          "components/event-calendar/event-calendar-types",
          "components/event-calendar/event-calendar-content",
          "components/event-calendar/event-calendar-event",
          "components/event-calendar/event-calendar-nav",
          "components/event-calendar/event-calendar-lib",
          "components/event-calendar/event-calendar-i18n",
        ],
        description: "A month, week, day, agenda and resource calendar of events, with drag-to-move.",
      },
      {
        slug: "spreadsheet",
        name: "Spreadsheet",
        modules: ["components/spreadsheet/spreadsheet"],
        description: "A grid of cells: range selection, copy and paste, a fill handle and in-place editing.",
      },
      {
        slug: "filters",
        name: "Filters",
        modules: [
          "components/filters/filters",
          "components/filters/filters-types",
          "components/filters/filters-query",
          "components/filters/filters-operators",
          "components/filters/filters-date",
        ],
        description: "A filter bar: add conditions per field with operators, dates and grouping, and serialise them to a query.",
      },
      {
        slug: "sortable",
        name: "Sortable",
        modules: ["sortable"],
        description: "A list the user reorders by dragging or with the keyboard.",
      },
      {
        slug: "kanban",
        name: "Kanban",
        modules: ["kanban"],
        description: "Columns of cards the user moves between columns by dragging or with the keyboard.",
      },
    ],
  },
  {
    id: "family-media-content",
    title: "Media & content",
    components: [
      {
        slug: "avatar",
        name: "Avatar",
        modules: ["avatar"],
        description: "A person's image with an initials fallback, a status badge and stacked groups.",
      },
      {
        slug: "user-avatar",
        name: "UserAvatar",
        modules: ["user-avatar"],
        description: "A user's photo (responsive renditions) or their initials.",
      },
      {
        slug: "entity-avatar",
        name: "EntityAvatar",
        modules: ["entity-avatar"],
        description: "A tenant's or product's logo, or a monogram tinted from its name.",
      },
      {
        slug: "aspect-ratio",
        name: "AspectRatio",
        modules: ["aspect-ratio"],
        description: "Keeps its content at a fixed width-to-height ratio.",
      },
      {
        slug: "cover-image",
        name: "CoverImage",
        modules: ["cover-image"],
        description: "A responsive image at a fixed ratio, with a loading shimmer and a fallback.",
      },
      {
        slug: "carousel",
        name: "Carousel",
        modules: ["carousel"],
        description: "A horizontally or vertically scrolling strip of slides with arrows.",
      },
      {
        slug: "image-carousel",
        name: "ImageCarousel",
        modules: ["image-carousel"],
        description: "A ready-made photo carousel with arrows and dot navigation.",
      },
      {
        slug: "image-resizer",
        name: "ImageResizer",
        modules: ["image-resizer"],
        description: "An image resized by dragging its corner and edge handles, or with the arrow keys.",
      },
      {
        slug: "attachment",
        name: "Attachment",
        modules: ["attachment"],
        description: "A file chip with its upload state (uploading, processing, error, done) and actions.",
      },
      { slug: "bubble", name: "Bubble", modules: ["bubble"], description: "A chat bubble, with variants and reactions." },
      {
        slug: "message",
        name: "Message",
        modules: ["message"],
        description: "A chat message: avatar, header, content and footer, aligned to either side.",
      },
      {
        slug: "code-block",
        name: "CodeBlock",
        modules: ["components/code-block/code-block"],
        description: "Syntax-highlighted code with line numbers, wrapping, copy and download.",
      },
      {
        slug: "rich-text-editor",
        name: "RichTextEditor",
        modules: ["rich-text-editor"],
        description:
          "A toolbar rich-text editor (editorcn on Tiptap) limited to what a broadcast may hold: headings, marks, https links, lists, tables, code and one button.",
      },
      {
        slug: "rich-text-view",
        name: "RichTextView",
        modules: ["rich-text-view"],
        description:
          "Draws a stored rich-text document: tables scroll sideways, code blocks copy, a button shows its real domain.",
      },
      {
        slug: "diagram",
        name: "Diagram",
        modules: ["diagram"],
        description:
          "Draws a Mermaid-syntax diagram (flowchart, sequence, ER…) themed from the design tokens, with an accessible title and summary.",
      },
      { slug: "qr-code", name: "QrCode", modules: ["qr-code"], description: "Renders a value as a scannable QR code." },
      {
        slug: "pdf-viewer",
        name: "PdfViewer",
        modules: ["pdf-viewer"],
        description: "Shows a PDF from a signed URL or a picked file, drawn by the browser's own PDF engine.",
      },
      {
        slug: "message-scroller",
        name: "MessageScroller",
        modules: ["message-scroller"],
        description: "A chat transcript that keeps the newest message in view as messages arrive.",
      },
    ],
  },
];

/** Kit component modules that deliberately have no page, each with why. */
export const NOT_SHOWN_MODULES: readonly { readonly module: string; readonly reason: string }[] = [
  ...["analytics-panel", "ranked-bar-list", "share-bar", "time-series-chart", "time-series-chart.client-only"].map(
    (module: string): { readonly module: string; readonly reason: string } => ({ module, reason: "Analytics composition." }),
  ),
  ...[
    "breadcrumb-context",
    "breadcrumb-trail",
    "chart-marks",
    "chart.client-only",
    "collection-shared",
    "color-picker-context",
    "color-picker-controls",
    "color-picker-fields",
    "color-picker-parts",
    "color-picker-swatches",
    "combobox-context",
    "combobox-parts",
    "command-primitive",
    "emoji-picker-context",
    "emoji-picker-list",
    "emoji-picker-state",
    "floating-label-frame",
    "select-context",
    "select-parts",
    "skeleton-patterns",
    "skeleton-region",
    "dialog-skeleton",
  ].map((module: string): { readonly module: string; readonly reason: string } => ({
    module,
    reason: "A part of another component, documented with it.",
  })),
  ...[
    "form-shell",
    "layout-transition",
    "lazy-motion",
    "list-pager",
    "scroll-to-top",
    "theme-provider",
    "ui-kit-labels-provider",
    "image-cropper",
  ].map((module: string): { readonly module: string; readonly reason: string } => ({
    module,
    reason: "App-level piece or specialised editor, with no standalone example.",
  })),
  ...["auth-layout", "brand-mark", "password-field", "provider-buttons", "provider-logo", "theme-toggle-button"].map(
    (module: string): { readonly module: string; readonly reason: string } => ({
      module,
      reason: "A piece of the sign-in screens, shown on the apps' /auth pages.",
    }),
  ),
];

/** One component in catalog order, with the family it belongs to. */
export interface ShowcaseCatalogItem {
  readonly entry: ShowcaseEntry;
  readonly family: ShowcaseFamily;
}

/** Every component in catalog order (family by family): the showcase's navigation follows it. */
export const SHOWCASE_CATALOG_ORDER: readonly ShowcaseCatalogItem[] = SHOWCASE_FAMILIES.flatMap(
  (family: ShowcaseFamily): ShowcaseCatalogItem[] =>
    family.components.map((entry: ShowcaseEntry): ShowcaseCatalogItem => ({ entry, family })),
);

const ITEMS_BY_SLUG: ReadonlyMap<string, ShowcaseCatalogItem> = new Map<string, ShowcaseCatalogItem>(
  SHOWCASE_CATALOG_ORDER.map((item: ShowcaseCatalogItem): [string, ShowcaseCatalogItem] => [item.entry.slug, item]),
);

/** The component whose page is `/components/<slug>`, or `undefined` for a slug the showcase does not have. */
export function showcaseItemBySlug(slug: string): ShowcaseCatalogItem | undefined {
  return ITEMS_BY_SLUG.get(slug);
}

/** The title of a family's pages: its component's name, or the slug of one with no documentation. */
export function showcaseTitleOf(slug: string): string {
  return showcaseItemBySlug(slug)?.entry.name ?? slug;
}

/** The components before and after one in catalog order (`undefined` at either end). */
export function showcaseNeighbours(slug: string): {
  readonly previous: ShowcaseCatalogItem | undefined;
  readonly next: ShowcaseCatalogItem | undefined;
} {
  const index = SHOWCASE_CATALOG_ORDER.findIndex((item: ShowcaseCatalogItem): boolean => item.entry.slug === slug);
  // `.at(-1)` would wrap to the last item, so the first component has no previous one.
  const previous = index > 0 ? SHOWCASE_CATALOG_ORDER.at(index - 1) : undefined;
  return { previous, next: SHOWCASE_CATALOG_ORDER.at(index + 1) };
}
