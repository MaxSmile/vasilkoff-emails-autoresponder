import { Check, Eye, FileText, Plus, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import rehypeSanitize from 'rehype-sanitize';
import remarkGfm from 'remark-gfm';
import {
  Badge,
  ConfirmDialog,
  ErrorState,
  Loading,
  Modal,
  PageHeader,
  SuccessMessage,
} from '../components/Ui';
import { useAsyncResource } from '../hooks/useAsyncResource';
import { adminApi } from '../lib/api';
import { errorMessage, formatDate } from '../lib/format';
import type { KnowledgeItem } from '../lib/types';

const blank: KnowledgeItem = { id: '', title: '', slug: '', content: '', tags: [], enabled: true };

export function KnowledgePage() {
  const { data, loading, error, reload, setData } = useAsyncResource(adminApi.knowledge);
  const [editing, setEditing] = useState<KnowledgeItem | null>(null);
  const [preview, setPreview] = useState(false);
  const [query, setQuery] = useState('');
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string>();
  const filtered = useMemo(
    () =>
      (data?.items || []).filter((item) =>
        `${item.title} ${item.tags?.join(' ')} ${item.content}`
          .toLowerCase()
          .includes(query.toLowerCase()),
      ),
    [data, query],
  );
  async function publish() {
    if (!editing) return;
    setBusy(true);
    setMessage(undefined);
    try {
      const published = await adminApi.publishKnowledge({
        ...editing,
        id: editing.id || undefined,
      });
      setData((d) => ({
        items: [published, ...(d?.items.filter((i) => i.id !== published.id) || [])],
      }));
      setEditing(null);
      setConfirm(false);
      setMessage('A new immutable knowledge version was published.');
    } catch (caught) {
      setMessage(errorMessage(caught));
    } finally {
      setBusy(false);
    }
  }
  if (loading) return <Loading />;
  if (error) return <ErrorState message={error} retry={() => void reload()} />;
  return (
    <>
      <PageHeader
        title="Knowledge base"
        description="Publish immutable, versioned information for AI-assisted replies."
        actions={
          <button
            className="btn-primary"
            onClick={() => {
              setEditing({ ...blank });
              setPreview(false);
            }}
          >
            <Plus className="h-4 w-4" />
            New article
          </button>
        }
      />
      {message && !editing && (
        <div className="mb-4">
          <SuccessMessage>{message}</SuccessMessage>
        </div>
      )}
      <div className="relative mb-4 max-w-md">
        <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
        <input
          className="field pl-9"
          aria-label="Search knowledge"
          placeholder="Search knowledge…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {filtered.map((item) => (
          <button
            key={item.id}
            className="panel p-5 text-left transition hover:border-indigo-200 hover:shadow-md"
            onClick={() => {
              setEditing(structuredClone(item));
              setPreview(false);
            }}
          >
            <div className="flex items-center justify-between">
              <FileText className="h-5 w-5 text-indigo-500" />
              <Badge tone="indigo">v{item.version || 1}</Badge>
            </div>
            <h2 className="mt-4 font-semibold">{item.title}</h2>
            <p className="mt-1 line-clamp-2 text-sm text-slate-500">
              {item.content.replace(/[#*`]/g, '')}
            </p>
            <div className="mt-4 flex items-center justify-between border-t pt-3 text-xs text-slate-400">
              <span>{item.tags?.slice(0, 2).join(', ') || 'Uncategorized'}</span>
              <span>{formatDate(item.publishedAt || item.updatedAt)}</span>
            </div>
          </button>
        ))}
      </div>
      {!filtered.length && (
        <div className="panel py-14 text-center text-sm text-slate-500">
          No knowledge articles match this search.
        </div>
      )}
      {editing && (
        <Modal
          title={editing.id ? `New version: ${editing.title}` : 'Publish knowledge'}
          onClose={() => setEditing(null)}
          wide
        >
          <div className="mb-4 rounded-lg bg-amber-50 p-3 text-sm text-amber-800">
            Published knowledge is immutable. Saving creates a new version; prior versions remain
            auditable.
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="label" htmlFor="knowledge-title">
                Title
              </label>
              <input
                id="knowledge-title"
                className="field"
                value={editing.title}
                onChange={(e) => setEditing({ ...editing, title: e.target.value })}
              />
            </div>
            <div>
              <label className="label" htmlFor="knowledge-slug">
                Stable ID / slug
              </label>
              <input
                id="knowledge-slug"
                className="field"
                value={editing.slug}
                onChange={(e) => setEditing({ ...editing, slug: e.target.value })}
              />
            </div>
          </div>
          <div className="mt-4">
            <label className="label" htmlFor="knowledge-tags">
              Tags (comma separated)
            </label>
            <input
              id="knowledge-tags"
              className="field"
              value={editing.tags?.join(', ')}
              onChange={(e) =>
                setEditing({
                  ...editing,
                  tags: e.target.value
                    .split(',')
                    .map((v) => v.trim())
                    .filter(Boolean),
                })
              }
            />
          </div>
          <div className="mt-4">
            <div className="mb-1.5 flex items-center justify-between">
              <label className="label mb-0" htmlFor="knowledge-content">
                Markdown
              </label>
              <button
                type="button"
                className="flex items-center gap-1 text-xs font-medium text-indigo-600"
                onClick={() => setPreview(!preview)}
              >
                <Eye className="h-3.5 w-3.5" />
                {preview ? 'Edit' : 'Preview'}
              </button>
            </div>
            {preview ? (
              <div className="prose-admin min-h-72 rounded-lg border bg-slate-50 p-4">
                <ReactMarkdown
                  remarkPlugins={[remarkGfm]}
                  rehypePlugins={[rehypeSanitize]}
                  skipHtml
                >
                  {editing.content}
                </ReactMarkdown>
              </div>
            ) : (
              <textarea
                id="knowledge-content"
                className="field min-h-72 font-mono text-xs"
                value={editing.content}
                onChange={(e) => setEditing({ ...editing, content: e.target.value })}
                placeholder="# Article title"
              />
            )}
          </div>
          <div className="mt-5 flex justify-end gap-2 border-t pt-4">
            <button className="btn-secondary" onClick={() => setEditing(null)}>
              Cancel
            </button>
            <button
              className="btn-primary"
              disabled={!editing.title.trim() || !editing.content.trim()}
              onClick={() => setConfirm(true)}
            >
              <Check className="h-4 w-4" />
              Publish version
            </button>
          </div>
          {message && (
            <div role="alert" className="mt-3 text-sm text-red-700">
              {message}
            </div>
          )}
        </Modal>
      )}
      {confirm && (
        <ConfirmDialog
          title="Publish a new version?"
          message="This content will immediately become available to automated replies. Existing versions cannot be edited."
          confirmLabel="Publish"
          onClose={() => setConfirm(false)}
          onConfirm={() => void publish()}
          busy={busy}
        />
      )}
    </>
  );
}
