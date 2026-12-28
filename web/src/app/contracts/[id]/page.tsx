"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";

const API = process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:3001/api/v1";
type Session = { accessToken: string; refreshToken: string; user: { fullName: string; email: string } };
type Version = { id: string; version: number; fileName: string; processingStatus: string; createdAt: string };
type Contract = { id: string; title: string; counterparty?: string | null; expiryDate?: string | null; renewalDate?: string | null; noticePeriodDays?: number | null; status: string; versions: Version[] };
type Clause = { id: string; sequence: number; text: string; category: string; reviewStatus: string };
type Suggestion = { id: string; sequence: number; category: string; matchedEvidence: string; status: string };
type AuditRecord = { id: string; actorUserId: string; action: string; entityType: string; entityId: string; createdAt: string };
const categories = ["PAYMENT","TERMINATION","CONFIDENTIALITY","LIABILITY","INDEMNIFICATION","INTELLECTUAL_PROPERTY","DATA_PROTECTION","GOVERNING_LAW","RENEWAL","GENERAL"];

export default function ContractReviewPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const contractId = params.id;
  const [session, setSession] = useState<Session | null>(null);
  const [contract, setContract] = useState<Contract | null>(null);
  const [versionId, setVersionId] = useState("");
  const [clauses, setClauses] = useState<Clause[]>([]);
  const [nextClauseOffset, setNextClauseOffset] = useState<number | null>(null);
  const [nextTextOffset, setNextTextOffset] = useState<number | null>(null);
  const [totalCharacters, setTotalCharacters] = useState(0);
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [documentText, setDocumentText] = useState("");
  const [processing, setProcessing] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [auditLogs, setAuditLogs] = useState<AuditRecord[] | null>(null);

  const request = useCallback(async (path: string, init: RequestInit = {}, token?: string) => {
    const response = await fetch(API + path, { ...init, headers: { "Content-Type": "application/json", ...(token ? { Authorization: "Bearer " + token } : {}), ...init.headers } });
    const body = await response.json().catch(() => null);
    if (!response.ok) throw new Error(body?.message || "Request failed (" + response.status + ")");
    return body;
  }, []);

  const loadVersion = useCallback(async (token: string, selectedId: string) => {
    const [clauseData, suggestionData, textData] = await Promise.all([
      request(`/contracts/${contractId}/versions/${selectedId}/clauses?limit=200`, {}, token),
      request(`/contracts/${contractId}/versions/${selectedId}/suggestions`, {}, token),
      request(`/contracts/${contractId}/versions/${selectedId}/text?limit=20000`, {}, token),
    ]);
    setClauses(clauseData.clauses || []);
    setNextClauseOffset(clauseData.nextOffset ?? null);
    setSuggestions(suggestionData || []);
    setDocumentText(textData.text || "");
    setNextTextOffset(textData.nextOffset ?? null);
    setTotalCharacters(textData.totalCharacters ?? (textData.text || "").length);
    setProcessing(textData.version?.processingStatus || clauseData.processingStatus || "");
  }, [contractId, request]);

  const load = useCallback(async (token: string) => {
    const data = await request("/contracts/" + contractId, {}, token);
    setContract(data);
    const auditData = await request('/contracts/audit-logs?limit=20', {}, token).catch(() => null);
    setAuditLogs(Array.isArray(auditData) ? auditData : null);
    const first = data.versions?.[0];
    if (first) { setVersionId(first.id); await loadVersion(token, first.id); }
  }, [contractId, loadVersion, request]);

  useEffect(() => {
    const saved = sessionStorage.getItem("clausely-session");
    if (!saved) { router.replace("/"); return; }
    try { const parsed = JSON.parse(saved) as Session; setSession(parsed); void load(parsed.accessToken).catch(e => setError(e instanceof Error ? e.message : "Could not load contract.")); }
    catch { router.replace("/"); }
  }, [load, router]);

  async function chooseVersion(id: string) {
    if (!session) return;
    setVersionId(id); setBusy(true); setError("");
    try { await loadVersion(session.accessToken, id); }
    catch (e) { setError(e instanceof Error ? e.message : "Could not load version."); }
    finally { setBusy(false); }
  }

  async function loadMoreClauses() {
    if (!session || !versionId || nextClauseOffset === null) return;
    setBusy(true); setError("");
    try {
      const data = await request(`/contracts/${contractId}/versions/${versionId}/clauses?offset=${nextClauseOffset}&limit=200`, {}, session.accessToken);
      setClauses(current => [...current, ...(data.clauses || [])]);
      setNextClauseOffset(data.nextOffset ?? null);
    } catch (e) { setError(e instanceof Error ? e.message : "Could not load more clauses."); }
    finally { setBusy(false); }
  }

  async function loadMoreText() {
    if (!session || !versionId || nextTextOffset === null) return;
    setBusy(true); setError("");
    try {
      const data = await request(`/contracts/${contractId}/versions/${versionId}/text?offset=${nextTextOffset}&limit=20000`, {}, session.accessToken);
      setDocumentText(current => current + (data.text || ""));
      setNextTextOffset(data.nextOffset ?? null);
    } catch (e) { setError(e instanceof Error ? e.message : "Could not load more document text."); }
    finally { setBusy(false); }
  }

  async function updateContractDates(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!session || !contract) return;
    const form = new FormData(event.currentTarget);
    const expiryDate = String(form.get("expiryDate") || "");
    const renewalDate = String(form.get("renewalDate") || "");
    const noticeValue = String(form.get("noticePeriodDays") || "");
    const body = { ...(expiryDate ? { expiryDate } : {}), ...(renewalDate ? { renewalDate } : {}), ...(noticeValue !== "" ? { noticePeriodDays: Number(noticeValue) } : {}) };
    if (!Object.keys(body).length) { setError("Enter at least one date or notice period."); return; }
    setBusy(true); setError(""); setNotice("");
    try {
      const updated = await request("/contracts/" + contractId, { method: "PATCH", body: JSON.stringify(body) }, session.accessToken);
      setContract(current => current ? { ...current, ...updated } : current);
      setNotice("Contract dates and notice period saved.");
    } catch (e) { setError(e instanceof Error ? e.message : "Could not update contract dates."); }
    finally { setBusy(false); }
  }
  async function uploadVersion(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!session || !selectedFile) return;
    if (selectedFile.type !== "application/pdf" && !selectedFile.name.toLowerCase().endsWith(".pdf")) {
      setError("Choose a PDF document.");
      return;
    }
    const data = new FormData();
    data.append("file", selectedFile);
    setBusy(true); setError(""); setNotice("");
    try {
      const response = await fetch(API + "/contracts/" + contractId + "/versions/upload", {
        method: "POST",
        headers: { Authorization: "Bearer " + session.accessToken },
        body: data,
      });
      const result = await response.json().catch(() => null);
      if (!response.ok) throw new Error(result?.message || "Document upload failed.");
      setSelectedFile(null);
      setNotice("PDF uploaded. Document processing has been queued.");
      await load(session.accessToken);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not upload document.");
    } finally { setBusy(false); }
  }

  async function decideSuggestion(suggestion: Suggestion, status: "ACCEPTED" | "REJECTED") {
    if (!session || !versionId) return;
    setBusy(true); setError(""); setNotice("");
    try {
      await request(`/contracts/${contractId}/versions/${versionId}/suggestions/${suggestion.id}/decision`, { method: "PATCH", body: JSON.stringify({ status }) }, session.accessToken);
      setNotice("Suggestion " + status.toLowerCase() + ".");
      await loadVersion(session.accessToken, versionId);
    } catch (e) { setError(e instanceof Error ? e.message : "Could not save suggestion decision."); }
    finally { setBusy(false); }
  }

  async function reviewClause(clause: Clause, category: string, reviewStatus: "CONFIRMED" | "REJECTED") {
    if (!session || !versionId) return;
    setBusy(true); setError(""); setNotice("");
    try {
      await request(`/contracts/${contractId}/versions/${versionId}/clauses/${clause.id}/review`, { method: "PATCH", body: JSON.stringify({ category, reviewStatus }) }, session.accessToken);
      setNotice("Clause review saved.");
      await loadVersion(session.accessToken, versionId);
    } catch (e) { setError(e instanceof Error ? e.message : "Could not save clause review."); }
    finally { setBusy(false); }
  }

  if (!contract) return <main className="app"><section className="main"><a href="/">Back to workspace</a><h1>Contract review</h1>{error ? <p className="error" role="alert">{error}</p> : <p className="muted">Loading contract workspace…</p>}</section></main>;

  return <main className="app"><aside className="sidebar"><a className="logo" href="/">CLAUSELY</a><p className="eyebrow">CONTRACT WORKSPACE</p><nav aria-label="Contract navigation"><a className="nav" href="/">Overview</a><a className="nav active" href="#review">Clause review</a></nav><div className="profile"><span className="muted">{session?.user.email}</span><a href="/">Return to contracts</a></div></aside><section className="main" id="review">
    <header className="top"><div><p className="eyebrow">CONTRACT / REVIEW</p><h1>{contract.title}</h1><p className="muted">{contract.counterparty || "Counterparty not specified"} · {contract.status.replaceAll("_"," ")}</p></div><a className="button-link" href="/">All contracts</a></header>
    {error && <p className="error" role="alert">{error}</p>}{notice && <p className="success" role="status">{notice}</p>}
    <section className="panel"><div className="section-head"><div><h3>Renewal and notice tracking</h3><p>Record dates supplied by your contract team. These fields are administrative reminders, not legal interpretation.</p></div></div>
      <form className="form" onSubmit={updateContractDates}>
        <label>Expiry date<input type="date" name="expiryDate" defaultValue={contract.expiryDate?.slice(0,10) || ""} /></label>
        <label>Renewal date<input type="date" name="renewalDate" defaultValue={contract.renewalDate?.slice(0,10) || ""} /></label>
        <label>Notice period (days)<input type="number" name="noticePeriodDays" min="0" max="3650" step="1" defaultValue={contract.noticePeriodDays ?? ""} /></label>
        <button className="primary" disabled={busy}>Save contract dates</button>
      </form>
    </section>
    <section className="panel"><div className="section-head"><div><h3>Document versions</h3><p>Choose a processed PDF version to inspect its extracted content.</p></div><span className="tag">{processing || "NO VERSION"}</span></div>
      <form className="form upload-form" onSubmit={uploadVersion}>
        <label>Upload a new PDF version<input type="file" accept="application/pdf,.pdf" onChange={e=>setSelectedFile(e.target.files?.[0]||null)} required /></label>
        <p className="muted">PDF only. Maximum file size: 25 MB.</p>
        <button className="primary" disabled={busy || !selectedFile}>{busy ? "Uploading…" : "Upload document version"}</button>
      </form>
      {contract.versions.length ? <div className="version-list">{contract.versions.map(v=><button key={v.id} className={versionId===v.id?"version-choice selected":"version-choice"} onClick={()=>void chooseVersion(v.id)} disabled={busy}><strong>Version {v.version}</strong><span>{v.fileName}</span><small>{v.processingStatus} · {new Date(v.createdAt).toLocaleString()}</small></button>)}</div> : <p className="empty">No document version has been uploaded. Upload a PDF from the contract overview.</p>}
    </section>
    {versionId && <div className="columns review-columns">
      <section className="panel"><div className="section-head"><div><h3>Clause suggestions</h3><p>Automated classifications are provisional until a reviewer accepts them.</p></div><span className="count">{suggestions.filter(s=>s.status==="PENDING").length} pending</span></div>
        {suggestions.length ? suggestions.map(s=><article className="review-item" key={s.id}><div className="section-head"><strong>Clause {s.sequence} · {s.category.replaceAll("_"," ")}</strong><span className="tag">{s.status}</span></div><p>{s.matchedEvidence}</p>{s.status==="PENDING"&&<div className="actions"><button className="primary" disabled={busy} onClick={()=>void decideSuggestion(s,"ACCEPTED")}>Accept suggestion</button><button className="secondary" disabled={busy} onClick={()=>void decideSuggestion(s,"REJECTED")}>Reject</button></div>}</article>) : <p className="empty">No suggestions are available for this version yet.</p>}
      </section>
      <section className="panel"><div className="section-head"><div><h3>Reviewed clauses</h3><p>Confirm or reject classifications with a human review decision.</p></div><span className="count">{clauses.length} loaded</span></div>
        {clauses.length ? clauses.map(c=><ClauseReviewItem key={c.id} clause={c} busy={busy} onReview={reviewClause}/>) : <p className="empty">Clause segments will appear after document extraction completes.</p>}{nextClauseOffset !== null && <button className="secondary" disabled={busy} onClick={()=>void loadMoreClauses()}>Load more clauses</button>}
      </section>
    </div>}
    {auditLogs !== null && <section className="panel"><div className="section-head"><div><h3>Organization activity</h3><p>Recent contract and review actions recorded for this workspace.</p></div><span className="count">{auditLogs.length} events</span></div>{auditLogs.length ? <div className="audit-list">{auditLogs.map(record=><article className="audit-row" key={record.id}><div><strong>{record.action.replaceAll("_"," ")}</strong><small>{record.entityType} · {record.entityId}</small></div><div><span>{record.actorUserId}</span><small>{new Date(record.createdAt).toLocaleString()}</small></div></article>)}</div> : <p className="empty">No organization activity has been recorded yet.</p>}</section>}
    <section className="panel"><div className="section-head"><div><h3>Extracted document text</h3><p>Read-only text extracted from the selected PDF version.</p></div><span className="count">{documentText.length.toLocaleString()} of {totalCharacters.toLocaleString()} characters</span></div><pre className="document-text">{documentText || "Text is not available yet. Confirm that the PDF processing worker is running and the document is text-readable."}</pre>{nextTextOffset !== null && <button className="secondary" disabled={busy} onClick={()=>void loadMoreText()}>Load next 20,000 characters</button>}</section>
    <footer className="footer"><a href="/privacy">Privacy</a><a href="/terms">Terms</a><a href="/">Workspace</a></footer>
  </section></main>;
}

function ClauseReviewItem({ clause, busy, onReview }: { clause: Clause; busy: boolean; onReview: (clause: Clause, category: string, status: "CONFIRMED" | "REJECTED") => void }) {
  const [category, setCategory] = useState(clause.category === "UNCLASSIFIED" ? "GENERAL" : clause.category);
  return <article className="review-item"><div className="section-head"><strong>Clause {clause.sequence}</strong><span className="tag">{clause.reviewStatus}</span></div><p className="clause-copy">{clause.text}</p><label>Classification<select value={category} onChange={e=>setCategory(e.target.value)}>{categories.map(c=><option key={c} value={c}>{c.replaceAll("_"," ")}</option>)}</select></label><div className="actions"><button className="primary" disabled={busy} onClick={()=>onReview(clause,category,"CONFIRMED")}>Confirm review</button><button className="secondary" disabled={busy} onClick={()=>onReview(clause,category,"REJECTED")}>Reject classification</button></div></article>;
}
