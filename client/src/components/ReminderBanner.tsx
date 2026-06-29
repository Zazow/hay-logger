import { useState } from 'react';
import { api } from '../api/client';
import { useApp } from '../state/store';
import { enablePush, pushSupported } from '../lib/push';

/**
 * Daily reminders are off until the user grants notification permission, and the
 * permission prompt only fires from a user gesture — so we surface an explicit
 * CTA on the home screen rather than hoping they found it in onboarding.
 */
export function ReminderBanner() {
  const { me, refreshAuth } = useApp();
  const [status, setStatus] = useState<'idle' | 'working' | 'done' | 'error'>('idle');
  const [dismissed, setDismissed] = useState(false);

  const supported = pushSupported() && Boolean(me?.vapidPublicKey);
  const alreadyOn = Boolean(me?.pushSubscribed) && (typeof Notification === 'undefined' || Notification.permission === 'granted');

  if (dismissed || alreadyOn || status === 'done') return null;
  if (!supported) return null;

  const denied = typeof Notification !== 'undefined' && Notification.permission === 'denied';

  async function enable() {
    if (!me?.vapidPublicKey) return;
    setStatus('working');
    try {
      const ok = await enablePush(me.vapidPublicKey);
      if (!ok) {
        setStatus('error');
        return;
      }
      await refreshAuth();
      await api.testPush().catch(() => undefined); // immediate confirmation buzz
      setStatus('done');
    } catch {
      setStatus('error');
    }
  }

  return (
    <div className="flex items-center gap-3 rounded-xl2 border border-accent/30 bg-accent-soft px-4 py-3">
      <span className="text-xl">🔔</span>
      <div className="flex-1 text-sm">
        <p className="font-medium text-ink">Turn on daily reminders</p>
        {denied ? (
          <p className="text-muted">
            Notifications are blocked — enable them for this site in Chrome’s site settings, then tap again.
          </p>
        ) : (
          <p className="text-muted">A morning nudge so you don’t miss a day. We’ll send a test to confirm.</p>
        )}
        {status === 'error' && <p className="text-uncontrolled">Couldn’t enable — check Chrome notification permission.</p>}
      </div>
      <div className="flex flex-col items-end gap-1">
        <button
          onClick={enable}
          disabled={status === 'working'}
          className="btn-primary px-3 py-1.5 text-sm"
        >
          {status === 'working' ? 'Enabling…' : 'Enable'}
        </button>
        <button onClick={() => setDismissed(true)} className="text-xs text-faint">
          Not now
        </button>
      </div>
    </div>
  );
}
