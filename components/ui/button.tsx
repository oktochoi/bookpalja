import { Slot } from "@radix-ui/react-slot";
import { type VariantProps, cva } from "class-variance-authority";
import { type ButtonHTMLAttributes, type ReactNode, forwardRef } from "react";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-[10px] text-sm font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:pointer-events-none [&:disabled:not([data-busy])]:opacity-40 data-[busy]:cursor-progress [&_svg]:pointer-events-none [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default: "bg-primary font-bold text-primary-foreground hover:bg-primary-strong active:bg-primary-strong",
        destructive: "bg-destructive font-bold text-destructive-foreground hover:bg-destructive/90 active:bg-destructive/80",
        outline: "border border-input bg-background hover:border-foreground/30 hover:bg-muted active:bg-border",
        secondary: "bg-secondary text-secondary-foreground hover:bg-secondary/80",
        ghost: "hover:bg-muted active:bg-border",
        link: "text-primary underline-offset-4 hover:underline",
      },
      /** 44, 48 and 56 px high; nothing a finger presses is smaller. */
      size: {
        default: "h-11 px-4 [&_svg]:size-[18px]",
        lg: "h-12 px-6 text-base [&_svg]:size-[18px]",
        xl: "h-14 px-10 text-base [&_svg]:size-5",
        icon: "size-11 shrink-0 [&_svg]:size-5",
      },
    },
    // The one thing to do on a page is a pill; everything else stays square-shouldered.
    compoundVariants: [{ variant: "default", size: ["lg", "xl"], className: "rounded-full" }],
    defaultVariants: { variant: "default", size: "default" },
  },
);

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof buttonVariants> {
  asChild?: boolean;
  /** At work: cannot be pressed, but says how far it is, so its words stay as clear as they were. */
  busy?: boolean;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(({ className, variant, size, asChild = false, busy, disabled, ...props }, ref) => {
  const Comp = asChild ? Slot : "button";
  return <Comp className={cn(buttonVariants({ variant, size }), className)} ref={ref} data-busy={busy || undefined} {...(!asChild && { disabled: disabled || busy })} {...props} />;
});
Button.displayName = "Button";

type IconButtonProps = Omit<ButtonProps, "size" | "aria-label" | "asChild"> & {
  label: string;
  /** Shown with the name, such as "⌘Z". */
  keys?: string;
  pressed?: boolean;
  children: ReactNode;
};
/** Only a picture: its name is read aloud, and shown by TooltipLayer where there is one. */
export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(({ label, keys, pressed, className, variant = "ghost", children, ...props }, ref) => (
  <Button ref={ref} type="button" variant={variant} size="icon" aria-label={label} aria-pressed={pressed} data-tip={keys ? `${label}  ${keys}` : label} className={cn(pressed && "bg-secondary text-primary hover:bg-secondary", className)} {...props}>{children}</Button>
));
IconButton.displayName = "IconButton";
