"use client";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/field";
import { inviteMemberAction } from "@/app/dashboard/charity/actions";
import type { ApiResult } from "@/contract/result";
import { ResultNote } from "./result-note";

export function InviteForm() {
  const [result, setResult] = useState<ApiResult<unknown>>();
  const [pending, start] = useTransition();
  return (
    <form
      className="space-y-3"
      aria-label="Invite a team member"
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        start(async () => {
          try { setResult(await inviteMemberAction(String(fd.get("email") ?? ""), String(fd.get("role") ?? ""))); } catch { setResult({ ok: false, error: { code: "INTERNAL", message: "Could not send the invitation.", requestId: "client", retryable: true } }); }
        });
      }}
    >
      <Field id="invite-email" label="Email" error={result && !result.ok ? result.error.fieldErrors?.email?.[0] : undefined}>
        <Input id="invite-email" name="email" type="email" required autoComplete="off" />
      </Field>
      <Field id="invite-role" label="Role" hint="Members manage listings and inquiries. Owners can also invite people and delete listings.">
        <Select id="invite-role" name="role" defaultValue="charity_member"><option value="charity_member">Member</option><option value="charity_owner">Owner</option></Select>
      </Field>
      <Button type="submit" disabled={pending}>{pending ? "Sending…" : "Send invitation"}</Button>
      <ResultNote result={result} okText="Invitation recorded. In the demo no email is sent." />
    </form>
  );
}
