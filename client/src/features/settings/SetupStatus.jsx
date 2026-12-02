import React, { useState, useEffect } from 'react';
export function SetupStatus({ mode, api }) {
  const [status, setStatus] = useState(null),
    [loading, setLoading] = useState(false),
    [error, setError] = useState('');
  async function load() {
    if (mode === 'demo') return;
    setLoading(true);
    setError('');
    try {
      setStatus(await api('/system/status'));
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => {
    load();
  }, []);
  return (
    <section className="card">
      <div className="card-heading">
        <div>
          <h3>Setup & connections</h3>
          <p>See what is ready before relying on live data and reminders.</p>
        </div>
        <button className="secondary" disabled={loading || mode === 'demo'} onClick={load}>
          {loading ? 'Checking…' : 'Check setup'}
        </button>
      </div>
      <div className="settings-form">
        {mode === 'demo' ? (
          <p>
            You are using browser demo data. Sign in to your administrator account to check the
            server. If sign-in is unavailable, run <code>node server/scripts/check-setup.js</code>{' '}
            from the project folder.
          </p>
        ) : (
          <>
            {error && (
              <p className="error" role="alert">
                {error}
              </p>
            )}
            {status && (
              <>
                <div className="connection-line">
                  <span>Database schema</span>
                  <strong>
                    {status.database.ready
                      ? 'Ready'
                      : status.database.reachable
                        ? 'Update needed'
                        : 'Not connected'}
                  </strong>
                </div>
                <p>{status.database.message}</p>
                {status.database.missing.length > 0 && (
                  <details>
                    <summary>{status.database.missing.length} missing fields</summary>
                    <ul>
                      {status.database.missing.map((field) => (
                        <li key={field}>
                          <code>{field}</code>
                        </li>
                      ))}
                    </ul>
                  </details>
                )}
                <div className="connection-line">
                  <span>Email service</span>
                  <strong>{status.email.configured ? 'Configured' : 'Not configured'}</strong>
                </div>
                <div className="connection-line">
                  <span>Server timezone</span>
                  <strong>{status.timezone}</strong>
                </div>
                <div className="connection-line">
                  <span>HTTPS-only cookies</span>
                  <strong>{status.secureCookies ? 'Enabled' : 'Disabled (local HTTP)'}</strong>
                </div>
                <p className="muted">
                  Configured means settings are present. This check does not send emails or verify
                  delivery. Database readiness checks required table and column names, not backups
                  or load capacity.
                </p>
              </>
            )}
          </>
        )}
      </div>
    </section>
  );
}
