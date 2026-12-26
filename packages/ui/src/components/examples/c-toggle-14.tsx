"use client"

import { useState } from "react"

import { Toggle } from "@repo/ui/components/toggle"
import { VolumeOffIcon, Volume2Icon } from "lucide-react"

export function Pattern(): React.JSX.Element {
  const [muted, setMuted] = useState(false)

  return (
    <div className="flex items-center justify-center">
      <Toggle
        size="lg"
        variant="outline"
        aria-label="Toggle mute"
        pressed={muted}
        onPressedChange={setMuted}
      >
        {muted ? (
          <VolumeOffIcon
          />
        ) : (
          <Volume2Icon
          />
        )}
        {muted ? "Muted" : "Sound"}
      </Toggle>
    </div>
  )
}