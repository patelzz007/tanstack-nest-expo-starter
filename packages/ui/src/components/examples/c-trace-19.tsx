"use client"

import type { ReactElement } from "react"

import * as React from "react"

import { Field, FieldLabel } from "@repo/ui/components/field"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@repo/ui/components/select"
import {
  Trace,
  TraceCollapsible,
  TraceCollapsibleContent,
  TraceCollapsibleTrigger,
  TraceDescription,
  TraceIcon,
  TraceLine,
  TraceTitle,
} from "@repo/ui/components/trace"
import { BanIcon, KeyRoundIcon, CircleDashedIcon, CircleCheckIcon } from "lucide-react"
import { z } from "zod"

type Role = "viewer" | "billing" | "admin"

const MemberIdSchema = z.enum(["maria", "sam", "priya"])
const ResourceIdSchema = z.enum(["billing", "keys", "deck"])

type MemberId = z.infer<typeof MemberIdSchema>
type ResourceId = z.infer<typeof ResourceIdSchema>

type Member = { value: MemberId; label: string; role: Role; mfa: boolean }

type Resource = {
  value: ResourceId
  label: string
  roles: Role[]
  needsMfa: boolean
  sharedWith: MemberId[]
}

const MEMBERS_BY_ID: Record<MemberId, Member> = {
  maria: { value: "maria", label: "Maria Lopez", role: "viewer", mfa: true },
  sam: { value: "sam", label: "Sam Okafor", role: "billing", mfa: false },
  priya: { value: "priya", label: "Priya Shah", role: "admin", mfa: true },
}

const RESOURCES_BY_ID: Record<ResourceId, Resource> = {
  billing: {
    value: "billing",
    label: "Billing settings",
    roles: ["billing", "admin"],
    needsMfa: false,
    sharedWith: [],
  },
  keys: {
    value: "keys",
    label: "API keys",
    roles: ["admin"],
    needsMfa: true,
    sharedWith: [],
  },
  deck: {
    value: "deck",
    label: "Q3 board deck",
    roles: ["admin"],
    needsMfa: false,
    sharedWith: ["maria"],
  },
}

const MEMBERS = Object.values(MEMBERS_BY_ID)
const RESOURCES = Object.values(RESOURCES_BY_ID)

const ROLE_NAMES: Record<Role, string> = {
  viewer: "Viewer",
  billing: "Billing admin",
  admin: "Admin",
}

type Verdict = "allow" | "deny" | "pass" | "skipped"

type Rule = { id: string; text: string; verdict: Verdict }

// The icon is hidden from assistive tech, so the deciding rule says so in words.
const VERDICT_PREFIX: Record<Verdict, string> = {
  allow: "Allowed: ",
  deny: "Denied: ",
  pass: "",
  skipped: "Not reached: ",
}

// Rules run in order and the first allow or deny decides. Everything after the
// deciding rule is still listed, as pending, so a reader sees which rules never
// got a say instead of wondering whether they were checked.
function evaluate(memberId: MemberId, resourceId: ResourceId) {
  const member = MEMBERS_BY_ID[memberId]
  const resource = RESOURCES_BY_ID[resourceId]
  const first = member.label.split(" ", 1).join("")
  const checks: Rule[] = []

  checks.push({
    id: "member",
    text: `${first} is a member of Northwind`,
    verdict: "pass",
  })

  if (resource.needsMfa) {
    checks.push({
      id: "mfa",
      text: member.mfa
        ? `Needs 2FA, and ${first} has it on`
        : `Needs 2FA, and ${first} has it off`,
      verdict: member.mfa ? "pass" : "deny",
    })
  }

  const shared = resource.sharedWith.includes(member.value)
  checks.push({
    id: "share",
    text: shared
      ? `Shared with ${first} directly`
      : `Not shared with ${first} directly`,
    verdict: shared ? "allow" : "pass",
  })

  const allowed = resource.roles.includes(member.role)
  const role = ROLE_NAMES[member.role]
  checks.push({
    id: "role",
    text: allowed
      ? `The ${role} role can open ${resource.label}`
      : `Needs ${resource.roles.map((r) => ROLE_NAMES[r]).join(" or ")}, not ${role}`,
    verdict: allowed ? "allow" : "deny",
  })

  // The role check always decides, so there is always a deciding rule.
  const decidedAt = checks.findIndex(
    ({ verdict }) => verdict === "allow" || verdict === "deny"
  )
  const rules: Rule[] = checks.map((check, index) =>
    index > decidedAt ? { ...check, verdict: "skipped" } : check
  )
  return {
    rules,
    allowed: rules.some(({ verdict }) => verdict === "allow"),
    first,
    resource,
  }
}

export function Pattern(): ReactElement {
  const [memberId, setMemberId] = React.useState<MemberId>("maria")
  const [resourceId, setResourceId] = React.useState<ResourceId>("billing")
  const { rules, allowed, first, resource } = evaluate(memberId, resourceId)
  const verdict = `${first} ${allowed ? "can open" : "cannot open"} ${resource.label}`

  return (
    <div className="flex w-full max-w-md flex-col gap-4 text-sm">
      <div className="grid grid-cols-2 gap-3">
        <Field>
          <FieldLabel htmlFor="access-member">Member</FieldLabel>
          <Select
            items={MEMBERS}
            value={memberId}
            onValueChange={(value) => setMemberId(MemberIdSchema.catch(memberId).parse(value))}
          >
            <SelectTrigger id="access-member" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {MEMBERS.map((member) => (
                <SelectItem key={member.value} value={member.value}>
                  {member.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <Field>
          <FieldLabel htmlFor="access-page">Page</FieldLabel>
          <Select
            items={RESOURCES}
            value={resourceId}
            onValueChange={(value) => setResourceId(ResourceIdSchema.catch(resourceId).parse(value))}
          >
            <SelectTrigger id="access-page" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {RESOURCES.map((item) => (
                <SelectItem key={item.value} value={item.value}>
                  {item.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
      </div>
      <Trace>
        <TraceCollapsible defaultOpen>
          <TraceCollapsibleTrigger>
            <TraceLine status={allowed ? undefined : "error"}>
              <TraceIcon>
                <VerdictGlyph verdict={allowed ? "allow" : "deny"} />
              </TraceIcon>
              <TraceTitle>{verdict}</TraceTitle>
              <TraceDescription>{rules.length} rules</TraceDescription>
            </TraceLine>
          </TraceCollapsibleTrigger>
          <TraceCollapsibleContent>
            <Trace>
              {rules.map((rule) => (
                <TraceLine
                  key={rule.id}
                  status={
                    rule.verdict === "deny"
                      ? "error"
                      : rule.verdict === "skipped"
                        ? "pending"
                        : undefined
                  }
                >
                  <TraceIcon>
                    <VerdictGlyph verdict={rule.verdict} />
                  </TraceIcon>
                  <TraceTitle>
                    {VERDICT_PREFIX[rule.verdict]
                      ? `${VERDICT_PREFIX[rule.verdict]}${rule.text.charAt(0).toLowerCase()}${rule.text.slice(1)}`
                      : rule.text}
                  </TraceTitle>
                </TraceLine>
              ))}
            </Trace>
          </TraceCollapsibleContent>
        </TraceCollapsible>
      </Trace>
      {/* Only the verdict is live; re-reading every rule on each change
            would bury it. */}
      <p role="status" className="sr-only">
        {verdict}
      </p>
    </div>
  )
}

function VerdictGlyph({ verdict }: { verdict: Verdict }) {
  if (verdict === "deny") {
    return (
      <BanIcon
      />
    )
  }
  if (verdict === "allow") {
    return (
      <KeyRoundIcon
      />
    )
  }
  if (verdict === "skipped") {
    return (
      <CircleDashedIcon
      />
    )
  }
  return (
    <CircleCheckIcon
    />
  )
}