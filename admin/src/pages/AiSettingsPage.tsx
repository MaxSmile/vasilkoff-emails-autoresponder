import { FlaskConical, KeyRound, RotateCw, Save, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  ConfirmDialog,
  ErrorState,
  Loading,
  PageHeader,
  SecretField,
  SuccessMessage,
} from '../components/Ui';
import { useAsyncResource } from '../hooks/useAsyncResource';
import { adminApi } from '../lib/api';
import { errorMessage } from '../lib/format';
import type { AiSettings } from '../lib/types';

export function AiSettingsPage() {
  const { data, loading, error, reload } = useAsyncResource(adminApi.aiSettings);
  const [form, setForm] = useState<AiSettings>();
  const [apiKey, setApiKey] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ kind: 'ok' | 'error'; text: string }>();
  const [confirm, setConfirm] = useState<'save' | 'remove' | null>(null);
  const [testResult, setTestResult] = useState<string>();
  useEffect(() => {
    if (data) setForm({ ...data, apiKey: undefined });
  }, [data]);
  function current(patch: Partial<AiSettings>) {
    if (form) setForm({ ...form, ...patch });
  }
  async function save() {
    if (!form) return;
    setBusy(true);
    try {
      await adminApi.saveAiSettings({ ...form, apiKey: undefined });
      if (apiKey.trim()) await adminApi.rotateAiKey(apiKey.trim());
      setApiKey('');
      setConfirm(null);
      setNotice({ kind: 'ok', text: 'AI settings were saved securely.' });
    } catch (caught) {
      setNotice({ kind: 'error', text: errorMessage(caught) });
    } finally {
      setBusy(false);
    }
  }
  async function removeKey() {
    if (!form) return;
    setBusy(true);
    try {
      const result = await adminApi.removeAiKey();
      setForm({ ...result, apiKey: undefined });
      setConfirm(null);
      setNotice({
        kind: 'ok',
        text: 'API key removed. Disable automation and provision a replacement key before use.',
      });
    } catch (caught) {
      setNotice({ kind: 'error', text: errorMessage(caught) });
    } finally {
      setBusy(false);
    }
  }
  async function test() {
    setBusy(true);
    setTestResult(undefined);
    try {
      if (!apiKey.trim()) throw new Error('Enter a proposed key to test before rotation.');
      const result = await adminApi.testAi(apiKey.trim());
      setTestResult(`${result.content}\n\n— ${result.model}, ${result.durationMs} ms`);
    } catch (caught) {
      setNotice({ kind: 'error', text: errorMessage(caught) });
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
        title="AI configuration"
        description="Control model behavior and manage encrypted provider credentials."
      />
      {notice &&
        (notice.kind === 'ok' ? (
          <div className="mb-4">
            <SuccessMessage>{notice.text}</SuccessMessage>
          </div>
        ) : (
          <div role="alert" className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">
            {notice.text}
          </div>
        ))}
      <div className="grid gap-6 xl:grid-cols-[1.4fr_1fr]">
        <form
          className="panel space-y-5 p-5"
          onSubmit={(e) => {
            e.preventDefault();
            setConfirm('save');
          }}
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="label" htmlFor="provider">
                Provider
              </label>
              <input
                id="provider"
                className="field bg-slate-50"
                value="Gemini Developer API"
                readOnly
              />
            </div>
            <div>
              <label className="label" htmlFor="model">
                Model
              </label>
              <input
                id="model"
                className="field"
                value={form.model}
                onChange={(e) => current({ model: e.target.value })}
                required
              />
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="label" htmlFor="budget">
                Daily model calls
              </label>
              <input
                id="budget"
                className="field"
                type="number"
                min="1"
                max="10000"
                value={form.dailyBudget}
                onChange={(e) => current({ dailyBudget: Number(e.target.value) })}
              />
            </div>
            <div>
              <label className="label" htmlFor="tokens">
                Maximum output tokens
              </label>
              <input
                id="tokens"
                className="field"
                type="number"
                min="1"
                max="32768"
                value={form.maxTokens}
                onChange={(e) => current({ maxTokens: Number(e.target.value) })}
                required
              />
            </div>
          </div>
          <div>
            <label className="label" htmlFor="system-prompt">
              System policy
            </label>
            <textarea
              id="system-prompt"
              className="field min-h-24 bg-slate-50 font-mono text-xs"
              value={form.systemPrompt}
              readOnly
            />
          </div>
          <div className="border-t pt-5">
            <div className="mb-3 flex items-center gap-2">
              <KeyRound className="h-4 w-4 text-indigo-500" />
              <h2 className="font-semibold">Provider API key</h2>
            </div>
            <SecretField
              label="New API key"
              value={apiKey}
              onChange={setApiKey}
              configured={form.hasApiKey}
            />
            {form.hasApiKey && (
              <button
                type="button"
                className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-red-600"
                onClick={() => setConfirm('remove')}
              >
                <Trash2 className="h-3.5 w-3.5" />
                Remove configured key
              </button>
            )}
          </div>
          <div className="flex justify-end border-t pt-4">
            <button className="btn-primary">
              <Save className="h-4 w-4" />
              Save settings
            </button>
          </div>
        </form>
        <section className="panel h-fit p-5">
          <div className="flex items-center gap-2">
            <FlaskConical className="h-5 w-5 text-indigo-500" />
            <h2 className="font-semibold">Test configuration</h2>
          </div>
          <p className="mt-1 text-sm text-slate-500">
            Run a server-side request using the stored key. It can consume provider credits.
          </p>
          <p className="mt-3 text-xs text-slate-500">
            The server uses a fixed non-sensitive prompt. It never receives email content.
          </p>
          <button
            className="btn-secondary mt-3 w-full"
            disabled={busy || !apiKey.trim()}
            onClick={() => void test()}
          >
            <RotateCw className={`h-4 w-4 ${busy ? 'animate-spin' : ''}`} />
            Test proposed key
          </button>
          {testResult && (
            <pre className="mt-4 whitespace-pre-wrap rounded-lg bg-slate-950 p-4 text-xs leading-5 text-slate-100">
              {testResult}
            </pre>
          )}
        </section>
      </div>
      {confirm === 'save' && (
        <ConfirmDialog
          title="Save AI settings?"
          message={
            apiKey
              ? 'The model configuration will change and the existing provider key will be replaced.'
              : 'Changes will apply to all future generated replies.'
          }
          confirmLabel="Save"
          onClose={() => setConfirm(null)}
          onConfirm={() => void save()}
          busy={busy}
        />
      )}
      {confirm === 'remove' && (
        <ConfirmDialog
          title="Remove provider API key?"
          message="Automated AI replies will stop until a replacement key is configured."
          confirmLabel="Remove key"
          onClose={() => setConfirm(null)}
          onConfirm={() => void removeKey()}
          busy={busy}
        />
      )}
    </>
  );
}
