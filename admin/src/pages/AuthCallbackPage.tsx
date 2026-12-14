import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Loading } from '../components/Ui';
import { adminApi } from '../lib/api';
import { errorMessage } from '../lib/format';

export function AuthCallbackPage() {
  const [search] = useSearchParams();
  const navigate = useNavigate();
  const [error, setError] = useState<string>();
  useEffect(() => {
    const code = search.get('code');
    const state = search.get('state');
    const stateError = search.get('error');
    if (stateError || !code || !state) { setError(stateError || 'The Gmail authorization response was incomplete.'); return; }
    adminApi.connectGmail(code, state).then(() => navigate('/accounts?connected=1', { replace: true })).catch((caught) => setError(errorMessage(caught)));
  }, [navigate, search]);
  return error ? <div className="panel p-8" role="alert"><h1 className="font-bold text-red-700">Gmail connection failed</h1><p className="mt-2 text-sm text-slate-600">{error}</p><button className="btn-secondary mt-5" onClick={() => navigate('/accounts')}>Back to accounts</button></div> : <Loading label="Securing your Gmail connection…" />;
}
