import type {
  FixtureDataset, ListingRow, RaceSeriesRow, RaceEditionRow, RaceEventRow, CharityRow, CharityProgramRow,
} from "@/contract/models";

export type DatasetIndex = {
  ds: FixtureDataset;
  listingById: Map<string, ListingRow>;
  listingBySlug: Map<string, ListingRow>;
  seriesById: Map<string, RaceSeriesRow>;
  seriesBySlug: Map<string, RaceSeriesRow>;
  editionById: Map<string, RaceEditionRow>;
  eventById: Map<string, RaceEventRow>;
  charityById: Map<string, CharityRow>;
  charityBySlug: Map<string, CharityRow>;
  programById: Map<string, CharityProgramRow>;
  [k: string]: unknown;
};

function by<T>(rows: T[], key: (r: T) => string): Map<string, T> {
  const m = new Map<string, T>();
  for (const r of rows) m.set(key(r), r);
  return m;
}

export function indexDataset(ds: FixtureDataset): DatasetIndex {
  return {
    ds,
    listingById: by(ds.listings, (r) => r.id),
    listingBySlug: by(ds.listings, (r) => r.slug),
    seriesById: by(ds.series, (r) => r.id),
    seriesBySlug: by(ds.series, (r) => r.slug),
    editionById: by(ds.editions, (r) => r.id),
    eventById: by(ds.events, (r) => r.id),
    charityById: by(ds.charities, (r) => r.id),
    charityBySlug: by(ds.charities, (r) => r.slug),
    programById: by(ds.programs, (r) => r.id),
  };
}

export type ListingCtx = {
  program: CharityProgramRow; charity: CharityRow; event: RaceEventRow; edition: RaceEditionRow; series: RaceSeriesRow;
};

/** Resolve the referential chain of a listing; throws on a dangling reference (data bug). */
export function ctxOf(idx: DatasetIndex, l: ListingRow): ListingCtx {
  const program = idx.programById.get(l.programId);
  const event = idx.eventById.get(l.eventId);
  const charity = program ? idx.charityById.get(program.charityId) : undefined;
  const edition = event ? idx.editionById.get(event.editionId) : undefined;
  const series = edition ? idx.seriesById.get(edition.seriesId) : undefined;
  if (!program || !event || !charity || !edition || !series) throw new Error(`Dangling reference for listing ${l.id}`);
  return { program, charity, event, edition, series };
}

/** Deterministic "now" for functions whose frozen signature has no `now` (latest timestamp in the dataset). */
export function datasetClock(idx: DatasetIndex): string {
  let max = 0;
  for (const l of idx.ds.listings) {
    for (const s of [l.createdAt, l.lastConfirmedAt]) {
      const t = s ? Date.parse(s) : 0;
      if (t > max) max = t;
    }
  }
  return new Date(max || 0).toISOString();
}
