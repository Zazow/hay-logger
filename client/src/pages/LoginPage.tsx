import { useState } from 'react';
import { api } from '../api/client';
import { useApp } from '../state/store';
import { Button } from '../ui/kit';

export default function LoginPage() {
  const { refreshAuth, refreshBootstrap } = useApp();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api.login(username, password);
      await refreshAuth();
      await refreshBootstrap();
    } catch {
      setError('Invalid username or password.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex min-h-full items-center justify-center px-6 safe-top">
      <form onSubmit={submit} className="card w-full max-w-sm space-y-4 p-6">
        <div className="text-center">
          <div className="mx-auto mb-2 flex h-14 w-14 items-center justify-center rounded-2xl bg-accent text-2xl">🌿</div>
          <h1 className="text-xl font-semibold">Hay Logger</h1>
          <p className="text-sm text-muted">Sign in to your logger</p>
        </div>
        <div>
          <label className="field-label">Username</label>
          <input className="input mt-1" value={username} onChange={(e) => setUsername(e.target.value)} autoCapitalize="none" autoComplete="username" />
        </div>
        <div>
          <label className="field-label">Password</label>
          <input className="input mt-1" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" />
        </div>
        {error && <p className="text-sm text-uncontrolled">{error}</p>}
        <Button type="submit" className="w-full" disabled={busy || !username || !password}>
          {busy ? 'Signing in…' : 'Sign in'}
        </Button>
      </form>
    </div>
  );
}
