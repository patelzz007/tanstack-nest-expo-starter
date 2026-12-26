import { useState } from "react"

import {
  Avatar,
  AvatarFallback,
  AvatarImage,
} from "@repo/ui/components/avatar"
import { Button } from "@repo/ui/components/button"
import { ButtonGroup } from "@repo/ui/components/button-group"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@repo/ui/components/select"
import { PlusIcon, Settings2Icon } from "lucide-react"

interface UserOption {
  value: string
  label: string
  avatar: string
  initials: string
}

const michael = {
    id: "3",
    name: "Michael Rodriguez",
    email: "michael@example.com",
    avatar:
      "https://images.unsplash.com/photo-1584308972272-9e4e7685e80f?w=96&h=96&dpr=2&q=80",
    initials: "MR",
}

const users = [
  {
    id: "1",
    name: "Alex Johnson",
    email: "alex@example.com",
    avatar:
      "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=96&h=96&dpr=2&q=80",
    initials: "AJ",
  },
  {
    id: "2",
    name: "Sarah Chen",
    email: "sarah@example.com",
    avatar:
      "https://images.unsplash.com/photo-1519699047748-de8e457a634e?w=96&h=96&dpr=2&q=80",
    initials: "SC",
  },
  michael,
  {
    id: "4",
    name: "Emma Wilson",
    email: "emma@example.com",
    avatar:
      "https://images.unsplash.com/photo-1485893086445-ed75865251e0?w=96&h=96&dpr=2&q=80",
    initials: "EW",
  },
]

function toOption(user: (typeof users)[number]): UserOption {
  return {
    value: user.id,
    label: user.name,
    avatar: user.avatar,
    initials: user.initials,
  }
}

export function Pattern(): React.JSX.Element {
  const mappedUsers = users.map(toOption)

  const [selectedUser, setSelectedUser] = useState<UserOption | null>(() =>
    toOption(michael)
  )

  return (
    <ButtonGroup>
      <Select
        value={selectedUser}
        onValueChange={(val) => setSelectedUser(val)}
        items={mappedUsers}
      >
        <SelectTrigger className="w-40" aria-label="Team member">
          <SelectValue>
            {(item: (typeof mappedUsers)[number]) => (
              <span className="flex items-center gap-2">
                <Avatar className="size-5">
                  <AvatarImage src={item?.avatar} alt={item?.label} />
                  <AvatarFallback className="text-[10px]">
                    {item?.initials}
                  </AvatarFallback>
                </Avatar>
                <span className="truncate">{item?.label}</span>
              </span>
            )}
          </SelectValue>
        </SelectTrigger>
        <SelectContent alignItemWithTrigger={false} className="min-w-[200px]">
          <SelectGroup>
            <SelectLabel>Team Members</SelectLabel>
            {mappedUsers.map((user) => (
              <SelectItem key={user.value} value={user}>
                <Avatar className="size-6">
                  <AvatarImage src={user.avatar} alt={user.label} />
                  <AvatarFallback className="text-[10px]">
                    {user.initials}
                  </AvatarFallback>
                </Avatar>
                <span>{user.label}</span>
              </SelectItem>
            ))}
          </SelectGroup>
        </SelectContent>
      </Select>
      <Button variant="outline" size="icon" aria-label="Add Tag">
        <PlusIcon aria-hidden="true" />
      </Button>
      <Button variant="outline" size="icon" aria-label="Settings">
        <Settings2Icon aria-hidden="true" />
      </Button>
    </ButtonGroup>
  )
}