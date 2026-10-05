"use client";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Field, Select } from "@/components/ui/field";
import { saveEmbedConfigAction } from "@/app/dashboard/charity/actions";
import type { ApiResult } from "@/contract/result";
import { embedSnippets } from "./logic";
import { CopyButton } from "./copy-button";
import { ResultNote } from "./result-note";

export function EmbedConfigurator({ origin, slug, initialTheme, initialMax }: { origin: string; slug: string; initialTheme: "light" | "dark"; initialMax: number }) {
  const [theme, setTheme] = useState<"light" | "dark">(initialTheme);
  const [max, setMax] = useState(initialMax);
  const [result, setResult] = useState<ApiResult<unknown>>();
  const [pending, start] = useTransition();
  const s = embedSnippets(origin, slug, theme, max);
  const previewSrc = embedSnippets("", slug, theme, max).src;
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <div className="space-y-4">
        <form
          className="space-y-4 rounded-xl border border-border bg-surface p-4"
          aria-label="Embed settings"
          onSubmit={(e) => {
            e.preventDefault();
            start(async () => {
              try { setResult(await saveEmbedConfigAction(theme, max)); } catch { setResult({ ok: false, error: { code: "INTERNAL", message: "Could not save settings.", requestId: "client", retryable: true } }); }
            });
          }}
        >
          <Field id="embed-theme" label="Theme"><Select id="embed-theme" value={theme} onChange={(e) => setTheme(e.target.value === "dark" ? "dark" : "light")}><option value="light">Light</option><option value="dark">Dark</option></Select></Field>
          <Field id="embed-max" label="Maximum listings shown" hint="1 to 12."><Select id="embed-max" value={String(max)} onChange={(e) => setMax(Number(e.target.value))}>{Array.from({ length: 12 }, (_, i) => i + 1).map((n) => <option key={n} value={n}>{n}</option>)}</Select></Field>
          <Button type="submit" disabled={pending}>{pending ? "Saving…" : "Save settings"}</Button>
          <ResultNote result={result} okText="Embed settings saved." />
        </form>
        <section className="space-y-2" aria-labelledby="snip-h">
          <h2 id="snip-h" className="text-lg font-semibold">Copy and paste</h2>
          <label htmlFor="snip-iframe" className="block text-sm font-medium">iframe snippet</label>
          <textarea id="snip-iframe" readOnly rows={4} value={s.iframe} className="w-full rounded-lg border border-border bg-surface px-3 py-2 font-mono text-xs" />
          <CopyButton text={s.iframe} label="Copy iframe" />
          <label htmlFor="snip-link" className="block pt-2 text-sm font-medium">Plain link</label>
          <textarea id="snip-link" readOnly rows={2} value={s.link} className="w-full rounded-lg border border-border bg-surface px-3 py-2 font-mono text-xs" />
          <CopyButton text={s.link} label="Copy link" />
          <p className="text-xs text-muted">The widget always shows the demo flag and a &quot;Powered by Run for Good&quot; link. Listings come from our verified-and-labelled board, never from your page.</p>
        </section>
      </div>
      <section aria-labelledby="prev-h" className="space-y-2">
        <h2 id="prev-h" className="text-lg font-semibold">Live preview</h2>
        <iframe key={previewSrc} src={previewSrc} title="Embed preview" className="h-[480px] w-full rounded-xl border border-border bg-surface" loading="lazy" />
      </section>
    </div>
  );
}
