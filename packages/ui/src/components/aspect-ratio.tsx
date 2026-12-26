import { cn } from "cn"

interface AspectRatioStyle extends React.CSSProperties {
  "--ratio": number
}

function AspectRatio({
  ratio,
  className,
  ...props
}: React.ComponentProps<"div"> & { ratio: number }): React.JSX.Element {
  const style: AspectRatioStyle = { "--ratio": ratio }

  return (
    <div
      data-slot="aspect-ratio"
      style={style}
      className={cn("relative aspect-(--ratio)", className)}
      {...props}
    />
  )
}

export { AspectRatio }
