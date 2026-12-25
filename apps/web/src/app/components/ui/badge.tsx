import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "./utils";

const badgeVariants = cva(
  "inline-flex items-center justify-center rounded-full border px-2.25 py-0.75 text-xs font-semibold w-fit whitespace-nowrap shrink-0 [&>svg]:size-3 gap-1 [&>svg]:pointer-events-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring aria-invalid:border-destructive transition-colors duration-150 overflow-hidden",
  {
    variants: {
      variant: {
        default:
          "border-transparent bg-primary text-primary-foreground [a&]:hover:bg-primary-hover",
        secondary:
          "border-transparent bg-secondary text-secondary-foreground [a&]:hover:bg-secondary/90",
        destructive:
          "border-transparent bg-destructive text-destructive-foreground [a&]:hover:bg-destructive/90",
        outline:
          "border-border-strong text-foreground [a&]:hover:bg-accent [a&]:hover:text-accent-foreground",
        brand: "border-brand-soft-border bg-brand-soft text-brand-soft-foreground",
        success: "border-success-soft-border bg-success-soft text-success-soft-foreground",
        warning: "border-warning-soft-border bg-warning-soft text-warning-soft-foreground",
        danger: "border-danger-soft-border bg-danger-soft text-danger-soft-foreground",
        tr: "border-criterion-tr-border bg-criterion-tr-soft text-criterion-tr-foreground",
        cc: "border-criterion-cc-border bg-criterion-cc-soft text-criterion-cc-foreground",
        lr: "border-criterion-lr-border bg-criterion-lr-soft text-criterion-lr-foreground",
        gra: "border-criterion-gra-border bg-criterion-gra-soft text-criterion-gra-foreground",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  },
);

function Badge({
  className,
  variant,
  asChild = false,
  ...props
}: React.ComponentProps<"span"> &
  VariantProps<typeof badgeVariants> & { asChild?: boolean }) {
  const Comp = asChild ? Slot : "span";

  return (
    <Comp
      data-slot="badge"
      className={cn(badgeVariants({ variant }), className)}
      {...props}
    />
  );
}

export { Badge, badgeVariants };
