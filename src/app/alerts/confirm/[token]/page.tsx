import type { Metadata } from "next";
import { FormShell, PageHeader } from "@/components/system";
import { ResultError } from "@/components/runner";
import { call } from "@/lib/repos";
import { InvalidLink } from "../../invalid-link";
import { ConfirmForm } from "./confirm-form";

export const metadata: Metadata = { title: "Confirm your alerts", robots: { index: false, follow: false } };

export default async function ConfirmAlertPage(props: PageProps<"/alerts/confirm/[token]">) {
  const { token } = await props.params;
  const check = await call("getAlertPrefs", { token });
  return (
    <>
      <PageHeader title="Confirm your alerts" subtitle="Double opt-in keeps your inbox safe: nobody can sign you up without your say-so." />
      {!check.ok && check.error.code !== "NOT_FOUND" && check.error.code !== "VALIDATION" ? <div className="mx-auto max-w-2xl px-4"><ResultError error={check.error} /></div> : !check.ok ? (
        <div className="mx-auto max-w-2xl px-4 pb-10"><InvalidLink /></div>
      ) : (
        <FormShell title="One last step"><ConfirmForm token={token} /></FormShell>
      )}
    </>
  );
}
