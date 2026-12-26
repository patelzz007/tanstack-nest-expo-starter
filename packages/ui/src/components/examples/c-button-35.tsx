"use client"

import { useState, type ReactElement } from "react"

import { Button } from "@repo/ui/components/button"
import { ChevronUpIcon, ChevronDownIcon } from "lucide-react"

export function Pattern(): ReactElement {
  const [isExpanded, setIsExpanded] = useState(false)

  return (
    <Button variant="ghost" onClick={() => setIsExpanded(!isExpanded)}>
      {isExpanded ? "Show less" : "Show more"}
      {isExpanded ? (
        <ChevronUpIcon aria-hidden="true" />
      ) : (
        <ChevronDownIcon aria-hidden="true" />
      )}
    </Button>
  )
}