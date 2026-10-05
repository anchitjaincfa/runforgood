import { describe, expect, it } from "vitest";
import { EMAIL_POLICY, EMAIL_TEMPLATES, DAILY_SEND_CAP } from "@/contract/email";
import { EMAIL_CATEGORY, type EmailCategory } from "@/contract/enums";
import { renderEmail, escapeHtml, type TemplateData, type EmailId } from "@/lib/email/templates";
import { canSend, idempotencyKey, recipientHash, sendBudget, HARD_SEND_CAP } from "@/lib/email/policy";
import { createOutbox, drain, enqueue, resendTransport, sinkTransport, MAX_ATTEMPTS, type EnqueueInput, type Transport } from "@/lib/email/outbox";

const XSS = "<script>alert(1)</script>";
const item = { slug: "demo-a", title: `Demo Charity A ${XSS}`, trustLabel: "Demo · Confirmed by charity · 3d ago", reason: "Deadline in 3 day(s)", deadlineLabel: "Oct 8", isDemo: true };
const FIX: { [K in EmailId]: TemplateData[K] } = {
  "magic-link": { token: "tok-123456789012345", expiresMinutes: 15 },
  "inquiry-receipt": { runnerName: XSS, listingTitle: XSS, listingSlug: "demo-a" },
  "alert-confirm": { alertId: "al-1", summary: XSS },
  "confirm-listing-request": { charityName: XSS, listingId: "ls-1", listingTitle: XSS },
  "listing-expiry-reminder": { charityName: XSS, listingId: "ls-1", listingTitle: XSS, daysSinceConfirmed: 12 },
  "report-resolution": { listingTitle: XSS, listingSlug: "demo-a", resolution: "resolved", note: XSS },
  "alert-daily-digest": { alertId: "al-1", day: "2026-10-05", items: [item] },
  "alert-deadline-digest": { alertId: "al-1", day: "2026-10-05", items: [item] },
  "outreach-charity-intro": { charityName: XSS, contactName: XSS, raceName: "Demo Marathon", senderName: "A Human" },
};

describe("templates", () => {
  for (const t of EMAIL_TEMPLATES) {
    it(`renders ${t.id} safely with text parity and footer`, () => {
      const r = renderEmail(t.id, FIX[t.id] as never);
      expect(r.subject.length).toBeGreaterThan(5);
      expect(r.subject).not.toMatch(/[\r\n]/);
      expect(r.html).not.toContain("<script>");
      expect(r.text).toContain("demo build");
      expect(r.html).toContain("demo build");
      expect(r.text).toContain("physical mailing address placeholder");
      expect(r.html).toContain("color-scheme");
      expect(r.html).not.toContain("<table");
      expect(r.category).toBe(t.category);
      const unsub = t.category === "subscription";
      expect(r.text.includes("Unsubscribe")).toBe(unsub);
      expect(!!r.headers?.["List-Unsubscribe"]).toBe(unsub);
    });
  }
  it("builds links from routes and demo tokens", () => {
    expect(renderEmail("alert-confirm", FIX["alert-confirm"]).text).toContain("/alerts/confirm/alert-al-1-demo0001");
    expect(renderEmail("confirm-listing-request", FIX["confirm-listing-request"]).text).toContain("/charity/confirm/confirm-ls-1-demo0001");
    const d = renderEmail("alert-daily-digest", FIX["alert-daily-digest"]);
    expect(d.headers?.["List-Unsubscribe-Post"]).toBe("List-Unsubscribe=One-Click");
    expect(d.text).toContain("[Demo listing]");
    expect(d.text).toContain("/spots/demo-a");
  });
  it("escapes html", () => { expect(escapeHtml(`<a href="x">&'`)).toBe("&lt;a href=&quot;x&quot;&gt;&amp;&#39;"); });
});

describe("policy matrix", () => {
  const sups = [{ global: false, categories: [] as string[] }, { global: true, categories: [] as string[] }, { global: false, categories: ["subscription", "service", "marketing"] }];
  for (const category of EMAIL_CATEGORY) {
    for (const consent of [true, false]) {
      for (const [i, suppression] of sups.entries()) {
        it(`${category} consent=${consent} sup#${i}`, () => {
          const d = canSend({ category, hasConfirmedConsent: consent, suppression });
          const p = EMAIL_POLICY[category];
          if (category === "manual_outreach") return expect(d).toEqual({ allowed: false, reason: "draft_only" });
          if (category === "transactional") return expect(d.allowed).toBe(true);
          if (suppression.global) return expect(d).toEqual({ allowed: false, reason: "suppressed_global" });
          if (p.requiresConfirmedConsent && !consent) return expect(d).toEqual({ allowed: false, reason: "no_consent" });
          expect(d.allowed).toBe(suppression.categories.includes(category) ? false : true);
        });
      }
    }
  }
});

describe("idempotency", () => {
  it("is stable, part-sensitive and validates parts", () => {
    const a = idempotencyKey("subscription", { alertId: "a", day: "2026-10-05" });
    expect(a).toMatch(/^[0-9a-f]{64}$/);
    expect(idempotencyKey("subscription", { day: "2026-10-05", alertId: "a" })).toBe(a);
    expect(idempotencyKey("subscription", { alertId: "a", day: "2026-10-06" })).not.toBe(a);
    expect(() => idempotencyKey("subscription", { alertId: "a" })).toThrow();
    expect(recipientHash("A@x.com ")).toBe(recipientHash("a@x.com"));
  });
});

describe("send budget", () => {
  const mk = (category: EmailCategory, n: number) => Array.from({ length: n }, (_, i) => ({ category, item: `${category}-${i}` }));
  it("defers lower priority first", () => {
    const items = [...mk("subscription", 60), ...mk("service", 20), ...mk("transactional", 20)];
    const { send, defer } = sendBudget(items, 0);
    expect(send).toHaveLength(DAILY_SEND_CAP);
    expect(defer.every((d) => d.category === "subscription")).toBe(true);
    expect(defer).toHaveLength(10);
  });
  it("transactional passes beyond the soft cap up to the hard cap", () => {
    const { send, defer } = sendBudget([...mk("subscription", 5), ...mk("transactional", 20)], DAILY_SEND_CAP);
    expect(send.filter((s) => s.category === "transactional")).toHaveLength(HARD_SEND_CAP - DAILY_SEND_CAP);
    expect(send.some((s) => s.category === "subscription")).toBe(false);
    expect(defer.length).toBe(15);
  });
});

const base = (key: string, over: Partial<EnqueueInput> = {}): EnqueueInput => ({ key, template: "magic-link", category: "transactional", to: "r@x.com", subject: "s", text: "t", html: "h", hasConfirmedConsent: false, ...over });

describe("outbox", () => {
  const NOW = "2026-10-05T12:00:00.000Z";
  it("dedupes by key", () => {
    const ob = createOutbox();
    expect(enqueue(ob, base("k1"), NOW).created).toBe(true);
    expect(enqueue(ob, base("k1"), NOW).created).toBe(false);
    expect(ob.messages).toHaveLength(1);
  });
  it("sends via sink, skips by policy, never auto-sends outreach", async () => {
    const ob = createOutbox();
    enqueue(ob, base("a"), NOW);
    enqueue(ob, base("b", { category: "subscription", hasConfirmedConsent: false }), NOW);
    enqueue(ob, base("c", { category: "manual_outreach" }), NOW);
    enqueue(ob, base("d", { category: "service" }), NOW);
    const sink = sinkTransport();
    const r = await drain(ob, NOW, DAILY_SEND_CAP, sink, { suppressionFor: () => ({ global: false, categories: [] }) });
    expect(r).toMatchObject({ sent: 2, skipped: 2 });
    expect(sink.sent.map((m) => m.key).sort()).toEqual(["a", "d"]);
    expect(ob.messages.find((m) => m.key === "c")?.skipReason).toBe("draft_only");
  });
  it("dead-letters after 3 failed attempts", async () => {
    const ob = createOutbox();
    enqueue(ob, base("x"), NOW);
    const bad: Transport = { async send() { return { ok: false, error: "boom" }; } };
    for (let i = 0; i < MAX_ATTEMPTS; i++) await drain(ob, NOW, 90, bad);
    expect(ob.messages[0]).toMatchObject({ status: "dead", attempts: 3, lastError: "boom" });
    const r = await drain(ob, NOW, 90, sinkTransport());
    expect(r.sent).toBe(0);
  });
  it("defers when over cap", async () => {
    const ob = createOutbox();
    for (let i = 0; i < 5; i++) enqueue(ob, base(`s${i}`, { category: "subscription", hasConfirmedConsent: true }), NOW);
    enqueue(ob, base("t"), NOW);
    const r = await drain(ob, NOW, 3, sinkTransport());
    expect(r.sent).toBe(3);
    expect(r.deferred).toBe(3);
    expect(ob.messages.find((m) => m.key === "t")?.status).toBe("sent");
  });
  it("resend transport posts with injected fetch", async () => {
    const calls: { url: string; init: RequestInit }[] = [];
    const f = (async (url: string, init: RequestInit) => { calls.push({ url, init }); return new Response(JSON.stringify({ id: "re_1" }), { status: 200 }); }) as unknown as typeof fetch;
    const ob = createOutbox();
    const { message } = enqueue(ob, base("r"), NOW);
    const res = await resendTransport("key_1", f).send(message);
    expect(res).toEqual({ ok: true, id: "re_1" });
    expect(calls[0]?.url).toBe("https://api.resend.com/emails");
    expect((calls[0]?.init.headers as Record<string, string>).Authorization).toBe("Bearer key_1");
    const fail = (async () => new Response("no", { status: 500 })) as unknown as typeof fetch;
    expect(await resendTransport("k", fail).send(message)).toEqual({ ok: false, error: "resend 500" });
    expect(() => resendTransport("")).toThrow();
  });
});
