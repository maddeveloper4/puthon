import * as React from "react"
import { cn } from "@/lib/utils"

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "default" | "destructive" | "outline" | "secondary" | "ghost" | "link"
  size?: "default" | "sm" | "lg" | "icon"
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = "default", size = "default", ...props }, ref) => {
    return (
      <button
        className={cn(
          "inline-flex items-center justify-center whitespace-nowrap rounded-lg text-sm font-medium transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 disabled:pointer-events-none disabled:opacity-50 active:scale-95 cursor-pointer shadow-sm",
          // Variants
          variant === "default" && "bg-primary text-white hover:bg-primary-hover border border-primary/20",
          variant === "destructive" && "bg-red-600 text-white hover:bg-red-700 border border-red-500/20",
          variant === "outline" && "border border-border bg-transparent text-slate-200 hover:bg-slate-800/50 hover:text-white",
          variant === "secondary" && "bg-slate-800/80 text-slate-200 hover:bg-slate-700/80 hover:text-white border border-slate-700/30",
          variant === "ghost" && "text-slate-300 hover:bg-slate-850 hover:text-white",
          variant === "link" && "text-primary underline-offset-4 hover:underline shadow-none",
          // Sizes
          size === "default" && "h-10 px-4 py-2",
          size === "sm" && "h-8 rounded-md px-3 text-xs",
          size === "lg" && "h-11 rounded-lg px-8 text-base",
          size === "icon" && "h-9 w-9",
          className
        )}
        ref={ref}
        {...props}
      />
    )
  }
)
Button.displayName = "Button"

export { Button }
