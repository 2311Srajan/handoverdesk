"use client";
import { startTransition, useActionState, useEffect, useRef, useState, type ReactNode } from "react";
import type { State } from "./actions";

type Props = { action: (s: State, f: FormData) => Promise<State>; children?: ReactNode; label: string; main?: boolean; className?: string; hidden?: Record<string, string>; ariaLabel?: string };

/** A form that shows the server's message and blocks double clicks. */
export function ActionForm({ action, children, label, main, className, hidden, ariaLabel }: Props) {
  const [state, run, pending] = useActionState(action, undefined);
  const form = useRef<HTMLFormElement>(null), sent = useRef(false);
  // Clear the form only after success, so a mistake does not wipe what was typed.
  useEffect(() => {
    if (pending) sent.current = true;
    else if (sent.current) { sent.current = false; if (!state?.error) form.current?.reset(); }
  }, [pending, state]);
  return (
    <>
    <form ref={form} action={run} className={className} onSubmit={(e) => { e.preventDefault(); const data = new FormData(e.currentTarget); startTransition(() => run(data)); }}>
      {Object.entries(hidden ?? {}).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      {children}
      <button className={`btn ${main ? "btn-main" : ""}`} disabled={pending} aria-label={ariaLabel}>{label}</button>
      {state?.error && <p role="alert" className="mt-2 w-full rounded-md bg-hold px-3 py-2 font-medium">{state.error}</p>}
    </form>
    {/* Outside the form, so that clearing the form does not clear the link. */}
    {state?.invite && <InviteLink path={state.invite} />}
    </>
  );
}

function InviteLink({ path }: { path: string }) {
  const [url, setUrl] = useState(path), [copied, setCopied] = useState(false);
  useEffect(() => { setUrl(location.origin + path); setCopied(false); }, [path]);
  return (
    <div className="mt-3 w-full">
      <label className="font-semibold">Send this link to the client. It works once and is shown only now.
        <input readOnly className="field" value={url} onFocus={(e) => e.target.select()} />
      </label>
      <button type="button" className="btn mt-2" onClick={() => navigator.clipboard.writeText(url).then(() => setCopied(true), () => {})}>{copied ? "Copied" : "Copy link"}</button>
    </div>
  );
}
