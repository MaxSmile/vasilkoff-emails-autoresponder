import { Link2, Mail, Plus, RefreshCw, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Badge, ConfirmDialog, ErrorState, Loading, PageHeader, SuccessMessage } from '../components/Ui';
import { useAsyncResource } from '../hooks/useAsyncResource';
import { adminApi } from '../lib/api';
import { errorMessage, formatDate } from '../lib/format';
import type { EmailAccount } from '../lib/types';

export function AccountsPage() {
  const { data, loading, error, reload, setData } = useAsyncResource(adminApi.accounts);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string>();
  const [failure, setFailure] = useState<string>();
  const [revoking, setRevoking] = useState<EmailAccount | null>(null);
  async function connect() {
    setBusy(true); setFailure(undefined);
    try {
      const { url } = await adminApi.gmailAuthUrl();
      window.location.assign(url);
    } catch (caught) { setFailure(errorMessage(caught)); setBusy(false); }
  }
  async function revoke() {
    if (!revoking) return; setBusy(true);
    try { await adminApi.revokeAccount(revoking.id); setData((d) => ({ items: d?.items.filter((a) => a.id !== revoking.id) || [] }));
      setRevoking(null); setNotice('Gmail access was revoked and the account removed.'); }
    catch (caught) { setFailure(errorMessage(caught)); } finally { setBusy(false); }
  }
  if (loading) return <Loading />;
  if (error) return <ErrorState message={error} retry={() => void reload()} />;
  return <>
    <PageHeader title="Gmail accounts" description="Connect mailboxes with OAuth. Passwords are never collected by the admin app."
      actions={<button className="btn-primary" disabled={busy} onClick={() => void connect()}><Plus className="h-4 w-4" />Connect Gmail</button>} />
    {notice && <div className="mb-4"><SuccessMessage>{notice}</SuccessMessage></div>}
    {failure && <div role="alert" className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{failure}</div>}
    <div className="panel overflow-hidden"><div className="divide-y">{data?.items.map((account) =>
      <article key={account.id} className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center">
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-red-50 text-red-500"><Mail /></span>
        <div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2"><h2 className="truncate font-semibold">{account.name || account.email}</h2><Badge tone={account.enabled ? 'green' : 'slate'}>{account.enabled ? 'Connected' : 'Paused'}</Badge></div>
          <p className="mt-0.5 text-sm text-slate-500">{account.email}</p><p className="mt-1 text-xs text-slate-400">Last sync: {formatDate(account.lastSyncAt)}</p></div>
        <div className="flex gap-2"><button className="btn-secondary" onClick={() => void connect()} disabled={busy}><Link2 className="h-4 w-4" />Reauthorize</button>
          <button className="btn-secondary text-red-600" onClick={() => setRevoking(account)} aria-label={`Revoke ${account.email}`}><Trash2 className="h-4 w-4" /></button></div>
      </article>)}</div>
      {!data?.items.length && <div className="px-6 py-16 text-center"><RefreshCw className="mx-auto h-8 w-8 text-slate-300" /><h2 className="mt-4 font-semibold">No Gmail accounts connected</h2><p className="mt-1 text-sm text-slate-500">Connect Google mailboxes that should be monitored and answered.</p><button className="btn-primary mt-5" disabled={busy} onClick={() => void connect()}>Connect with Google</button></div>}
    </div>
    <div className="mt-4 rounded-xl border border-blue-100 bg-blue-50 p-4 text-sm leading-6 text-blue-800"><strong>OAuth and least privilege:</strong> Google credentials remain in the backend. Every callable request is independently authenticated and checked against an administrator allowlist or custom admin claim; Firebase sign-in alone does not grant admin access.</div>
    {revoking && <ConfirmDialog title={`Revoke ${revoking.email}?`} message="Monitoring and replies for this mailbox will stop. Its OAuth tokens will be revoked or deleted from secure server storage." confirmLabel="Revoke access" onClose={() => setRevoking(null)} onConfirm={() => void revoke()} busy={busy} />}
  </>;
}
