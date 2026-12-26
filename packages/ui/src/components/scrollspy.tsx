import type { ReactNode, RefObject } from "react"
import { useCallback, useEffect, useRef, useState } from "react"

type ScrollspyProps = {
  children: ReactNode
  targetRef?: RefObject<
    HTMLElement | HTMLDivElement | Document | null | undefined
  >
  onUpdate?: (id: string) => void
  offset?: number
  smooth?: boolean
  className?: string
  dataAttribute?: string
  history?: boolean
  throttleTime?: number
}

export function Scrollspy({
  children,
  targetRef,
  onUpdate,
  className,
  offset = 0,
  smooth = true,
  dataAttribute = "scrollspy",
  history = true,
}: ScrollspyProps): React.JSX.Element {
  // Held in state so the effect runs again once the wrapper has mounted.
  const [root, setRoot] = useState<HTMLDivElement | null>(null)
  const anchorElementsRef = useRef<Element[]>([])
  const prevIdTracker = useRef<string | null>(null)

  // Sets active nav, hash, prevIdTracker, and calls onUpdate
  const setActiveSection = useCallback(
    (sectionId: string | null | undefined, force = false) => {
      if (!sectionId) return
      anchorElementsRef.current.forEach((item) => {
        const id = item.getAttribute(`data-${dataAttribute}-anchor`)
        if (id === sectionId) {
          item.setAttribute("data-active", "true")
        } else {
          item.removeAttribute("data-active")
        }
      })
      if (onUpdate) onUpdate(sectionId)
      if (history && (force || prevIdTracker.current !== sectionId)) {
        window.history.replaceState({}, "", `#${sectionId}`)
      }
      prevIdTracker.current = sectionId
    },
    [anchorElementsRef, dataAttribute, history, onUpdate]
  )

  const handleScroll = useCallback(() => {
    const target = targetRef?.current
    if (!target) return

    let scrollElement =
      target instanceof Document ? target.documentElement : target

    // If the scrollElement has a data-slot="scroll-area-viewport" inside, use that
    const viewport = scrollElement.querySelector(
      '[data-slot="scroll-area-viewport"]'
    )
    if (viewport instanceof HTMLElement) {
      scrollElement = viewport
    }

    const scrollTop =
      scrollElement === document.documentElement
        ? window.scrollY || document.documentElement.scrollTop
        : scrollElement.scrollTop

    // Find the anchor whose section is closest to but not past the top
    let activeAnchor = anchorElementsRef.current.at(0)
    let minDelta = Infinity

    anchorElementsRef.current.forEach((anchor) => {
      const sectionId = anchor.getAttribute(`data-${dataAttribute}-anchor`)
      if (!sectionId) return
      const sectionElement = document.getElementById(sectionId)
      if (!sectionElement) return

      let customOffset = offset
      const dataOffset = anchor.getAttribute(`data-${dataAttribute}-offset`)
      if (dataOffset) customOffset = parseInt(dataOffset, 10)

      const delta = Math.abs(
        sectionElement.offsetTop - customOffset - scrollTop
      )

      if (
        sectionElement.offsetTop - customOffset <= scrollTop &&
        delta < minDelta
      ) {
        minDelta = delta
        activeAnchor = anchor
      }
    })

    // If at bottom, force last anchor
    const { scrollHeight, clientHeight } = scrollElement

    if (scrollTop + clientHeight >= scrollHeight - 2) {
      activeAnchor = anchorElementsRef.current.at(-1)
    }

    // Set only one anchor active and sync the URL hash
    setActiveSection(
      activeAnchor?.getAttribute(`data-${dataAttribute}-anchor`)
    )
  }, [anchorElementsRef, targetRef, dataAttribute, offset, setActiveSection])

  const scrollTo = useCallback(
    (anchorElement: Element) => (event?: Event) => {
      if (event) event.preventDefault()
      const sectionId = anchorElement
        .getAttribute(`data-${dataAttribute}-anchor`)
        ?.replace("#", "")
      if (!sectionId) return
      const sectionElement = document.getElementById(sectionId)
      if (!sectionElement) return

      const target = targetRef?.current
      let scrollToElement: HTMLElement | Window | null = null
      if (target === document) scrollToElement = window
      else if (target && !(target instanceof Document)) scrollToElement = target

      if (scrollToElement instanceof HTMLElement) {
        const viewport = scrollToElement.querySelector(
          '[data-slot="scroll-area-viewport"]'
        )
        if (viewport instanceof HTMLElement) {
          scrollToElement = viewport
        }
      }

      let customOffset = offset
      const dataOffset = anchorElement.getAttribute(
        `data-${dataAttribute}-offset`
      )
      if (dataOffset) {
        customOffset = parseInt(dataOffset, 10)
      }

      const scrollTop = sectionElement.offsetTop - customOffset

      scrollToElement?.scrollTo({
        top: scrollTop,
        left: 0,
        behavior: smooth ? "smooth" : "auto",
      })
      setActiveSection(sectionId, true)
    },
    [dataAttribute, offset, smooth, targetRef, setActiveSection]
  )

  // Scroll to the section if the ID is present in the URL hash
  const scrollToHashSection = useCallback(() => {
    const hash = CSS.escape(window.location.hash.replace("#", ""))

    if (hash) {
      const targetElement = document.querySelector(
        `[data-${dataAttribute}-anchor="${hash}"]`
      )
      if (targetElement) {
        scrollTo(targetElement)()
      }
    }
  }, [dataAttribute, scrollTo])

  useEffect(() => {
    if (!root) return

    // Query elements and store them in the ref, avoiding unnecessary re-renders
    const anchors = Array.from(
      root.querySelectorAll(`[data-${dataAttribute}-anchor]`)
    )
    anchorElementsRef.current = anchors

    // Keep each listener so that cleanup removes the one that was added.
    const clickListeners = anchors.map((anchor) => {
      const listener = scrollTo(anchor)
      anchor.addEventListener("click", listener)
      return { anchor, listener }
    })

    const onScroll = (event: Event): void => {
      const target = targetRef?.current

      if (
        target === document ||
        (target instanceof HTMLElement &&
          event.target instanceof Node &&
          target.contains(event.target))
      ) {
        handleScroll()
      }
    }

    // Use window listener with capture to catch scroll events from targetRef even if set later
    window.addEventListener("scroll", onScroll, true)

    // Check if there's a hash in the URL and scroll to the corresponding section
    const initialTimeout = setTimeout(() => {
      scrollToHashSection()
      handleScroll()
    }, 100)

    return () => {
      window.removeEventListener("scroll", onScroll, true)
      clickListeners.forEach(({ anchor, listener }) => {
        anchor.removeEventListener("click", listener)
      })
      clearTimeout(initialTimeout)
    }
  }, [
    targetRef,
    root,
    handleScroll,
    dataAttribute,
    scrollTo,
    scrollToHashSection,
  ])

  return (
    <div data-slot="scrollspy" className={className} ref={setRoot}>
      {children}
    </div>
  )
}