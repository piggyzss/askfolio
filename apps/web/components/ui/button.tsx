const VARIANTS = {
  primary: "bg-brand text-white hover:bg-brand-deep",
  secondary: "bg-surface text-ink ring-1 ring-ink/12 hover:ring-brand/50",
};

export function Button({
  variant = "primary",
  className = "",
  ...props
}: React.ComponentProps<"button"> & { variant?: keyof typeof VARIANTS }) {
  return (
    <button
      className={`h-10 shrink-0 rounded-md px-4 text-sm font-semibold transition focus-visible:ring-2 focus-visible:ring-brand/40 focus-visible:outline-none disabled:opacity-50 ${VARIANTS[variant]} ${className}`}
      {...props}
    />
  );
}
