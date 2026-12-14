import { Mail } from 'lucide-react';
import { useState } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { errorMessage } from '../lib/format';

export function LoginPage() {
  const { user, signIn, configured } = useAuth();
  const location = useLocation();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  if (user)
    return (
      <Navigate
        to={(location.state as { from?: { pathname?: string } })?.from?.pathname || '/'}
        replace
      />
    );

  async function login() {
    setBusy(true);
    setError(undefined);
    try {
      await signIn();
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="grid min-h-screen place-items-center bg-slate-950 px-4">
      <div className="w-full max-w-md rounded-3xl bg-white p-8 shadow-2xl">
        <div className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-indigo-600 text-white">
          <Mail />
        </div>
        <h1 className="mt-5 text-center text-2xl font-bold">Admin workspace</h1>
        <p className="mt-2 text-center text-sm leading-6 text-slate-500">
          Sign in to manage email automation, AI behavior, and follow-up schedules.
        </p>
        {!configured && (
          <div role="alert" className="mt-5 rounded-lg bg-amber-50 p-3 text-sm text-amber-800">
            Firebase is not configured. Copy <code>.env.example</code> to <code>.env</code> and add
            the project values.
          </div>
        )}
        {error && (
          <div role="alert" className="mt-5 rounded-lg bg-red-50 p-3 text-sm text-red-700">
            {error}
          </div>
        )}
        <button
          className="btn-secondary mt-6 w-full py-2.5"
          onClick={() => void login()}
          disabled={busy || !configured}
        >
          <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
            <path
              fill="#4285F4"
              d="M22.6 12.2c0-.7-.1-1.5-.2-2.2H12v4.3h6a5.2 5.2 0 0 1-2.3 3.4v2.8h3.7c2.1-2 3.2-4.8 3.2-8.3Z"
            />
            <path
              fill="#34A853"
              d="M12 23c3 0 5.6-1 7.4-2.7l-3.6-2.8c-1 .7-2.3 1-3.8 1a6.6 6.6 0 0 1-6.2-4.6H2v2.9A11.1 11.1 0 0 0 12 23Z"
            />
            <path fill="#FBBC05" d="M5.8 14a6.6 6.6 0 0 1 0-4V7.2H2A11 11 0 0 0 2 16.8L5.8 14Z" />
            <path
              fill="#EA4335"
              d="M12 5.5c1.7 0 3.1.5 4.3 1.6l3.2-3.2A10.6 10.6 0 0 0 12 1 11.1 11.1 0 0 0 2 7.2L5.8 10A6.6 6.6 0 0 1 12 5.5Z"
            />
          </svg>
          {busy ? 'Opening Google…' : 'Continue with Google'}
        </button>
        <p className="mt-5 text-center text-xs text-slate-400">
          Access is restricted to authorized Firebase users.
        </p>
      </div>
    </main>
  );
}
