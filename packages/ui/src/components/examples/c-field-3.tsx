import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
} from "@repo/ui/components/field"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@repo/ui/components/select"

const plans = [
  { label: "Free - Basic features", value: "free" },
  { label: "Pro - Advanced tools", value: "pro" },
  { label: "Enterprise - Custom solutions", value: "enterprise" },
]

const billingCycles = [
  { label: "Monthly billing", value: "monthly" },
  { label: "Yearly billing (Save 20%)", value: "yearly" },
]

export function Pattern(): React.JSX.Element {
  return (
    <div className="mx-auto w-full max-w-xs">
      <FieldGroup>
        <Field>
          <FieldLabel htmlFor="plan-selection">Subscription Plan</FieldLabel>
          <Select defaultValue="pro" items={plans}>
            <SelectTrigger id="plan-selection">
              <SelectValue placeholder="Select a plan" />
            </SelectTrigger>
            <SelectContent>
              {plans.map((plan) => (
                <SelectItem key={plan.value} value={plan.value}>
                  {plan.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <FieldDescription>
            Choose the plan that best fits your needs.
          </FieldDescription>
        </Field>
        <Field>
          <FieldLabel htmlFor="billing-cycle">Billing Cycle</FieldLabel>
          <Select defaultValue="yearly" items={billingCycles}>
            <SelectTrigger id="billing-cycle">
              <SelectValue placeholder="Select billing cycle" />
            </SelectTrigger>
            <SelectContent>
              {billingCycles.map((cycle) => (
                <SelectItem key={cycle.value} value={cycle.value}>
                  {cycle.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <FieldDescription>
            Billing cycles can be changed at any time.
          </FieldDescription>
        </Field>
      </FieldGroup>
    </div>
  )
}