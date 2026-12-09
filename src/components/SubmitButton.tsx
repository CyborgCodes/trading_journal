"use client";

import { useFormStatus } from "react-dom";

/** Submit button that shows a saving state while the server action runs. */
export function SubmitButton({
  className,
  children,
  disabled,
}: {
  className: string;
  children: React.ReactNode;
  disabled?: boolean;
}) {
  const { pending } = useFormStatus();
  return (
    <button className={className} disabled={disabled || pending} aria-busy={pending}>
      {pending ? "Saving…" : children}
    </button>
  );
}
