import "server-only";
import type { GuideView } from "@/contract/read-models";

const UPDATED = "2026-10-05";
const NOTE = "Illustrative demo guidance. Always confirm details with the charity and the official race site.";

/** Editorial guide content served by getGuide/listGuides (fixture adapter). General explainers only; no real-charity claims. */
export const GUIDES: GuideView[] = [
  { slug: "how-charity-spots-work", topic: "how-charity-spots-work", title: "How charity running spots work", description: "What a charity place is, who offers them and what you commit to.", updatedAt: UPDATED,
    sections: [
      { heading: "The basic deal", body: "Many races let official charity partners hold a number of entries. A runner applies to the charity, commits to raise a minimum, and the charity secures the entry. " + NOTE },
      { heading: "What varies", body: "Minimums, deadlines, whether the minimum is a hard liability if you fall short, and whether the charity needs an application or interview all differ by charity and race." },
    ],
    faq: [{ q: "Is a charity place guaranteed?", a: "Only when the listing says guaranteed entry. Many are application-based." }, { q: "Does Run for Good sell spots?", a: "No. We list public information and link out to each charity; you apply with them directly." }] },
  { slug: "fundraising-minimums", topic: "fundraising-minimums", title: "Understanding fundraising minimums", description: "Minimums, registration fees and what happens if you fall short.", updatedAt: UPDATED,
    sections: [
      { heading: "Minimum versus fee", body: "The fundraising minimum is the amount you promise to raise. A registration fee may be separate. " + NOTE },
      { heading: "Shortfalls", body: "Some charities charge the remainder to your card if you do not reach the minimum; others do not. Ask before you commit and keep the answer in writing." },
    ],
    faq: [{ q: "Can I pay the minimum myself?", a: "Policies differ. Ask the charity." }, { q: "What if the listing does not state a shortfall policy?", a: "Treat it as unknown and ask." }] },
  { slug: "after-the-lottery", topic: "after-the-lottery", title: "Missed the lottery? What to do next", description: "Options once the general entry lottery has closed.", updatedAt: UPDATED,
    sections: [
      { heading: "Charity places", body: "Charity partners often keep applications open after the lottery. Check deadlines and last-confirmed dates on each listing. " + NOTE },
      { heading: "Other routes", body: "Guaranteed-time entries, tour operators and running-club places exist for some races. We show them as informational alternatives only." },
    ],
    faq: [{ q: "How fresh is the data?", a: "Each listing shows when it was last confirmed. Unconfirmed listings are labelled as such." }] },
  { slug: "race-guide", topic: "race-guide", title: "Choosing a race", description: "Compare marathons and half marathons by location, season and charity availability.", updatedAt: UPDATED,
    sections: [{ heading: "What to compare", body: "Date, location, fundraising minimums, number of charity partners and application deadlines. " + NOTE }],
    faq: [{ q: "Are the race dates exact?", a: "Demo dates are illustrative. Verify on the official race site." }] },
  { slug: "glossary", topic: "glossary", title: "Glossary", description: "Plain-English definitions of the terms used on the board.", updatedAt: UPDATED,
    sections: [{ heading: "Terms", body: "Guaranteed entry: the charity holds a confirmed entry for you. Application required: the charity chooses runners. Interest form: you register interest only. Official roster only: the race lists the charity, but we do not know current availability." }],
    faq: [{ q: "What does stale mean?", a: "The listing has not been confirmed for over 30 days and is hidden by default." }] },
  { slug: "faq", topic: "faq", title: "Frequently asked questions", description: "Quick answers about the board, alerts and your data.", updatedAt: UPDATED,
    sections: [{ heading: "About this demo", body: "This build uses fictional demo charities and illustrative data. Nothing you submit in preview is stored beyond a short-lived signed cookie." }],
    faq: [{ q: "Do alerts email me?", a: "Not in preview; emails go to a sink." }, { q: "Can I delete my data?", a: "Yes, from the alert management page using your token." }] },
];
