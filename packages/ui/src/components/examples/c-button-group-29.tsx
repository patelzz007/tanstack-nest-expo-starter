import { Button } from "@repo/ui/components/button"
import {
  ButtonGroup,
  ButtonGroupText,
} from "@repo/ui/components/button-group"
import { UserPlusIcon } from "lucide-react"

export function Pattern(): React.JSX.Element {
  return (
    <ButtonGroup>
      <Button size="sm" variant="outline">
        <UserPlusIcon aria-hidden="true" />
        Follow
      </Button>
      <ButtonGroupText className="text-muted-foreground">
        2.4k followers
      </ButtonGroupText>
    </ButtonGroup>
  )
}