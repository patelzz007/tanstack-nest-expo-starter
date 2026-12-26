import * as React from "react"
import type { CSSProperties, ReactNode } from "react"
import {
  createContext,
  useCallback,
  useContext,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react"
import { mergeProps } from "@base-ui/react/merge-props"
import { useRender } from "@base-ui/react/use-render"
import type {
  CollisionDetection,
  DragCancelEvent,
  DragEndEvent,
  DragOverEvent,
  DragStartEvent,
  DropAnimation,
  Modifiers,
  UniqueIdentifier,
} from "@dnd-kit/core"
import {
  closestCenter,
  defaultDropAnimationSideEffects,
  DndContext,
  DragOverlay,
  getFirstCollision,
  KeyboardSensor,
  MeasuringStrategy,
  MouseSensor,
  pointerWithin,
  rectIntersection,
  TouchSensor,
  useSensor,
  useSensors,
  type DraggableAttributes,
  type DraggableSyntheticListeners,
} from "@dnd-kit/core"
import {
  arrayMove,
  defaultAnimateLayoutChanges,
  rectSortingStrategy,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
  type AnimateLayoutChanges,
} from "@dnd-kit/sortable"
import { CSS } from "@dnd-kit/utilities"
import { createPortal } from "react-dom"

import { cn } from "cn"

// `process` for the type checker only: a Vite app has no Node types, and
// every bundler (Vite in dev and build, Next, webpack) replaces
// process.env.NODE_ENV before a browser runs it.
declare const process: { env: { NODE_ENV?: string } }

type KanbanKind = "item" | "column"

/** Where a droppable id sits: a column itself, or one of its items. */
interface KanbanSpot<T> {
  container: string
  items: T[]
  /** The item's position, or the column's length when the id is the column. */
  index: number
}

/** Finds the column holding the item with this id. */
function locateItem<T>(
  value: Record<string, T[]>,
  id: UniqueIdentifier,
  getItemValue: (item: T) => string
): KanbanSpot<T> | undefined {
  for (const [container, items] of Object.entries(value)) {
    const index = items.findIndex((item) => getItemValue(item) === id)
    if (index !== -1) return { container, items, index }
  }
  return undefined
}

/** Like locateItem, but a column id resolves to the end of that column first. */
function locate<T>(
  value: Record<string, T[]>,
  id: UniqueIdentifier,
  getItemValue: (item: T) => string
): KanbanSpot<T> | undefined {
  const column = Object.entries(value).find(([key]) => key === id)
  if (!column) return locateItem(value, id, getItemValue)
  const [container, items] = column
  return { container, items, index: items.length }
}

// The parts only need each column's item ids, so the context carries no items
// and needs no item type.
interface KanbanContextProps {
  getColumnItemIds: (column: string) => string[] | undefined
  columnIds: string[]
  activeId: UniqueIdentifier | null
  /** What is being dragged, if anything. */
  activeKind: KanbanKind | null
  modifiers?: Modifiers
}

const KanbanContext = createContext<KanbanContextProps>({
  getColumnItemIds: () => undefined,
  columnIds: [],
  activeId: null,
  activeKind: null,
  modifiers: undefined,
})

const ColumnContext = createContext<{
  attributes?: DraggableAttributes
  listeners: DraggableSyntheticListeners | undefined
  isDragging?: boolean
  disabled?: boolean
}>({
  listeners: undefined,
  isDragging: false,
  disabled: false,
})

const ItemContext = createContext<{
  listeners: DraggableSyntheticListeners | undefined
  isDragging?: boolean
  disabled?: boolean
}>({
  listeners: undefined,
  isDragging: false,
  disabled: false,
})

const IsOverlayContext = createContext(false)

const animateLayoutChanges: AnimateLayoutChanges = (args) =>
  defaultAnimateLayoutChanges({ ...args, wasDragging: true })

const dropAnimationConfig: DropAnimation = {
  sideEffects: defaultDropAnimationSideEffects({
    styles: {
      active: {
        opacity: "0.4",
      },
    },
  }),
}

/**
 * Client-mount gate for the `createPortal` call in KanbanOverlay, which needs
 * `document.body` and so must not run on the server or during hydration.
 *
 * A never-notifying subscription makes `useSyncExternalStore` return the server
 * snapshot (`false`) while rendering on the server and while hydrating, then the
 * client snapshot (`true`) once mounted - the same gate the previous
 * `useLayoutEffect(() => setMounted(true), [])` provided, minus the extra render
 * pass that `react-hooks/set-state-in-effect` flags. All three functions are
 * module-scoped so their identities stay stable; an inline `getSnapshot` is the
 * classic cause of an infinite re-subscribe loop.
 */
const subscribeToNothing = (): (() => void) => () => {}
const getIsMounted = (): boolean => true
const getIsMountedOnServer = (): boolean => false

const MOUSE_SENSOR_OPTIONS = { activationConstraint: { distance: 10 } }
const TOUCH_SENSOR_OPTIONS = {
  activationConstraint: { delay: 250, tolerance: 5 },
}
const KEYBOARD_SENSOR_OPTIONS = {
  coordinateGetter: sortableKeyboardCoordinates,
}
const MEASURING_CONFIG = {
  droppable: { strategy: MeasuringStrategy.Always },
}

export interface KanbanMoveEvent {
  event: DragEndEvent
  activeContainer: string
  activeIndex: number
  overContainer: string
  overIndex: number
}

export interface KanbanCommitMeta<T> {
  kind: KanbanKind
  event: DragEndEvent
  activeContainer: string
  activeIndex: number
  overContainer: string
  overIndex: number
  previousValue: Record<string, T[]>
}

export interface KanbanRootProps<T> extends Omit<
  useRender.ComponentProps<"div">,
  "children" | "onDragStart" | "onDragEnd"
> {
  value: Record<string, T[]>
  onValueChange: (value: Record<string, T[]>) => void
  getItemValue: (item: T) => string
  children: ReactNode
  onMove?: (event: KanbanMoveEvent) => void
  onValueCommit?: (
    value: Record<string, T[]>,
    meta: KanbanCommitMeta<T>
  ) => void
  restoreOnCancel?: boolean
  onDragStart?: (event: DragStartEvent) => void
  onDragEnd?: (event: DragEndEvent) => void
  onDragCancel?: (event: DragCancelEvent) => void
  accessibility?: React.ComponentProps<typeof DndContext>["accessibility"]
  modifiers?: Modifiers
}

function Kanban<T>({
  value,
  onValueChange,
  getItemValue,
  children,
  className,
  render,
  onMove,
  onValueCommit,
  restoreOnCancel = false,
  onDragStart,
  onDragEnd,
  onDragCancel,
  accessibility,
  modifiers,
  ...props
}: KanbanRootProps<T>): React.JSX.Element {
  const columns = value
  const setColumns = onValueChange
  const [activeId, setActiveId] = useState<UniqueIdentifier | null>(null)

  // Always-current mirrors so the drag handlers can read fresh values without
  // widening their dependency arrays (keeps handler identity stable). The
  // handlers only fire after commit, so syncing the mirrors in an effect is
  // safe. Assigning to a ref during render breaks under concurrent rendering.
  const valueRef = useRef(value)
  const getItemValueRef = useRef(getItemValue)
  useLayoutEffect(() => {
    valueRef.current = value
    getItemValueRef.current = getItemValue
  })
  const dragOriginRef = useRef<{
    value: Record<string, T[]>
    container: string | undefined
    index: number
  } | null>(null)

  const sensors = useSensors(
    useSensor(MouseSensor, MOUSE_SENSOR_OPTIONS),
    useSensor(TouchSensor, TOUCH_SENSOR_OPTIONS),
    useSensor(KeyboardSensor, KEYBOARD_SENSOR_OPTIONS)
  )

  const columnIds = useMemo(() => {
    const keys = Object.keys(columns)
    if (process.env.NODE_ENV !== "production") {
      const seen = new Set<string>()
      for (const items of Object.values(columns)) {
        for (const item of items) {
          const itemId = getItemValue(item)
          if (seen.has(itemId)) {
            console.warn(
              `[Kanban] Duplicate item id "${itemId}". Item ids must be unique across all columns, or drag and drop will misbehave.`
            )
            break
          }
          seen.add(itemId)
        }
      }
    }
    return keys
  }, [columns, getItemValue])

  const isColumn = useCallback(
    (id: UniqueIdentifier) => columnIds.some((key) => key === id),
    [columnIds]
  )

  // The droppable under the pointer, not the one the dragged rect overlaps
  // most: in the gap between columns that overlap flips with every live-preview
  // move, and each flip re-runs dragOver until React bails out.
  const lastOverIdRef = useRef<UniqueIdentifier | null>(null)
  const collisionDetection = useCallback<CollisionDetection>(
    (args) => {
      if (isColumn(args.active.id)) {
        return closestCenter({
          ...args,
          droppableContainers: args.droppableContainers.filter((container) =>
            isColumn(container.id)
          ),
        })
      }

      // Keyboard drags carry no pointer.
      if (!args.pointerCoordinates) return rectIntersection(args)

      let overId = getFirstCollision(pointerWithin(args), "id")
      if (overId != null) {
        // Over a column's empty space: resolve to its closest item, if any.
        const column = Object.entries(columns).find(([key]) => key === overId)
        if (column) {
          const [, columnItems] = column
          const itemIds = new Set<UniqueIdentifier>(columnItems.map(getItemValue))
          const closest = closestCenter({
            ...args,
            droppableContainers: args.droppableContainers.filter((container) =>
              itemIds.has(container.id)
            ),
          }).at(0)
          overId = closest?.id ?? overId
        }
        lastOverIdRef.current = overId
        return [{ id: overId }]
      }

      // Between droppables: hold the last target so the preview stays put.
      return lastOverIdRef.current != null
        ? [{ id: lastOverIdRef.current }]
        : rectIntersection(args)
    },
    [columns, getItemValue, isColumn]
  )

  /** Reports where a dragged item ended up, if that is not where it started. */
  const commitItem = useCallback(
    (finalValue: Record<string, T[]>, event: DragEndEvent): void => {
      if (!onValueCommit) return
      const origin = dragOriginRef.current
      if (!origin) return

      const found = locateItem(
        finalValue,
        event.active.id,
        getItemValueRef.current
      )
      if (!found) return
      const { container: overContainer, index: overIndex } = found
      if (overContainer === origin.container && overIndex === origin.index) {
        return
      }
      onValueCommit(finalValue, {
        kind: "item",
        event,
        activeContainer: origin.container ?? overContainer,
        activeIndex: origin.index,
        overContainer,
        overIndex,
        previousValue: origin.value,
      })
    },
    [onValueCommit]
  )

  /** Reports a column's new position, if it is not the one it started in. */
  const commitColumn = useCallback(
    (
      finalValue: Record<string, T[]>,
      event: DragEndEvent,
      overId: UniqueIdentifier
    ): void => {
      if (!onValueCommit) return
      const origin = dragOriginRef.current
      if (!origin) return

      const id = event.active.id
      const overIndex = Object.keys(finalValue).findIndex((key) => key === id)
      if (overIndex === origin.index) return
      onValueCommit(finalValue, {
        kind: "column",
        event,
        activeContainer: String(id),
        activeIndex: origin.index,
        overContainer: String(overId),
        overIndex,
        previousValue: origin.value,
      })
    },
    [onValueCommit]
  )

  const handleDragStart = useCallback(
    (event: DragStartEvent) => {
      lastOverIdRef.current = null
      setActiveId(event.active.id)
      onDragStart?.(event)

      if (onValueCommit || restoreOnCancel) {
        const snapshot = valueRef.current
        const id = event.active.id
        const keys = Object.keys(snapshot)
        const column = keys.find((key) => key === id)
        if (column !== undefined) {
          dragOriginRef.current = {
            value: snapshot,
            container: column,
            index: keys.indexOf(column),
          }
        } else {
          const found = locateItem(snapshot, id, getItemValueRef.current)
          dragOriginRef.current = {
            value: snapshot,
            container: found?.container,
            index: found?.index ?? -1,
          }
        }
      }
    },
    [onDragStart, onValueCommit, restoreOnCancel]
  )

  const handleDragOver = useCallback(
    (event: DragOverEvent) => {
      if (onMove) {
        return
      }

      const { active, over } = event
      if (!over) return

      if (isColumn(active.id)) return

      const from = locate(columns, active.id, getItemValue)
      const to = locate(columns, over.id, getItemValue)

      if (!from || !to) {
        return
      }

      if (from.container !== to.container) {
        const newActiveItems = [...from.items]
        const newOverItems = [...to.items]
        const moved = newActiveItems.splice(from.index, 1)
        newOverItems.splice(to.index, 0, ...moved)

        setColumns({
          ...columns,
          [from.container]: newActiveItems,
          [to.container]: newOverItems,
        })
      } else {
        const overIndex = from.items.findIndex(
          (item: T) => getItemValue(item) === over.id
        )

        // -1 means the pointer is on the column itself, which is not a new place.
        if (overIndex !== -1 && from.index !== overIndex) {
          setColumns({
            ...columns,
            [from.container]: arrayMove(from.items, from.index, overIndex),
          })
        }
      }
    },
    [getItemValue, isColumn, setColumns, columns, onMove]
  )

  const handleDragCancel = useCallback(
    (event: DragCancelEvent) => {
      const origin = dragOriginRef.current

      if (restoreOnCancel && origin && !onMove) {
        // Escape/cancel: undo the live-preview reshuffle applied during dragOver.
        setColumns(origin.value)
      } else if (onValueCommit && origin && !onMove) {
        // No restore requested: the live preview stays visible, so commit it.
        commitItem(valueRef.current, event)
      }

      dragOriginRef.current = null
      lastOverIdRef.current = null
      setActiveId(null)
      onDragCancel?.(event)
    },
    [
      restoreOnCancel,
      onMove,
      onValueCommit,
      setColumns,
      onDragCancel,
      commitItem,
    ]
  )

  const handleDragEnd = useCallback(
    (event: DragEndEvent) => {
      const { active, over } = event
      lastOverIdRef.current = null
      setActiveId(null)
      onDragEnd?.(event)

      if (!over) {
        // Released over nothing. In default mode the live preview during
        // dragOver may have already moved the item, so commit the current value.
        commitItem(valueRef.current, event)
        dragOriginRef.current = null
        return
      }

      // Handle item move callback
      if (onMove && !isColumn(active.id)) {
        const from = locate(columns, active.id, getItemValue)
        const to = locate(columns, over.id, getItemValue)

        if (from && to) {
          onMove({
            event,
            activeContainer: from.container,
            activeIndex: from.index,
            overContainer: to.container,
            overIndex: to.index,
          })
        }
        // In onMove mode the consumer owns applying the item move, so do not
        // fire onValueCommit for item moves; column reorders still commit below.
        dragOriginRef.current = null
        return
      }

      // Handle column reordering. Collision detection only offers columns to a
      // dragged column, so `over` is one.
      if (isColumn(active.id)) {
        const activeIndex = columnIds.findIndex((key) => key === active.id)
        const overIndex = columnIds.findIndex((key) => key === over.id)
        // -1: the value dropped the column during the drag, so nothing moves.
        if (activeIndex !== -1 && activeIndex !== overIndex) {
          const newColumns = Object.fromEntries(
            arrayMove(Object.entries(columns), activeIndex, overIndex)
          )
          setColumns(newColumns)
          commitColumn(newColumns, event, over.id)
        }
        dragOriginRef.current = null
        return
      }

      const from = locate(columns, active.id, getItemValue)
      const to = locate(columns, over.id, getItemValue)

      // Handle item reordering within the same column
      if (from && to && from.container === to.container) {
        const overIndex = from.items.findIndex(
          (item: T) => getItemValue(item) === over.id
        )

        // -1 means the pointer is on the column itself, which is not a new place.
        if (overIndex !== -1 && from.index !== overIndex) {
          const newColumns = {
            ...columns,
            [from.container]: arrayMove(from.items, from.index, overIndex),
          }
          setColumns(newColumns)
          commitItem(newColumns, event)
        } else {
          // Cross-column moves are applied during dragOver, so the current
          // value is already final.
          commitItem(columns, event)
        }
      } else {
        commitItem(columns, event)
      }
      dragOriginRef.current = null
    },
    [
      columnIds,
      columns,
      getItemValue,
      isColumn,
      setColumns,
      onMove,
      onDragEnd,
      commitItem,
      commitColumn,
    ]
  )

  const getColumnItemIds = useCallback(
    (column: string) => columns[column]?.map(getItemValue),
    [columns, getItemValue]
  )

  const activeKind: KanbanKind | null = activeId
    ? isColumn(activeId)
      ? "column"
      : "item"
    : null

  const contextValue = useMemo(
    () => ({
      getColumnItemIds,
      columnIds,
      activeId,
      activeKind,
      modifiers,
    }),
    [getColumnItemIds, columnIds, activeId, activeKind, modifiers]
  )

  const defaultProps = {
    "data-slot": "kanban",
    "data-dragging": activeId !== null,
    className: cn(activeId !== null && "cursor-grabbing!", className),
    children,
  }

  return (
    <KanbanContext.Provider value={contextValue}>
      <DndContext
        id={useId()}
        sensors={sensors}
        modifiers={modifiers}
        accessibility={accessibility}
        measuring={MEASURING_CONFIG}
        collisionDetection={collisionDetection}
        onDragStart={handleDragStart}
        onDragOver={handleDragOver}
        onDragEnd={handleDragEnd}
        onDragCancel={handleDragCancel}
      >
        {useRender({
          defaultTagName: "div",
          render,
          props: mergeProps<"div">(defaultProps, props),
        })}
      </DndContext>
    </KanbanContext.Provider>
  )
}

export type KanbanBoardProps = useRender.ComponentProps<"div">

function KanbanBoard({ className, render, ...props }: KanbanBoardProps): React.JSX.Element {
  const { columnIds } = useContext(KanbanContext)

  const defaultProps = {
    "data-slot": "kanban-board",
    className: cn("grid auto-rows-fr gap-4 sm:grid-cols-3", className),
    children: props.children,
  }

  return (
    <SortableContext items={columnIds} strategy={rectSortingStrategy}>
      {useRender({
        defaultTagName: "div",
        render,
        props: mergeProps<"div">(defaultProps, props),
      })}
    </SortableContext>
  )
}

export interface KanbanColumnProps extends useRender.ComponentProps<"div"> {
  value: string
  disabled?: boolean
}

function KanbanColumn({
  value,
  className,
  render,
  disabled,
  ...props
}: KanbanColumnProps): React.JSX.Element {
  const isOverlay = useContext(IsOverlayContext)

  const {
    setNodeRef,
    transform,
    transition,
    attributes,
    listeners,
    isDragging: isSortableDragging,
  } = useSortable({
    id: value,
    disabled: disabled || isOverlay,
    animateLayoutChanges,
  })

  // Hooks must run unconditionally; the derived value below is used only in the non-overlay branch.
  const { activeKind } = useContext(KanbanContext)
  const isColumnDragging = activeKind === "column"

  const style: CSSProperties = {
    transition,
    transform: CSS.Transform.toString(transform),
  }

  const defaultProps = isOverlay
    ? {
        "data-slot": "kanban-column",
        "data-value": value,
        "data-dragging": true,
        className: cn("group/kanban-column flex flex-col", className),
        children: props.children,
      }
    : {
        "data-slot": "kanban-column",
        "data-value": value,
        "data-dragging": isSortableDragging,
        "data-disabled": disabled,
        ref: setNodeRef,
        style,
        className: cn(
          "group/kanban-column flex flex-col",
          isSortableDragging && "z-50 opacity-50",
          disabled && "opacity-50",
          className
        ),
        children: props.children,
      }

  return (
    <ColumnContext.Provider
      value={
        isOverlay
          ? {
              listeners: undefined,
              isDragging: true,
              disabled: false,
            }
          : { attributes, listeners, isDragging: isColumnDragging, disabled }
      }
    >
      {useRender({
        defaultTagName: "div",
        render,
        props: mergeProps<"div">(defaultProps, props),
      })}
    </ColumnContext.Provider>
  )
}

export interface KanbanColumnHandleProps extends useRender.ComponentProps<"div"> {
  cursor?: boolean
}

function KanbanColumnHandle({
  className,
  render,
  cursor = true,
  ...props
}: KanbanColumnHandleProps): React.ReactElement {
  const { attributes, listeners, isDragging, disabled } =
    useContext(ColumnContext)

  const defaultProps = {
    "data-slot": "kanban-column-handle",
    "data-dragging": isDragging,
    "data-disabled": disabled,
    ...attributes,
    ...listeners,
    className: cn(
      /* Keyboard focus shows it too. focus-within would also match the focus
         a mousedown gives the handle, so it would stay shown after a drag. */
      "opacity-0 transition-opacity group-hover/kanban-column:opacity-100 focus-visible:opacity-100 has-focus-visible:opacity-100",
      cursor && (isDragging ? "cursor-grabbing!" : "cursor-grab!"),
      className
    ),
    children: props.children,
  }

  return useRender({
    defaultTagName: "div",
    render,
    props: mergeProps<"div">(defaultProps, props),
  })
}

export interface KanbanItemProps extends useRender.ComponentProps<"div"> {
  value: string
  disabled?: boolean
}

function KanbanItem({
  value,
  className,
  render,
  disabled,
  ...props
}: KanbanItemProps): React.JSX.Element {
  const isOverlay = useContext(IsOverlayContext)

  const {
    setNodeRef,
    transform,
    transition,
    attributes,
    listeners,
    isDragging: isSortableDragging,
  } = useSortable({
    id: value,
    disabled: disabled || isOverlay,
    animateLayoutChanges,
  })

  // Hooks must run unconditionally; the derived value below is used only in the non-overlay branch.
  const { activeKind } = useContext(KanbanContext)
  const isItemDragging = activeKind === "item"

  const style: CSSProperties = {
    transition,
    transform: CSS.Transform.toString(transform),
  }

  const defaultProps = isOverlay
    ? {
        "data-slot": "kanban-item",
        "data-value": value,
        "data-dragging": true,
        className: cn(className),
        children: props.children,
      }
    : {
        "data-slot": "kanban-item",
        "data-value": value,
        "data-dragging": isSortableDragging,
        "data-disabled": disabled,
        ref: setNodeRef,
        style,
        ...attributes,
        // Space or Enter on the item itself picks it up; keys pressed in controls inside it pass by.
        onKeyDown: (event: React.KeyboardEvent) => {
          if (event.target === event.currentTarget) listeners?.onKeyDown(event)
        },
        className: cn(
          isSortableDragging && "z-50 opacity-50",
          disabled && "opacity-50",
          className
        ),
        children: props.children,
      }

  return (
    <ItemContext.Provider
      value={
        isOverlay
          ? { listeners: undefined, isDragging: true, disabled: false }
          : { listeners, isDragging: isItemDragging, disabled }
      }
    >
      {useRender({
        defaultTagName: "div",
        render,
        props: mergeProps<"div">(defaultProps, props),
      })}
    </ItemContext.Provider>
  )
}

export interface KanbanItemHandleProps extends useRender.ComponentProps<"div"> {
  cursor?: boolean
}

function KanbanItemHandle({
  className,
  render,
  cursor = true,
  ...props
}: KanbanItemHandleProps): React.ReactElement {
  const { listeners, isDragging, disabled } = useContext(ItemContext)

  const defaultProps = {
    "data-slot": "kanban-item-handle",
    "data-dragging": isDragging,
    "data-disabled": disabled,
    ...listeners,
    className: cn(
      cursor && (isDragging ? "cursor-grabbing!" : "cursor-grab!"),
      className
    ),
    children: props.children,
  }

  return useRender({
    defaultTagName: "div",
    render,
    props: mergeProps<"div">(defaultProps, props),
  })
}

export interface KanbanColumnContentProps extends useRender.ComponentProps<"div"> {
  value: string
}

function KanbanColumnContent({
  value,
  className,
  render,
  ...props
}: KanbanColumnContentProps): React.JSX.Element {
  const { columnIds, getColumnItemIds } = useContext(KanbanContext)

  const itemIds = useMemo(() => {
    const ids = getColumnItemIds(value)
    if (!ids) {
      throw new Error(
        `KanbanColumnContent: column "${value}" was not found in the Kanban value. ` +
          `Available columns: ${columnIds.join(", ") || "(none)"}.`
      )
    }
    return ids
  }, [columnIds, getColumnItemIds, value])

  const defaultProps = {
    "data-slot": "kanban-column-content",
    className: cn("flex flex-col gap-2", className),
    children: props.children,
  }

  return (
    <SortableContext items={itemIds} strategy={verticalListSortingStrategy}>
      {useRender({
        defaultTagName: "div",
        render,
        props: mergeProps<"div">(defaultProps, props),
      })}
    </SortableContext>
  )
}

export interface KanbanOverlayProps extends Omit<
  React.ComponentProps<typeof DragOverlay>,
  "children"
> {
  children?:
    | ReactNode
    | ((params: {
        value: UniqueIdentifier
        variant: "column" | "item"
      }) => ReactNode)
}

function KanbanOverlay({ children, className, ...props }: KanbanOverlayProps): React.ReactPortal | null {
  const { activeId, activeKind, modifiers } = useContext(KanbanContext)
  const mounted = useSyncExternalStore(
    subscribeToNothing,
    getIsMounted,
    getIsMountedOnServer
  )

  const variant = activeKind ?? "item"

  const content =
    activeId && children
      ? children instanceof Function
        ? children({ value: activeId, variant })
        : children
      : null

  if (!mounted) return null

  return createPortal(
    <DragOverlay
      dropAnimation={dropAnimationConfig}
      modifiers={modifiers}
      className={cn("z-50", activeId && "cursor-grabbing", className)}
      {...props}
    >
      <IsOverlayContext.Provider value={true}>
        {content}
      </IsOverlayContext.Provider>
    </DragOverlay>,
    document.body
  )
}

export {
  Kanban,
  KanbanBoard,
  KanbanColumn,
  KanbanColumnHandle,
  KanbanItem,
  KanbanItemHandle,
  KanbanColumnContent,
  KanbanOverlay,
}