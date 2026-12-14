import { ExternalLink, LockKeyhole, MailCheck } from 'lucide-react';
import { PageHeader } from '../components/Ui';

export function AccountsPage() {
  return (
    <>
      <PageHeader
        title="Gmail connection"
        description="Gmail OAuth remains an operator-only local setup for the MVP."
      />
      <section className="panel max-w-3xl p-6">
        <div className="flex gap-4">
          <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-blue-50 text-blue-600">
            <MailCheck />
          </span>
          <div>
            <h2 className="font-semibold">Use the local authorization CLI</h2>
            <p className="mt-1 text-sm leading-6 text-slate-600">
              Refresh tokens are never exposed in this browser. Configure a Desktop OAuth client,
              run
              <code className="mx-1 rounded bg-slate-100 px-1.5 py-0.5">
                npm --prefix functions run authorize:gmail
              </code>
              , then copy the resulting token into Secret Manager.
            </p>
          </div>
        </div>
        <div className="mt-6 grid gap-4 sm:grid-cols-2">
          <div className="rounded-lg border p-4">
            <LockKeyhole className="h-5 w-5 text-emerald-600" />
            <h3 className="mt-2 text-sm font-semibold">Stored server-side</h3>
            <p className="mt-1 text-xs leading-5 text-slate-500">
              Client ID, client secret, and refresh token are deployment-bound Gmail secrets.
            </p>
          </div>
          <div className="rounded-lg border p-4">
            <ExternalLink className="h-5 w-5 text-indigo-600" />
            <h3 className="mt-2 text-sm font-semibold">Operator-managed aliases</h3>
            <p className="mt-1 text-xs leading-5 text-slate-500">
              Configure verified Gmail send-as aliases and exact profile recipient aliases before
              enabling a profile.
            </p>
          </div>
        </div>
        <p className="mt-5 rounded-lg bg-amber-50 p-3 text-sm text-amber-800">
          An invalid grant requires operator intervention. Revoke the old grant, re-run consent,
          rotate the secret, and do not enable the scheduler until authorization is healthy.
        </p>
      </section>
    </>
  );
}
