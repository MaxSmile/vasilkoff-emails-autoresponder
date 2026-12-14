import { Pencil, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import {
  Badge,
  ConfirmDialog,
  ErrorState,
  Loading,
  Modal,
  PageHeader,
  SuccessMessage,
  Toggle,
} from '../components/Ui';
import { useAsyncResource } from '../hooks/useAsyncResource';
import { adminApi } from '../lib/api';
import { errorMessage } from '../lib/format';
import type { Profile } from '../lib/types';

const blank: Profile = {
  id: '',
  name: '',
  emailAddress: '',
  enabled: false,
  language: 'en',
  description: '',
  signature: '',
  knowledgeIds: [],
};

export function ProfilesPage() {
  const { data, loading, error, reload, setData } = useAsyncResource(adminApi.profiles);
  const [editing, setEditing] = useState<Profile | null>(null);
  const [deleting, setDeleting] = useState<Profile | null>(null);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string>();
  const [saved, setSaved] = useState(false);
  const [confirmSave, setConfirmSave] = useState(false);
  async function save() {
    if (!editing) return;
    setBusy(true);
    setFormError(undefined);
    setSaved(false);
    try {
      const result = await adminApi.saveProfile(editing);
      setData((current) => ({
        items: [...(current?.items.filter((p) => p.id !== result.id) || []), result],
      }));
      setEditing(null);
      setConfirmSave(false);
      setSaved(true);
    } catch (caught) {
      setFormError(errorMessage(caught));
    } finally {
      setBusy(false);
    }
  }
  async function remove() {
    if (!deleting) return;
    setBusy(true);
    setFormError(undefined);
    try {
      await adminApi.deleteProfile(deleting.id);
      setData((d) => ({ items: d?.items.filter((p) => p.id !== deleting.id) || [] }));
      setDeleting(null);
    } catch (caught) {
      setFormError(errorMessage(caught));
    } finally {
      setBusy(false);
    }
  }
  if (loading) return <Loading />;
  if (error) return <ErrorState message={error} retry={() => void reload()} />;
  return (
    <>
      <PageHeader
        title="Response profiles"
        description="Choose the voice, signature, and knowledge used for each mailbox."
        actions={
          <button
            className="btn-primary"
            onClick={() => {
              setEditing({ ...blank });
              setSaved(false);
            }}
          >
            <Plus className="h-4 w-4" />
            New profile
          </button>
        }
      />
      {saved && (
        <div className="mb-4">
          <SuccessMessage>Profile saved.</SuccessMessage>
        </div>
      )}
      {formError && !editing && (
        <div role="alert" className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">
          {formError}
        </div>
      )}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {data?.items.map((profile) => (
          <article className="panel p-5" key={profile.id}>
            <div className="flex items-start justify-between">
              <div>
                <h2 className="font-semibold">{profile.name}</h2>
                <p className="text-sm text-slate-500">{profile.emailAddress}</p>
              </div>
              <Badge tone={profile.enabled ? 'green' : 'slate'}>
                {profile.enabled ? 'Active' : 'Paused'}
              </Badge>
            </div>
            <p className="mt-4 line-clamp-2 min-h-10 text-sm text-slate-600">
              {profile.description || 'No description'}
            </p>
            <div className="mt-5 flex items-center justify-between border-t pt-4">
              <span className="text-xs text-slate-400">
                {profile.language?.toUpperCase() || 'EN'} · {profile.knowledgeIds?.length || 0}{' '}
                sources
              </span>
              <div className="flex gap-1">
                <button
                  className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"
                  aria-label={`Edit ${profile.name}`}
                  onClick={() => setEditing(profile)}
                >
                  <Pencil className="h-4 w-4" />
                </button>
                <button
                  className="rounded-lg p-2 text-red-500 hover:bg-red-50"
                  aria-label={`Delete ${profile.name}`}
                  onClick={() => setDeleting(profile)}
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          </article>
        ))}
      </div>
      {!data?.items.length && (
        <div className="panel py-14 text-center text-sm text-slate-500">
          Create a response profile to control automated replies.
        </div>
      )}
      {editing && (
        <Modal
          title={editing.id ? 'Edit profile' : 'New response profile'}
          onClose={() => setEditing(null)}
          wide
        >
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              setConfirmSave(true);
            }}
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="label" htmlFor="profile-name">
                  Profile name
                </label>
                <input
                  id="profile-name"
                  className="field"
                  required
                  value={editing.name}
                  onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                />
              </div>
              <div>
                <label className="label" htmlFor="profile-email">
                  Mailbox address
                </label>
                <input
                  id="profile-email"
                  className="field"
                  type="email"
                  required
                  value={editing.emailAddress}
                  onChange={(e) => setEditing({ ...editing, emailAddress: e.target.value })}
                />
              </div>
            </div>
            <div>
              <label className="label" htmlFor="profile-description">
                Description
              </label>
              <textarea
                id="profile-description"
                className="field min-h-20"
                value={editing.description}
                onChange={(e) => setEditing({ ...editing, description: e.target.value })}
              />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="label" htmlFor="profile-language">
                  Reply language
                </label>
                <select
                  id="profile-language"
                  className="field"
                  value={editing.language}
                  onChange={(e) => setEditing({ ...editing, language: e.target.value })}
                >
                  <option value="en">English</option>
                  <option value="uk">Ukrainian</option>
                  <option value="ru">Russian</option>
                  <option value="auto">Auto-detect</option>
                </select>
              </div>
              <div>
                <label className="label" htmlFor="knowledge-ids">
                  Knowledge IDs{' '}
                  <span className="font-normal text-slate-400">(comma separated)</span>
                </label>
                <input
                  id="knowledge-ids"
                  className="field"
                  value={editing.knowledgeIds?.join(', ')}
                  onChange={(e) =>
                    setEditing({
                      ...editing,
                      knowledgeIds: e.target.value
                        .split(',')
                        .map((x) => x.trim())
                        .filter(Boolean),
                    })
                  }
                />
              </div>
            </div>
            <div>
              <label className="label" htmlFor="profile-signature">
                Email signature
              </label>
              <textarea
                id="profile-signature"
                className="field min-h-20"
                value={editing.signature}
                onChange={(e) => setEditing({ ...editing, signature: e.target.value })}
              />
            </div>
            <Toggle
              checked={editing.enabled}
              onChange={(enabled) => setEditing({ ...editing, enabled })}
              label="Profile is active"
            />
            {formError && (
              <div role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">
                {formError}
              </div>
            )}
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="label" htmlFor="profile-aliases">
                  Recipient aliases
                </label>
                <input
                  id="profile-aliases"
                  className="field"
                  value={editing.recipientAliases?.join(', ')}
                  placeholder="support@example.com"
                  onChange={(e) =>
                    setEditing({
                      ...editing,
                      recipientAliases: e.target.value
                        .split(',')
                        .map((value) => value.trim())
                        .filter(Boolean),
                    })
                  }
                />
              </div>
              <div>
                <label className="label" htmlFor="profile-sender">
                  Approved sender alias
                </label>
                <input
                  id="profile-sender"
                  className="field"
                  type="email"
                  value={editing.approvedSenderAlias ?? ''}
                  onChange={(e) =>
                    setEditing({ ...editing, approvedSenderAlias: e.target.value || null })
                  }
                />
              </div>
              <div>
                <label className="label" htmlFor="profile-allowed">
                  Approved low-risk topics
                </label>
                <input
                  id="profile-allowed"
                  className="field"
                  value={editing.allowedTopics?.join(', ')}
                  onChange={(e) =>
                    setEditing({
                      ...editing,
                      allowedTopics: e.target.value
                        .split(',')
                        .map((value) => value.trim())
                        .filter(Boolean),
                    })
                  }
                />
              </div>
              <div>
                <label className="label" htmlFor="profile-restricted">
                  Restricted topics
                </label>
                <input
                  id="profile-restricted"
                  className="field"
                  value={editing.restrictedTopics?.join(', ')}
                  onChange={(e) =>
                    setEditing({
                      ...editing,
                      restrictedTopics: e.target.value
                        .split(',')
                        .map((value) => value.trim())
                        .filter(Boolean),
                    })
                  }
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 border-t pt-4">
              <button type="button" className="btn-secondary" onClick={() => setEditing(null)}>
                Cancel
              </button>
              <button className="btn-primary" disabled={busy}>
                {busy ? 'Saving…' : 'Save profile'}
              </button>
            </div>
          </form>
        </Modal>
      )}
      {confirmSave && editing && (
        <ConfirmDialog
          title="Change profile routing?"
          message="The exact recipient and sender aliases will apply to future decisions. Ambiguous identities remain in manual review."
          confirmLabel="Save profile"
          onClose={() => setConfirmSave(false)}
          onConfirm={() => void save()}
          busy={busy}
        />
      )}
      {deleting && (
        <ConfirmDialog
          title={`Delete ${deleting.name}?`}
          message="Automated replies using this profile will stop. This cannot be undone."
          onClose={() => setDeleting(null)}
          onConfirm={() => void remove()}
          busy={busy}
        />
      )}
    </>
  );
}
