import { Button } from "@repo/ui/components/button"
import {
  ButtonGroup,
  ButtonGroupText,
} from "@repo/ui/components/button-group"
import { Share2Icon } from "lucide-react"

export function Pattern(): React.JSX.Element {
  return (
    <ButtonGroup>
      <Button size="sm" className="border-primary">
        <Share2Icon
        />
        Share
      </Button>
      <ButtonGroupText className="text-muted-foreground bg-transparent px-2">
        128 Shares
      </ButtonGroupText>
    </ButtonGroup>
  )
}