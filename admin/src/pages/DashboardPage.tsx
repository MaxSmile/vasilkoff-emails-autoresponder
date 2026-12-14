import { Bot, Clock3, Inbox, RefreshCw, Send, TrendingUp } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Badge, ErrorState, Loading, PageHeader } from '../components/Ui';
import { useAsyncResource } from '../hooks/useAsyncResource';
import { adminApi } from '../lib/api';
import { formatDate } from '../lib/format';

export function DashboardPage() {
  const { data, loading, error, reload } = useAsyncResource(adminApi.dashboard);
  if (loading) return <Loading />;
  if (error) return <ErrorState message={error} retry={() => void reload()} />;
  const stats = [
    ['Emails processed', data?.emailsProcessed ?? 0, Inbox, 'text-blue-600 bg-blue-50'],
    ['Replies sent', data?.repliesSent ?? 0, Send, 'text-emerald-600 bg-emerald-50'],
    ['Pending follow-ups', data?.pendingFollowUps ?? 0, Clock3, 'text-amber-600 bg-amber-50'],
    ['Active profiles', data?.activeProfiles ?? 0, Bot, 'text-indigo-600 bg-indigo-50'],
  ] as const;
  return <>
    <PageHeader title="Good to see you" description="A live overview of your email automation."
      actions={<button className="btn-secondary" onClick={() => void reload()}><RefreshCw className="h-4 w-4" />Refresh</button>} />
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{stats.map(([label, value, Icon, color]) =>
      <div className="panel p-5" key={label}><div className="flex items-center justify-between">
        <span className={`grid h-10 w-10 place-items-center rounded-xl ${color}`}><Icon className="h-5 w-5" /></span>
        <TrendingUp className="h-4 w-4 text-slate-300" />
      </div><div className="mt-5 text-3xl font-bold">{value.toLocaleString()}</div><p className="mt-1 text-sm text-slate-500">{label}</p></div>)}</div>
    <section className="panel mt-6 overflow-hidden">
      <div className="flex items-center justify-between border-b px-5 py-4"><div><h2 className="font-semibold">Recent activity</h2>
        <p className="text-xs text-slate-500">{data?.period || 'Latest automation events'}</p></div>
        <Link to="/activity" className="text-sm font-medium text-indigo-600">View all</Link></div>
      {data?.recentActivity?.length ? <div className="divide-y">{data.recentActivity.slice(0, 6).map((event) =>
        <div className="flex items-center gap-3 px-5 py-3.5" key={event.id}>
          <span className={`h-2 w-2 rounded-full ${event.status === 'failed' ? 'bg-red-500' : event.status === 'pending' ? 'bg-amber-500' : 'bg-emerald-500'}`} />
          <div className="min-w-0 flex-1"><p className="truncate text-sm font-medium">{event.message}</p>
            <p className="truncate text-xs text-slate-500">{event.email || 'System event'}</p></div>
          <div className="flex items-center gap-3"><Badge tone={event.status === 'failed' ? 'red' : event.status === 'pending' ? 'amber' : 'green'}>{event.status || event.type}</Badge>
            <time className="hidden text-xs text-slate-400 sm:block">{formatDate(event.createdAt)}</time></div>
        </div>)}</div> : <div className="p-10 text-center text-sm text-slate-500">No recent events yet.</div>}
    </section>
  </>;
}
