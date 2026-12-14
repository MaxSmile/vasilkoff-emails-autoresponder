import { ChevronLeft, ChevronRight, Filter, Search } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Badge, ErrorState, Loading, PageHeader } from '../components/Ui';
import { useAsyncResource } from '../hooks/useAsyncResource';
import { adminApi } from '../lib/api';
import { formatDate } from '../lib/format';
import type { ActivityEvent } from '../lib/types';

const tone = (type: ActivityEvent['type']) =>
  type === 'error'
    ? 'red'
    : type === 'follow_up'
      ? 'amber'
      : type === 'replied'
        ? 'green'
        : 'slate';

export function ActivityPage() {
  const [cursor, setCursor] = useState<string>();
  const [history, setHistory] = useState<(string | undefined)[]>([]);
  const [query, setQuery] = useState('');
  const [type, setType] = useState('all');
  const [status, setStatus] = useState('all');
  const { data, loading, error, reload } = useAsyncResource(() => adminApi.activity(25, cursor));
  useEffect(() => {
    void reload();
  }, [cursor, reload]);
  const filtered = useMemo(
    () =>
      (data?.items || []).filter((event) => {
        const matchesQuery = `${event.message} ${event.email || ''}`
          .toLowerCase()
          .includes(query.toLowerCase());
        return (
          matchesQuery &&
          (type === 'all' || event.type === type) &&
          (status === 'all' || event.status === status)
        );
      }),
    [data, query, type, status],
  );
  return (
    <>
      <PageHeader
        title="Activity"
        description="Inspect processing, replies, follow-ups, and errors."
      />
      <div className="panel p-4">
        <div className="grid gap-3 md:grid-cols-[1fr_auto_auto]">
          <div className="relative">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              className="field pl-9"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search message or email"
              aria-label="Search activity"
            />
          </div>
          <select
            className="field md:w-40"
            value={type}
            onChange={(e) => setType(e.target.value)}
            aria-label="Activity type"
          >
            <option value="all">All types</option>
            <option value="processed">Processed</option>
            <option value="replied">Replies</option>
            <option value="follow_up">Follow-ups</option>
            <option value="ignored">Ignored</option>
            <option value="error">Errors</option>
          </select>
          <select
            className="field md:w-36"
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            aria-label="Activity status"
          >
            <option value="all">All statuses</option>
            <option value="success">Success</option>
            <option value="pending">Pending</option>
            <option value="failed">Failed</option>
          </select>
        </div>
      </div>
      <div className="panel mt-4 overflow-hidden">
        {loading ? (
          <Loading />
        ) : error ? (
          <ErrorState message={error} retry={() => void reload()} />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-5 py-3">Event</th>
                    <th className="px-5 py-3">Sender</th>
                    <th className="px-5 py-3">Type</th>
                    <th className="px-5 py-3">Status</th>
                    <th className="px-5 py-3">Time</th>
                    <th className="px-5 py-3">Gmail</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {filtered.map((event) => (
                    <tr key={event.id} className="hover:bg-slate-50">
                      <td className="max-w-md px-5 py-3.5 font-medium">{event.message}</td>
                      <td className="px-5 py-3.5 text-slate-500">{event.email || '—'}</td>
                      <td className="px-5 py-3.5">
                        <Badge tone={tone(event.type) as 'red' | 'amber' | 'green' | 'slate'}>
                          {event.type.replace('_', ' ')}
                        </Badge>
                      </td>
                      <td className="px-5 py-3.5">
                        <span
                          className={event.status === 'failed' ? 'text-red-600' : 'text-slate-600'}
                        >
                          {event.status || 'success'}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-5 py-3.5 text-slate-500">
                        {formatDate(event.createdAt)}
                      </td>
                      <td className="px-5 py-3.5">
                        {event.threadId ? (
                          <a
                            className="text-indigo-600 hover:underline"
                            href={`https://mail.google.com/mail/u/0/#all/${encodeURIComponent(event.threadId)}`}
                            target="_blank"
                            rel="noreferrer"
                          >
                            Open
                          </a>
                        ) : (
                          '—'
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {!filtered.length && (
              <div className="p-10 text-center text-slate-500">
                <Filter className="mx-auto mb-2 h-5 w-5" />
                No activity matches these filters.
              </div>
            )}
            <div className="flex items-center justify-between border-t px-5 py-3 text-sm">
              <button
                className="btn-secondary"
                disabled={!history.length || loading}
                onClick={() => {
                  setCursor(history.at(-1));
                  setHistory((h) => h.slice(0, -1));
                }}
              >
                <ChevronLeft className="h-4 w-4" />
                Previous
              </button>
              <span className="text-slate-500">{filtered.length} events</span>
              <button
                className="btn-secondary"
                disabled={!data?.nextCursor || loading}
                onClick={() => {
                  setHistory((h) => [...h, cursor]);
                  setCursor(data?.nextCursor);
                }}
              >
                Next
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </>
        )}
      </div>
    </>
  );
}
