"use client"

import type { JSX } from "react"

import { toast } from "sonner"

import { Button } from "@repo/ui/components/button"

export function Pattern(): JSX.Element {
  return (
    <div className="flex items-center justify-center">
      <Button
        onClick={() => toast("Event has been created")}
        variant="outline"
        className="w-fit"
      >
        Show Toast
      </Button>
    </div>
  )
}