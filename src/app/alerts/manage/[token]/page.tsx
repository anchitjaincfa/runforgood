import type { Metadata } from "next";
import { PageHeader } from "@/components/system";
import { ResultError, hourLabel, maskEmail, summariseQuery } from "@/components/runner";
import { formatInTz } from "@/lib/engine";
import { call } from "@/lib/repos";
import { InvalidLink } from "../../invalid-link";
import { DeletePanel, ExportPanel, PrefsForm, UnsubscribeForm } from "./manage-client";

export const metadata: Metadata = { title: "Manage your alerts", robots: { index: false, follow: false } };

export default async function ManageAlertsPage(props: PageProps<"/alerts/manage/[token]">) {
  const { token } = await props.params;
  const res = await call("getAlertPrefs", { token });
  if (!res.ok) {
    const bad = res.error.code === "NOT_FOUND" || res.error.code === "VALIDATION";
    return (<><PageHeader title="Manage your alerts" /><div className="mx-auto max-w-2xl px-4 pb-10">{bad ? <InvalidLink /> : <ResultError error={res.error} />}</div></>);
  }
  const p = res.data;
  return (
    <>
      <PageHeader title="Manage your alerts" subtitle={<>Alerts for {maskEmail(p.email)}. {p.confirmedAt ? "Confirmed." : "Not confirmed yet, so nothing is being sent."}</>} />
      <div className="mx-auto max-w-2xl space-y-4 px-4 pb-10">
        <section aria-labelledby="al-q" className="rounded-xl border border-border bg-surface p-4">
          <h2 id="al-q" className="text-lg font-semibold">What you are following</h2>
          <p className="text-sm">{summariseQuery(p.query)}.</p>
          <p className="mt-1 text-xs text-muted">Currently {p.frequency}{p.quietHours ? `, quiet ${hourLabel(p.quietHours.startHour)} to ${hourLabel(p.quietHours.endHour)}` : ""}, timezone {p.timezone}.</p>
        </section>
        <PrefsForm token={token} prefs={p} />
        <section aria-labelledby="al-h" className="rounded-xl border border-border bg-surface p-4">
          <h2 id="al-h" className="text-lg font-semibold">Recent emails</h2>
          {p.history.length === 0 ? <p className="text-sm text-muted">No alert emails sent yet.</p> : (
            <ul className="mt-2 space-y-1 text-sm">{p.history.map((h, i) => <li key={`${h.sentAt}-${i}`}><time dateTime={h.sentAt}>{formatInTz(h.sentAt, p.timezone)}</time> · {h.reason}</li>)}</ul>
          )}
        </section>
        <UnsubscribeForm token={token} />
        <ExportPanel token={token} />
        <DeletePanel token={token} />
      </div>
    </>
  );
}
