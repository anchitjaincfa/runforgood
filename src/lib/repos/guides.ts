import "server-only";
import type { GuideView } from "@/contract/read-models";
import { buildDataset } from "@/fixtures";

const UPDATED = "2026-10-05";
const VERIFY = "This is general information, not advice about any specific charity or race. Confirm every detail with the charity and the official race website before you commit.";
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

type Guide = GuideView;

const HOW: Guide = {
  slug: "how-charity-spots-work", topic: "how-charity-spots-work", title: "How charity running spots work",
  description: "A plain-language overview of the ways people get into big races, and where charity places fit.", updatedAt: UPDATED,
  sections: [
    { heading: "The basic idea", body: "Many popular races have more people who want to run than there are places. To widen access, some races work with charities. A charity is given a number of entries, and it offers them to runners who agree to raise money for its work. Details differ from race to race and from year to year, so treat everything here as a starting point and confirm with the race." },
    { heading: "Four common routes into a race", body: "General lottery: you enter a draw, and entries are awarded by chance. Charity place: you apply to a charity, which chooses runners and sets a fundraising commitment. Time qualifying: some races accept runners who have met a published time standard in an earlier race. Tour operators and other packages: some races allow travel companies or clubs to sell entries bundled with other services, often at a higher total cost. Not every race offers every route." },
    { heading: "What a charity place usually involves", body: "You apply or register interest with the charity, the charity decides whether it has a place for you, and you agree to a fundraising commitment. The charity may ask for a registration fee, a deposit or a fundraising minimum. Some charities run interviews or ask for a short statement of why you want to run for them. Others accept runners in the order they apply. Ask the charity which of these applies." },
    { heading: "Where Run for Good fits", body: "Run for Good is an independent directory that gathers public information about charity places and labels how recently and how well each listing has been checked. It does not sell entries, hold places or process payments. You always apply with the charity directly. Read the methodology page to see how listings are sourced and labelled." },
    { heading: "Questions to ask before you apply", body: "Is the place confirmed or does the charity choose runners? What is the fundraising minimum, and is it a goal or a liability? Is there a registration fee, and is it refundable? What is the deadline? What support does the charity give you? What happens if you are injured or cannot run? " + VERIFY },
  ],
  faq: [
    { q: "Is a charity place certain?", a: "Not necessarily. Some charities hold confirmed entries, many choose runners through an application, and some only collect interest. The listing type tells you which, and you should confirm with the charity." },
    { q: "Does Run for Good sell spots?", a: "No. We do not sell bibs or hold places. We list public information and link you to each charity." },
    { q: "Do all races offer charity places?", a: "No. Whether a race has charity partners, and how many, is decided by the race. Check the official site." },
    { q: "Can I run for any charity?", a: "Only for charities that hold places with that race, unless the race says otherwise. Ask the race." },
  ],
};

const MINIMUMS: Guide = {
  slug: "fundraising-minimums", topic: "fundraising-minimums", title: "Fundraising minimums: what you are agreeing to",
  description: "The difference between a fundraising goal and a liability, what shortfall policies can look like, and what to ask first.", updatedAt: UPDATED,
  sections: [
    { heading: "Minimum, goal and fee are different things", body: "A fundraising minimum is the amount a charity asks you to raise. A registration fee, if there is one, is a separate payment, often made up front. A goal is an aspiration with no consequence if you miss it. The wording matters, so read it closely and ask the charity to clarify anything vague." },
    { heading: "Liability versus goal", body: "Some charities treat the minimum as a liability: if you raise less, you may be asked to pay the difference yourself. Others treat it as a target and take nothing further if you fall short. Run for Good shows whether a listing says the minimum is a liability. When a listing is silent, treat that as unknown, not as safe." },
    { heading: "Shortfall policies", body: "Charities handle a shortfall in different ways. Some charge the remainder to a card on file, some send an invoice, some ask you to keep fundraising after race day, and some do nothing. The policy may also differ for illness or injury. Ask for the policy in writing and keep a copy." },
    { heading: "Where your own money fits", body: "Some charities accept a personal donation towards your own minimum and some do not, or count it differently. Ask whether self-donations count and whether donation platform fees reduce the total that counts towards your minimum." },
    { heading: "A practical checklist before committing", body: "Write down the minimum, the fee, the deadline to reach the minimum, and whether the amount is a liability. Ask what happens if you withdraw, if the race is cancelled or if you are injured. Work out roughly how many people you could ask and whether your plan is realistic. Our fundraising planner can help you think it through, but it is a calculator, not a promise of results." },
    { heading: "Red flags", body: "Be cautious if a charity will not put its policy in writing, asks for payment through an unusual channel, pressures you to decide immediately, or cannot explain what happens to funds you raise. If something feels wrong, walk away and use the report link on the listing. " + VERIFY },
  ],
  faq: [
    { q: "What if I do not reach the minimum?", a: "It depends on the charity. Some ask you to pay the difference, others do not. Get the policy in writing before you agree." },
    { q: "Can I pay the minimum myself?", a: "Policies differ. Some charities allow it, some do not count it. Ask them." },
    { q: "Is the registration fee part of the minimum?", a: "Usually it is separate, but confirm. Never assume." },
    { q: "What if the listing does not state a shortfall policy?", a: "Treat it as unknown and ask the charity directly." },
    { q: "Does Run for Good collect donations?", a: "No. Donations and fees are handled by the charity and its platforms, never by us." },
  ],
};

const AFTER: Guide = {
  slug: "after-the-lottery", topic: "after-the-lottery", title: "After the lottery: a calm decision checklist",
  description: "Did not get in, or got in but weighing your options? A step-by-step way to decide what to do next.", updatedAt: UPDATED,
  sections: [
    { heading: "First, breathe", body: "Missing a lottery result is common and says nothing about you as a runner. There may still be routes into the race, and there are always other races. You do not need to decide today." },
    { heading: "Step 1: Read the race's own rules", body: "On the official race website, find the pages for entry routes, charity partners, time qualifying and any official travel packages. Note each deadline. Rules change between years, so do not rely on last year's memory." },
    { heading: "Step 2: Check which routes are still open", body: "Charity partners sometimes keep taking applications after the lottery, but this varies, and many places fill. Use the board to see which listings were confirmed recently, and treat roster-only rows as a pointer to ask, not as an open spot." },
    { heading: "Step 3: Compare the real cost", body: "Add the registration fee, the fundraising minimum, travel, accommodation and training costs. A place that looks cheaper can cost more once everything is counted. Decide your own budget before you read any listing." },
    { heading: "Step 4: Check your timeline", body: "Count the weeks to race day and compare them with a training plan you trust. If the timeline is tight, a later race may be a better fit for your health and your fundraising." },
    { heading: "Step 5: Ask, then wait a day", body: "Contact the charity with your questions. When you have the answers, wait a day before you commit. If the answers are vague, that is information too." },
    { heading: "Other options", body: "Consider a different race in the series, a later year, a half marathon, or a local event that supports a cause you care about. " + VERIFY },
  ],
  faq: [
    { q: "Can I still get a charity place after the lottery?", a: "Sometimes. It depends on the race and the charity. Check each listing and confirm with the charity." },
    { q: "How fresh is the data?", a: "Each listing shows when it was last confirmed. Older listings are labelled aging or stale, and stale ones are hidden by default." },
    { q: "Should I join several charities' waiting lists?", a: "That is your decision. Be open with each charity, and be prepared to withdraw promptly from the others if you accept a place." },
  ],
};

const RACE_GENERIC: Guide = {
  slug: "race-guide", topic: "race-guide", title: "Choosing a race: what to compare",
  description: "A short framework for comparing races, with links to a guide for each race series on the board.", updatedAt: UPDATED,
  sections: [
    { heading: "What to compare", body: "Think about the season and your training window, the city and the cost of getting there, the entry routes the race offers, the number of charity partners, and the application deadlines. A race is more than its start line, so include the travel and the recovery." },
    { heading: "Facts versus things to verify", body: "Our race guides only state a race name, a city and the usual month shown in our demo data. Everything else, including the date, entry rules, fees and charity partners, is something to verify on the official site." },
    { heading: "Per-race guides", body: "Each race series on the board has its own short guide. Find them in the guides index. They explain what to check for that race, without claiming details we cannot back up." },
  ],
  faq: [{ q: "Are the race dates exact?", a: "Demo dates are illustrative. Verify the date on the official race site." }, { q: "Can I compare charity places across races?", a: "Yes. Use the board and compare tool, then confirm everything with each charity." }],
};

const GLOSSARY_TERMS: [string, string][] = [
  ["Charity place", "An entry that a race gives to a charity, which offers it to a runner who commits to fundraising."],
  ["Charity partner", "A charity that has an arrangement with a race to hold entries. The race decides who qualifies."],
  ["Confirmed entry", "A listing type where the charity says it holds an entry for you if you meet its terms. Confirm with the charity."],
  ["Application required", "A listing type where the charity chooses runners from applicants."],
  ["Interest form", "A listing type where you register interest only. No place is held for you."],
  ["Official roster only", "The race lists the charity as a partner, but we do not know whether it has places now. This is not an open spot."],
  ["Fundraising minimum", "The amount a charity asks you to raise."],
  ["Liability", "When a minimum is a liability, you may owe the difference yourself if you raise less."],
  ["Goal", "A fundraising target with no obligation attached."],
  ["Shortfall policy", "What the charity does if you raise less than the minimum."],
  ["Registration fee", "A payment, separate from fundraising, that some charities ask for."],
  ["General lottery", "A public draw where entries are awarded by chance."],
  ["Time qualifying", "An entry route for runners who have met a published time standard."],
  ["Tour operator package", "An entry sold together with travel services. Terms and costs vary."],
  ["Waitlist", "A list of people who may get a place if one becomes free."],
  ["Deadline", "The date by which an application or fundraising step is due. Confirm it with the charity."],
  ["Last confirmed", "When a source or a charity last confirmed the listing."],
  ["Fresh", "Confirmed within the last 14 days."],
  ["Aging", "Confirmed 15 to 30 days ago. Treat with extra care."],
  ["Stale", "Not confirmed for more than 30 days. Hidden by default."],
  ["Expired", "Past its end date or closed. Not shown as open."],
  ["Provenance", "Where a piece of information came from and how it was checked."],
  ["Community signal", "A report from a visitor, such as looks open. It is not verification."],
  ["Demo data", "Fictional or illustrative records used in this build. Always labelled."],
  ["Outbound link", "A link that takes you to the charity or race website, where you apply."],
];
const GLOSSARY: Guide = {
  slug: "glossary", topic: "glossary", title: "Glossary of charity race terms",
  description: "Plain-English definitions of the terms used on the board and in the guides.", updatedAt: UPDATED,
  sections: [{ heading: "Terms", body: GLOSSARY_TERMS.map(([t, d]) => `${t}: ${d}`).join("\n") }],
  faq: [{ q: "What does stale mean?", a: "The listing has not been confirmed for more than 30 days and is hidden by default." }, { q: "What does official roster only mean?", a: "The race names the charity, but we do not know if a place is currently available." }],
};

const FAQ_ITEMS: [string, string][] = [
  ["Do you sell bibs?", "No. Run for Good does not sell bibs, hold places or take payments. You apply with the charity directly."],
  ["Is this official?", "No. This is an independent, unofficial directory and is not affiliated with any race or charity."],
  ["Is this a real service?", "This build is a demo. Charities are fictional and the data is illustrative."],
  ["How do I know a listing is open?", "Check the trust label and the last-confirmed date, then confirm with the charity. We never claim a place is certain."],
  ["What does a roster-only listing mean?", "The race lists the charity as a partner, but availability is unknown. It is not counted as an open spot."],
  ["Do community signals verify a listing?", "No. They are visitor opinions and never change verification status."],
  ["Can a charity pay to rank higher?", "No. Paid placement never changes organic ranking. Any featured slot would be labelled Sponsored. Nothing is charged in this demo."],
  ["Is the fit score AI?", "No. Fit is a deterministic calculation from the filters you choose, and we show its reasons."],
  ["Do alerts really email me?", "In this demo, emails go to a sink. In a live build, you would confirm your email first and could unsubscribe at any time."],
  ["How do I delete my data?", "Use the manage link in any alert email to export or delete your data. See the privacy page."],
  ["How do I report a wrong listing?", "Use Report a problem on the listing or the report page. A person reviews reports."],
  ["How often is data updated?", "Each listing shows when it was last confirmed. Fresh means 14 days or fewer."],
  ["Why are some listings hidden?", "Stale listings, not confirmed for over 30 days, are hidden by default. You can include them in the filters."],
  ["Can I run for a charity that is not listed?", "Possibly. Ask the race which charities hold places."],
  ["Do I have to fundraise?", "Charity places usually require it. Confirm the amount and the policy with the charity."],
  ["What if I cannot run after I commit?", "Ask the charity about deferrals, transfers and fees before you commit."],
  ["Does the site work offline?", "Saved listings may be available offline, but they may be out of date. Always check the listing again before acting."],
  ["Who runs this?", "This demo is a prototype. A contact address is a placeholder."],
];
const FAQ: Guide = {
  slug: "faq", topic: "faq", title: "Frequently asked questions",
  description: "Quick answers about the board, trust labels, alerts and your data.", updatedAt: UPDATED,
  sections: [
    { heading: "About this demo", body: "This build uses fictional demo charities and illustrative data. Nothing here is an offer to sell a race entry." },
    { heading: "Where to learn more", body: "See the methodology page for how listings are labelled, the guides for how charity places work, and the privacy page for how data is handled." },
  ],
  faq: FAQ_ITEMS.map(([q, a]) => ({ q, a })),
};

function raceGuides(): Guide[] {
  const ds = buildDataset();
  return ds.series.map((s) => {
    const eds = ds.editions.filter((e) => e.seriesId === s.id).sort((a, b) => a.startAt.localeCompare(b.startAt));
    const first = eds[0];
    const month = first ? MONTHS[new Date(first.startAt).getUTCMonth()] : undefined;
    const where = `${s.name} takes place in ${s.city}`;
    const when = month ? `${where}, and our demo data places it around ${month}. That month is illustrative; the real date can differ.` : `${where}. We do not list a month for it.`;
    return {
      slug: `race-guide-${s.slug}`, topic: "race-guide" as const, title: `${s.name}: what to check`,
      description: `A short checklist for researching charity places at the ${s.name} in ${s.city}.`, updatedAt: UPDATED,
      sections: [
        { heading: "What we state", body: when },
        { heading: "What to verify on the official site", body: "Verify the exact date, the entry routes, whether the race has charity partners, how many places they hold, the entry rules and any fees on the official site. We do not state those details here because we cannot back them up." },
        { heading: "What to ask a charity", body: "Ask whether it holds a place for this race, whether the place is confirmed or chosen by application, the fundraising minimum, whether it is a liability, the deadline and the support you would receive. " + VERIFY },
      ],
      faq: [
        { q: `Does ${s.name} have charity places?`, a: "Check the official site. Whether it has charity partners, and how many, is decided by the race." },
        { q: "Is the month on this page exact?", a: "No. It is illustrative demo data. Verify the date on the official site." },
      ],
    };
  });
}

/** Editorial guide content served by getGuide/listGuides (fixture adapter). General explainers only; no real-charity claims. */
export const GUIDES: GuideView[] = [HOW, MINIMUMS, AFTER, RACE_GENERIC, ...raceGuides(), GLOSSARY, FAQ];
