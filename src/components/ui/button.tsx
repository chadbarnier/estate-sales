import * as React from "react";
import { Slot } from "radix-ui";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

// shadcn/ui Button. Sizes keep a 44px minimum touch target (spec: accessibility).
// Brand: the default (main) button is chunky pink on the buyer side and flat fig on the seller
// side, both from the --cta tokens in globals.css. Seller screens use at most two buttons.
const buttonVariants = cva(
  "inline-flex shrink-0 items-center justify-center gap-2 rounded-[14px] text-base font-bold whitespace-nowrap transition-[color,background-color,box-shadow,transform,filter] outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-50 aria-invalid:border-destructive [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-5",
  {
    variants: {
      variant: {
        default:
          "bg-cta font-extrabold text-cta-foreground shadow-[0_5px_0_var(--cta-shadow)] hover:brightness-105 active:translate-y-[3px] active:shadow-[0_2px_0_var(--cta-shadow)]",
        destructive: "bg-destructive text-white hover:bg-destructive/90",
        outline: "border-2 border-foreground/85 bg-card text-foreground hover:bg-accent hover:text-accent-foreground",
        secondary: "bg-secondary text-secondary-foreground hover:bg-secondary/80",
        ghost: "hover:bg-accent hover:text-accent-foreground",
        link: "text-primary underline-offset-4 hover:underline",
      },
      size: {
        default: "min-h-11 px-4 py-2",
        sm: "min-h-11 px-3",
        lg: "min-h-12 px-6 text-lg",
        icon: "size-11",
      },
    },
    compoundVariants: [
      { variant: "default", size: "default", className: "min-h-[var(--cta-height)] px-5 text-[1.0625rem]" },
    ],
    defaultVariants: { variant: "default", size: "default" },
  },
);

function Button({
  className,
  variant,
  size,
  asChild = false,
  ...props
}: React.ComponentProps<"button"> & VariantProps<typeof buttonVariants> & { asChild?: boolean }) {
  const Comp = asChild ? Slot.Root : "button";
  return <Comp data-slot="button" className={cn(buttonVariants({ variant, size, className }))} {...props} />;
}

export { Button, buttonVariants };
