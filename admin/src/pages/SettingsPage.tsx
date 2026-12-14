import { Power, Save, ShieldAlert } from 'lucide-react';
import { useEffect, useState } from 'react';
import { ConfirmDialog, ErrorState, Loading, PageHeader, SuccessMessage } from '../components/Ui';
import { useAsyncResource } from '../hooks/useAsyncResource';
import { adminApi } from '../lib/api';
import { errorMessage } from '../lib/format';
import type { GlobalSettings } from '../lib/types';

export function SettingsPage() {
  const { data, loading, error, reload } = useAsyncResource(adminApi.globalSettings);
  const [form, setForm] = useState<GlobalSettings>();
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string>();
  const [failure, setFailure] = useState<string>();

  useEffect(() => {
    if (data) setForm({ ...data });
  }, [data]);

  async function save() {
    if (!form) return;
    setBusy(true);
    setFailure(undefined);
    try {
      const next = await adminApi.saveGlobalSettings(form);
      setForm(next);
      setConfirm(false);
      setMessage('Settings were saved in an audited server transaction.');
    } catch (caught) {
      setFailure(errorMessage(caught));
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <Loading />;
  if (error) return <ErrorState message={error} retry={() => void reload()} />;
  if (!form) return null;

  return (
    <>
      <PageHeader
        title="Automation settings"
        description="The kill switch, activation boundary, delivery mode, and bounded runtime controls."
      />
      {message && <SuccessMessage>{message}</SuccessMessage>}
      {failure && (
        <div role="alert" className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">
          {failure}
        </div>
      )}
      <form
        className="panel mt-5 space-y-6 p-6"
        onSubmit={(event) => {
          event.preventDefault();
          setConfirm(true);
        }}
      >
        <div className="grid gap-4 md:grid-cols-3">
          <label className="rounded-xl border p-4">
            <span className="flex items-center gap-2 text-sm font-semibold">
              <Power className="h-4 w-4" />
              Processor enabled
            </span>
            <input
              className="mt-4 h-4 w-4 accent-indigo-600"
              type="checkbox"
              checked={form.enabled}
              onChange={(event) => setForm({ ...form, enabled: event.target.checked })}
            />
          </label>
          <label className="rounded-xl border border-red-200 bg-red-50/50 p-4">
            <span className="flex items-center gap-2 text-sm font-semibold text-red-800">
              <ShieldAlert className="h-4 w-4" />
              Live sending
            </span>
            <input
              className="mt-4 h-4 w-4 accent-red-600"
              type="checkbox"
              checked={form.autoSend}
              onChange={(event) => setForm({ ...form, autoSend: event.target.checked })}
            />
            <span className="mt-2 block text-xs text-red-700">
              Unchecked means draft-only. Existing drafts are never sent.
            </span>
          </label>
          <div>
            <label className="label" htmlFor="activation">
              Activation timestamp (UTC)
            </label>
            <input
              id="activation"
              className="field"
              type="datetime-local"
              value={
                form.activationAt ? new Date(form.activationAt).toISOString().slice(0, 16) : ''
              }
              onChange={(event) =>
                setForm({
                  ...form,
                  activationAt: event.target.value
                    ? new Date(event.target.value).toISOString()
                    : null,
                })
              }
            />
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {(
            [
              ['replyDelayHours', 'Reply delay (hours)', 0, 168],
              ['maxEmailsPerRun', 'Eligible emails/run', 1, 25],
              ['maxExecutionSeconds', 'Execution deadline (seconds)', 30, 480],
              ['maxRetries', 'Maximum retries', 0, 10],
              ['maxAutoRepliesPerUnresolvedThread', 'Auto replies/thread', 0, 3],
              ['minConfidence', 'Minimum confidence', 0, 1],
              ['maxThreadMessages', 'Maximum thread messages', 1, 100],
              ['maxInputCharacters', 'Maximum input characters', 2000, 100000],
              ['maxDailyModelCalls', 'Daily model calls', 1, 10000],
            ] as const
          ).map(([key, label, min, max]) => (
            <div key={key}>
              <label className="label" htmlFor={key}>
                {label}
              </label>
              <input
                id={key}
                className="field"
                type="number"
                min={min}
                max={max}
                step={key === 'minConfidence' ? '0.01' : '1'}
                value={form[key]}
                onChange={(event) => setForm({ ...form, [key]: Number(event.target.value) })}
              />
            </div>
          ))}
        </div>
        <div>
          <label className="label" htmlFor="availability">
            Availability / defer wording
          </label>
          <textarea
            id="availability"
            className="field min-h-24"
            value={form.availabilityMessage}
            onChange={(event) => setForm({ ...form, availabilityMessage: event.target.value })}
          />
        </div>
        <div className="flex flex-wrap justify-between gap-3 border-t pt-5">
          <p className="max-w-2xl text-xs leading-5 text-slate-500">
            Schedule is deployment configuration: every 15 minutes in Etc/UTC. Activation and
            live-send changes require explicit confirmation.
          </p>
          <button className="btn-primary">
            <Save className="h-4 w-4" />
            Review and save
          </button>
        </div>
      </form>
      {confirm && (
        <ConfirmDialog
          title={form.autoSend ? 'Enable live-side settings?' : 'Save automation settings?'}
          message={
            form.autoSend
              ? 'Live sending is selected. Existing drafts remain drafts, and this change applies only to future decisions.'
              : 'The selected settings apply immediately to future runs. The activation timestamp prevents historical backlog processing.'
          }
          confirmLabel="Save settings"
          onClose={() => setConfirm(false)}
          onConfirm={() => void save()}
          busy={busy}
        />
      )}
    </>
  );
}
