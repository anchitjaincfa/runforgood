import type { InputHTMLAttributes, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes } from "react";
import { cn } from "./cn";
const input = "w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm min-h-10";
export function Field({ id, label, hint, error, children }: { id: string; label: string; hint?: string; error?: string; children: ReactNode }) {
  return (
    <div className="space-y-1">
      <label htmlFor={id} className="block text-sm font-medium">{label}</label>
      {children}
      {hint ? <p id={`${id}-hint`} className="text-xs text-muted">{hint}</p> : null}
      {error ? <p id={`${id}-err`} role="alert" className="text-xs text-bad">{error}</p> : null}
    </div>
  );
}
export function Input({ className, ...p }: InputHTMLAttributes<HTMLInputElement>) { return <input className={cn(input, className)} {...p} />; }
export function Select({ className, ...p }: SelectHTMLAttributes<HTMLSelectElement>) { return <select className={cn(input, className)} {...p} />; }
export function Textarea({ className, ...p }: TextareaHTMLAttributes<HTMLTextAreaElement>) { return <textarea className={cn(input, "min-h-24", className)} {...p} />; }
/** Honeypot: visually hidden, must stay empty. Name is always "hp". */
export function Honeypot() { return <div aria-hidden="true" className="sr-only"><label>Leave blank<input type="text" name="hp" tabIndex={-1} autoComplete="off" defaultValue="" /></label></div>; }
