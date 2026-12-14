import { Ban, CheckCircle2, Clock3, Save } from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  Badge,
  ConfirmDialog,
  ErrorState,
  Loading,
  PageHeader,
  SuccessMessage,
} from '../components/Ui';
import { useAsyncResource } from '../hooks/useAsyncResource';
import { adminApi } from '../lib/api';
import { errorMessage, formatDate } from '../lib/format';
import type { FollowUpSettings, FollowUpTask } from '../lib/types';

const weekdays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function FollowUpPage() {
  const settings = useAsyncResource(adminApi.followUp);
  const tasks = useAsyncResource(adminApi.followUpTasks);
  const [form, setForm] = useState<FollowUpSettings>();
  const [confirmSettings, setConfirmSettings] = useState(false);
  const [resolving, setResolving] = useState<{
    task: FollowUpTask;
    action: 'resolved' | 'dismissed';
  }>();
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string>();
  const [failure, setFailure] = useState<string>();
  useEffect(() => {
    if (settings.data) setForm(settings.data);
  }, [settings.data]);
  async function save() {
    if (!form) return;
    setBusy(true);
    setFailure(undefined);
    try {
      await adminApi.saveFollowUp(form);
      setConfirmSettings(false);
      setNotice('Follow-up schedule saved.');
    } catch (caught) {
      setFailure(errorMessage(caught));
    } finally {
      setBusy(false);
    }
  }
  async function resolve() {
    if (!resolving) return;
    setBusy(true);
    try {
      const updated = await adminApi.resolveFollowUp(resolving.task.id, resolving.action);
      tasks.setData((d) => ({
        items: d?.items.map((t) => (t.id === updated.id ? updated : t)) || [],
      }));
      setResolving(undefined);
      setNotice(`Follow-up ${updated.status}.`);
    } catch (caught) {
      setFailure(errorMessage(caught));
    } finally {
      setBusy(false);
    }
  }
  if (settings.loading || tasks.loading) return <Loading />;
  if (settings.error || tasks.error)
    return (
      <ErrorState
        message={settings.error || tasks.error || ''}
        retry={() => {
          void settings.reload();
          void tasks.reload();
        }}
      />
    );
  if (!form) return null;
  return (
    <>
      <PageHeader
        title="Follow-up workflow"
        description="Set the cadence and resolve individual reminders safely."
      />
      {notice && (
        <div className="mb-4">
          <SuccessMessage>{notice}</SuccessMessage>
        </div>
      )}
      {failure && (
        <div role="alert" className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">
          {failure}
        </div>
      )}
      <div className="grid gap-6 xl:grid-cols-[1fr_1.3fr]">
        <form
          className="panel h-fit p-5"
          onSubmit={(e) => {
            e.preventDefault();
            setConfirmSettings(true);
          }}
        >
          <div className="flex items-center justify-between">
            <h2 className="font-semibold">Automation rules</h2>
            <label className="relative inline-flex cursor-pointer items-center">
              <input
                type="checkbox"
                className="peer sr-only"
                checked={form.enabled}
                onChange={(e) => setForm({ ...form, enabled: e.target.checked })}
              />
              <span className="h-6 w-11 rounded-full bg-slate-300 peer-checked:bg-indigo-600 after:absolute after:left-1 after:top-1 after:h-4 after:w-4 after:rounded-full after:bg-white after:transition peer-checked:after:translate-x-5" />
            </label>
          </div>
          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <div>
              <label className="label" htmlFor="delay">
                Delay (hours)
              </label>
              <input
                id="delay"
                className="field"
                type="number"
                min="1"
                value={form.delayHours}
                onChange={(e) => setForm({ ...form, delayHours: Number(e.target.value) })}
              />
            </div>
            <div>
              <label className="label" htmlFor="attempts">
                Maximum attempts
              </label>
              <input
                id="attempts"
                className="field"
                type="number"
                min="1"
                max="10"
                value={form.maxAttempts}
                onChange={(e) => setForm({ ...form, maxAttempts: Number(e.target.value) })}
              />
            </div>
          </div>
          <div className="mt-4">
            <label className="label" htmlFor="timezone">
              Timezone
            </label>
            <input
              id="timezone"
              className="field"
              value={form.timezone}
              onChange={(e) => setForm({ ...form, timezone: e.target.value })}
              placeholder="Europe/Kyiv"
            />
          </div>
          <fieldset className="mt-4">
            <legend className="label">Send on</legend>
            <div className="flex flex-wrap gap-2">
              {weekdays.map((day, index) => (
                <button
                  type="button"
                  key={day}
                  aria-pressed={form.weekdays.includes(index)}
                  className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium ${form.weekdays.includes(index) ? 'border-indigo-600 bg-indigo-50 text-indigo-700' : 'text-slate-500'}`}
                  onClick={() =>
                    setForm({
                      ...form,
                      weekdays: form.weekdays.includes(index)
                        ? form.weekdays.filter((d) => d !== index)
                        : [...form.weekdays, index],
                    })
                  }
                >
                  {day}
                </button>
              ))}
            </div>
          </fieldset>
          <div className="mt-4">
            <label className="inline-flex items-center gap-2 text-sm">
              <input
                className="accent-indigo-600"
                type="checkbox"
                checked={form.onlyBusinessHours}
                onChange={(e) => setForm({ ...form, onlyBusinessHours: e.target.checked })}
              />
              Only send during business hours
            </label>
          </div>
          <div className="mt-4">
            <label className="label" htmlFor="followup-template">
              Follow-up template
            </label>
            <textarea
              id="followup-template"
              className="field min-h-32"
              value={form.template}
              onChange={(e) => setForm({ ...form, template: e.target.value })}
            />
          </div>
          <button className="btn-primary mt-5 w-full">
            <Save className="h-4 w-4" />
            Save automation rules
          </button>
        </form>
        <section className="panel overflow-hidden">
          <div className="border-b px-5 py-4">
            <h2 className="font-semibold">Resolution queue</h2>
            <p className="text-xs text-slate-500">
              Review pending, failed, and recently completed reminders.
            </p>
          </div>
          <div className="divide-y">
            {tasks.data?.items.map((task) => (
              <article key={task.id} className="p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <h3 className="truncate text-sm font-semibold">{task.recipient}</h3>
                      <Badge
                        tone={
                          task.status === 'failed'
                            ? 'red'
                            : task.status === 'sent'
                              ? 'green'
                              : task.status === 'cancelled'
                                ? 'slate'
                                : 'amber'
                        }
                      >
                        {task.status}
                      </Badge>
                    </div>
                    <p className="mt-1 truncate text-xs text-slate-500">
                      {task.subject || 'Follow-up email'}
                    </p>
                  </div>
                  <span className="shrink-0 text-xs text-slate-400">
                    Attempt {task.attempt}/{task.maxAttempts}
                  </span>
                </div>
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                  <span className="flex items-center gap-1 text-xs text-slate-400">
                    <Clock3 className="h-3.5 w-3.5" />
                    {formatDate(task.scheduledAt)}
                  </span>
                  {(task.status === 'pending' || task.status === 'failed') && (
                    <div className="flex gap-1">
                      <button
                        className="rounded p-1.5 text-emerald-600 hover:bg-emerald-50"
                        title="Mark resolved"
                        onClick={() => setResolving({ task, action: 'resolved' })}
                      >
                        <CheckCircle2 className="h-4 w-4" />
                      </button>
                      <button
                        className="rounded p-1.5 text-red-600 hover:bg-red-50"
                        title="Dismiss"
                        onClick={() => setResolving({ task, action: 'dismissed' })}
                      >
                        <Ban className="h-4 w-4" />
                      </button>
                    </div>
                  )}
                </div>
                {task.lastError && (
                  <p className="mt-2 rounded bg-red-50 p-2 text-xs text-red-700">
                    {task.lastError}
                  </p>
                )}
              </article>
            ))}
          </div>
          {!tasks.data?.items.length && (
            <div className="py-14 text-center text-sm text-slate-500">
              <CheckCircle2 className="mx-auto mb-2 h-6 w-6 text-emerald-500" />
              No follow-ups in the queue.
            </div>
          )}
        </section>
      </div>
      {confirmSettings && (
        <ConfirmDialog
          title="Change follow-up automation?"
          message="These rules will be used for future scheduled reminders. Already sent messages are not affected."
          confirmLabel="Save rules"
          onClose={() => setConfirmSettings(false)}
          onConfirm={() => void save()}
          busy={busy}
        />
      )}
      {resolving && (
        <ConfirmDialog
          title={
            resolving.action === 'resolved'
              ? 'Mark this follow-up resolved?'
              : 'Dismiss this follow-up?'
          }
          message="This records an audited manual resolution only. The panel never sends or resends email."
          confirmLabel={resolving.action === 'resolved' ? 'Mark resolved' : 'Dismiss'}
          onClose={() => setResolving(undefined)}
          onConfirm={() => void resolve()}
          busy={busy}
        />
      )}
    </>
  );
}
