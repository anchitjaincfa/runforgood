"use client";
import { useState, useTransition } from "react";
import { Badge, type Tone } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import { Banner } from "@/components/ui/banner";
import { LiveRegion } from "@/components/system/live-region";
import { updateInquiryStatusAction, saveTemplateAction } from "@/app/dashboard/charity/actions";
import { INQUIRY_STATUS } from "@/contract/enums";
import type { ApiResult } from "@/contract/result";
import type { InquiryView, MessageTemplate } from "@/contract/read-models";
import { buildReply, RETENTION_NOTE } from "./logic";
import { CopyButton } from "./copy-button";
import { ResultNote } from "./result-note";

const TONE: Record<string, Tone> = { new: "info", contacted: "warn", accepted: "ok", declined: "bad", withdrawn: "neutral" };

function InquiryRow({ inq, templates, charityName }: { inq: InquiryView; templates: MessageTemplate[]; charityName: string }) {
  const [status, setStatus] = useState<string>(inq.status);
  const [tplId, setTplId] = useState(templates[0]?.id ?? "");
  const [msg, setMsg] = useState("");
  const [pending, start] = useTransition();
  const tpl = templates.find((t) => t.id === tplId);
  const reply = tpl ? buildReply(tpl, inq, charityName) : "";
  function save(next: string) {
    start(async () => {
      try {
        const r = await updateInquiryStatusAction(inq.id, next);
        if (r.ok) { setStatus(next); setMsg(`Status set to ${next}.${r.meta?.simulated ? " (Preview — not saved permanently.)" : ""}`); } else setMsg(r.error.message);
      } catch { setMsg("Could not update the status."); }
    });
  }
  return (
    <li className="space-y-3 rounded-xl border border-border bg-surface p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="text-base font-semibold">{inq.runnerName}</h3>
          <p className="text-xs text-muted">About <code>{inq.listingSlug}</code> · <time dateTime={inq.createdAt}>{inq.createdAt.slice(0, 10)}</time> · {inq.runnerEmail} (shared with consent)</p>
        </div>
        <Badge tone={TONE[status] ?? "neutral"}>{status}</Badge>
      </div>
      <p className="whitespace-pre-wrap text-sm">{inq.message}</p>
      <div className="flex flex-wrap items-end gap-2">
        <div className="min-w-40">
          <label htmlFor={`st-${inq.id}`} className="block text-xs font-medium">Update status</label>
          <Select id={`st-${inq.id}`} value={status} disabled={pending} onChange={(e) => save(e.target.value)}>{INQUIRY_STATUS.map((s) => <option key={s} value={s}>{s}</option>)}</Select>
        </div>
        <div className="min-w-48">
          <label htmlFor={`tp-${inq.id}`} className="block text-xs font-medium">Reply template</label>
          <Select id={`tp-${inq.id}`} value={tplId} onChange={(e) => setTplId(e.target.value)} disabled={!templates.length}>{templates.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</Select>
        </div>
        {reply ? <CopyButton text={reply} label="Copy reply" /> : null}
      </div>
      {reply ? <details><summary className="cursor-pointer text-sm text-muted">Preview reply</summary><pre className="mt-2 whitespace-pre-wrap rounded-lg bg-surface2 p-3 text-sm">{reply}</pre></details> : <p className="text-xs text-muted">Create a template below to prepare replies.</p>}
      <p className="text-xs text-muted" aria-hidden="true">{msg}</p>
      <LiveRegion message={msg} />
    </li>
  );
}

export function InquiryInbox({ inquiries, templates: initialTemplates, charityName }: { inquiries: InquiryView[]; templates: MessageTemplate[]; charityName: string }) {
  const [templates, setTemplates] = useState(initialTemplates);
  const [editing, setEditing] = useState<MessageTemplate | undefined>();
  const [result, setResult] = useState<ApiResult<unknown>>();
  const [pending, start] = useTransition();
  return (
    <div className="grid gap-6 lg:grid-cols-[2fr_1fr]">
      <section aria-labelledby="inbox-h" className="space-y-3">
        <h2 id="inbox-h" className="text-lg font-semibold">Inbox ({inquiries.length})</h2>
        <Banner tone="info">{RETENTION_NOTE}</Banner>
        {inquiries.length === 0 ? <p className="rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted">No inquiries yet. When a runner asks about one of your places, it appears here.</p> : (
          <ul className="space-y-3">{inquiries.map((i) => <InquiryRow key={i.id} inq={i} templates={templates} charityName={charityName} />)}</ul>
        )}
      </section>
      <section aria-labelledby="tpl-h" className="space-y-3">
        <h2 id="tpl-h" className="text-lg font-semibold">Message templates</h2>
        <ul className="space-y-2">
          {templates.map((t) => (
            <li key={t.id} className="rounded-lg border border-border bg-surface p-3">
              <p className="text-sm font-medium">{t.name}</p>
              <p className="line-clamp-2 text-xs text-muted">{t.body}</p>
              <Button type="button" variant="ghost" className="mt-1 min-h-9 px-2 text-xs" onClick={() => { setEditing(t); setResult(undefined); }}>Edit<span className="sr-only"> {t.name}</span></Button>
            </li>
          ))}
        </ul>
        <form
          key={editing?.id ?? "new"}
          className="space-y-3 rounded-xl border border-border bg-surface p-3"
          aria-label={editing ? "Edit template" : "New template"}
          onSubmit={(e) => {
            e.preventDefault();
            const fd = new FormData(e.currentTarget);
            const name = String(fd.get("name") ?? ""), body = String(fd.get("body") ?? "");
            start(async () => {
              try {
                const r = await saveTemplateAction(name, body, editing?.id);
                setResult(r);
                if (r.ok) {
                  const saved = r.data as MessageTemplate;
                  setTemplates((cur) => (cur.some((t) => t.id === saved.id) ? cur.map((t) => (t.id === saved.id ? saved : t)) : [...cur, saved]));
                  setEditing(undefined);
                }
              } catch { setResult({ ok: false, error: { code: "INTERNAL", message: "Could not save the template.", requestId: "client", retryable: true } }); }
            });
          }}
        >
          <h3 className="text-sm font-semibold">{editing ? "Edit template" : "New template"}</h3>
          <Field id="tpl-name" label="Name" error={result && !result.ok ? result.error.fieldErrors?.name?.[0] : undefined}><Input id="tpl-name" name="name" required maxLength={60} defaultValue={editing?.name ?? ""} /></Field>
          <Field id="tpl-body" label="Message" hint="Up to 1,500 characters. The runner's first name is added automatically." error={result && !result.ok ? result.error.fieldErrors?.body?.[0] : undefined}><Textarea id="tpl-body" name="body" required maxLength={1500} defaultValue={editing?.body ?? ""} /></Field>
          <div className="flex gap-2">
            <Button type="submit" disabled={pending}>{pending ? "Saving…" : "Save template"}</Button>
            {editing ? <Button type="button" variant="secondary" onClick={() => setEditing(undefined)}>Cancel</Button> : null}
          </div>
          <ResultNote result={result} okText="Template saved." />
        </form>
      </section>
    </div>
  );
}
