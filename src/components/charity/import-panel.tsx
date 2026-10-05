"use client";
import { useRef, useState, useTransition } from "react";
import { Banner } from "@/components/ui/banner";
import { Button } from "@/components/ui/button";
import { Field, Textarea } from "@/components/ui/field";
import { Table, Td, Th } from "@/components/ui/table";
import { LiveRegion } from "@/components/system/live-region";
import { commitImportAction, stageImportAction } from "@/app/dashboard/charity/actions";
import type { ApiResult } from "@/contract/result";
import type { ImportView } from "@/contract/read-models";
import { csvTemplate, IMPORT_COLUMN_NOTES, IMPORT_COLUMNS, IMPORT_MAX_ROWS, rowSummary } from "./logic";
import { ResultNote } from "./result-note";

const SHOWN = ["eventid", "currency", "minimumminor", "applyurl"];

export function ImportPanel({ sampleEventId }: { sampleEventId?: string }) {
  const [csv, setCsv] = useState("");
  const [staged, setStaged] = useState<ImportView>();
  const [error, setError] = useState<string>();
  const [commit, setCommit] = useState<ApiResult<unknown>>();
  const [msg, setMsg] = useState("");
  const [pending, start] = useTransition();
  const fileRef = useRef<HTMLInputElement>(null);

  function downloadTemplate() {
    const blob = new Blob([csvTemplate(sampleEventId)], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = "run-for-good-listings-template.csv";
    document.body.appendChild(a); a.click(); a.remove();
    URL.revokeObjectURL(url);
  }
  function onFile(f: File | undefined) {
    if (!f) return;
    const reader = new FileReader();
    reader.onload = () => setCsv(typeof reader.result === "string" ? reader.result : "");
    reader.onerror = () => setError("Could not read that file.");
    reader.readAsText(f);
  }
  function stage() {
    setError(undefined); setCommit(undefined); setStaged(undefined);
    start(async () => {
      try {
        const r = await stageImportAction(csv);
        if (!r.ok) { setError(r.error.fieldErrors?.csv?.[0] ?? r.error.message); setMsg("Could not review the file."); return; }
        const v = r.data as ImportView;
        setStaged(v);
        const s = rowSummary(v.rows);
        setMsg(`Reviewed ${v.rows.length} rows: ${s.valid} ready, ${s.invalid} with errors.`);
      } catch { setError("Could not review the file. Please try again."); }
    });
  }
  function doCommit() {
    if (!staged) return;
    start(async () => {
      try { setCommit(await commitImportAction(staged.id)); } catch { setCommit({ ok: false, error: { code: "INTERNAL", message: "Could not import.", requestId: "client", retryable: true } }); }
    });
  }
  const s = staged ? rowSummary(staged.rows) : undefined;

  return (
    <div className="space-y-6">
      <section aria-labelledby="cols-h" className="space-y-2">
        <h2 id="cols-h" className="text-lg font-semibold">1. Get the template</h2>
        <p className="text-sm text-muted">Columns the importer reads (header names are case-insensitive; no commas inside a cell; up to {IMPORT_MAX_ROWS} rows). Only the first four are checked; the rest are carried through for you to fix in the editor.</p>
        <Table caption="CSV columns">
          <thead><tr><Th>Column</Th><Th>Rule</Th></tr></thead>
          <tbody>{IMPORT_COLUMNS.map((c) => <tr key={c}><Td><code>{c}</code></Td><Td>{IMPORT_COLUMN_NOTES[c]}</Td></tr>)}</tbody>
        </Table>
        <Button type="button" variant="secondary" onClick={downloadTemplate}>Download CSV template</Button>
      </section>

      <section aria-labelledby="up-h" className="space-y-3">
        <h2 id="up-h" className="text-lg font-semibold">2. Paste or upload your CSV</h2>
        <div>
          <label htmlFor="csv-file" className="block text-sm font-medium">Upload a .csv file</label>
          <input id="csv-file" ref={fileRef} type="file" accept=".csv,text/csv,text/plain" className="mt-1 block min-h-10 text-sm" onChange={(e) => onFile(e.target.files?.[0])} />
        </div>
        <Field id="csv-text" label="Or paste CSV text" hint="The file is read in your browser and sent only when you press Review.">
          <Textarea id="csv-text" rows={8} value={csv} onChange={(e) => setCsv(e.target.value)} className="font-mono text-xs" spellCheck={false} />
        </Field>
        <Button type="button" onClick={stage} disabled={pending || !csv.trim()} aria-busy={pending || undefined}>{pending ? "Working…" : "Review rows"}</Button>
        {error ? <Banner tone="bad">{error}</Banner> : null}
      </section>

      {staged && s ? (
        <section aria-labelledby="rev-h" className="space-y-3">
          <h2 id="rev-h" className="text-lg font-semibold">3. Review</h2>
          <p className="text-sm">{staged.rows.length} rows: <strong>{s.valid} ready</strong>, <strong>{s.invalid} with errors</strong> (rows with errors are skipped).</p>
          <Table caption="Import review">
            <thead><tr><Th>Row</Th>{SHOWN.map((c) => <Th key={c}>{c}</Th>)}<Th>Result</Th></tr></thead>
            <tbody>
              {staged.rows.map((r) => (
                <tr key={r.rowNumber}>
                  <Td>{r.rowNumber}</Td>
                  {SHOWN.map((c) => <Td key={c} className="max-w-48 break-words">{r.listing[c] === undefined ? "—" : String(r.listing[c])}</Td>)}
                  <Td>
                    {r.errors.length === 0 && r.warnings.length === 0 ? <span>OK</span> : null}
                    {r.errors.map((m) => <p key={m} className="text-bad"><strong>Error:</strong> {m}</p>)}
                    {r.warnings.map((m) => <p key={m} className="text-warn"><strong>Warning:</strong> {m}</p>)}
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
          <Banner tone="info">Imported listings are never marked verified. They start as unverified until your team confirms them.</Banner>
          <Button type="button" onClick={doCommit} disabled={pending || s.valid === 0}>Import {s.valid} ready row{s.valid === 1 ? "" : "s"}</Button>
          <ResultNote result={commit} okText={commit?.ok ? `Imported ${(commit.data as { created: number }).created} listing(s).` : ""} />
        </section>
      ) : null}
      <LiveRegion message={msg} />
    </div>
  );
}
