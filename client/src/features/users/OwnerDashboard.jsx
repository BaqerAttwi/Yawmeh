import { friendlyTimestamp } from '../../lib/friendly-date.js';
import React, { useEffect, useState } from 'react';
import './owner.css';

const problemLabels = {
  server_error: ['Server errors', 'أخطاء السيرفر'],
  crash: ['App crashes', 'توقّف التطبيق'],
  client_error: ['Browser errors', 'أخطاء المتصفّح'],
  ai_failure: ['AI failures', 'أعطال الذكاء الاصطناعي'],
  database: ['Database connection', 'اتصال قاعدة البيانات'],
  backup: ['Backups', 'النسخ الاحتياطيّة'],
  email_delivery: ['Email delivery', 'إرسال الإيميلات'],
};

function OwnerProblems({ api, language }) {
  const ar = language === 'ar';
  const [problems, setProblems] = useState(null),
    [error, setError] = useState(false);
  useEffect(() => {
    let active = true;
    api('/admin/alerts')
      .then((value) => {
        if (active) setProblems(value.problems);
      })
      .catch(() => {
        if (active) setError(true);
      });
    return () => {
      active = false;
    };
  }, [api]);
  return (
    <section className="owner-signup" aria-labelledby="owner-problems-title">
      <h3 id="owner-problems-title">{ar ? 'المشاكل بآخر ٢٤ ساعة' : 'Problems (last 24 hours)'}</h3>
      {error ? (
        <p role="alert">{ar ? 'ما قدرنا نحمّل سجلّ المشاكل.' : 'Could not load recent problems.'}</p>
      ) : problems ? (
        problems.length ? (
          <dl className="owner-metrics">
            {problems.map(({ kind, count, last }) => (
              <div key={kind}>
                <dt>
                  {problemLabels[kind]?.[ar ? 1 : 0] || (ar ? 'مشكلة تانية' : 'Other problem')}
                </dt>
                <dd>
                  {count} · <time dateTime={last}>{friendlyTimestamp(last, language)}</time>
                </dd>
              </div>
            ))}
          </dl>
        ) : (
          <p>{ar ? 'ما في مشاكل.' : 'No problems.'}</p>
        )
      ) : (
        <p role="status">{ar ? 'عم نحمّل سجلّ المشاكل…' : 'Loading recent problems…'}</p>
      )}
    </section>
  );
}

function OwnerSignup({ api, language, users }) {
  const t = (en, ar) => (language === 'ar' ? ar : en);
  const [overview, setOverview] = useState(null),
    [error, setError] = useState(false),
    [busy, setBusy] = useState(false);
  async function refresh() {
    try {
      setOverview(await api('/admin/signup-overview'));
      setError(false);
    } catch {
      setError(true);
    }
  }
  useEffect(() => {
    void refresh();
  }, [users]);
  async function toggle() {
    setBusy(true);
    try {
      const next = await api('/admin/signup-mode', 'PUT', {
        mode: overview.signupMode === 'open' ? 'approval' : 'open',
      });
      setOverview({ ...overview, signupMode: next.signupMode });
      setError(false);
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="owner-signup" aria-label={t('Signup activity', 'حركة التسجيل')}>
      <div className="button-row">
        <h3>{t('Signup activity', 'حركة التسجيل')}</h3>
        {overview && (
          <button className="secondary" type="button" disabled={busy} onClick={toggle}>
            {overview.signupMode === 'open'
              ? t('Pause new sign-ups', 'وقّف التسجيل التلقائي')
              : t('Resume automatic sign-ups', 'رجّع التسجيل التلقائي')}
          </button>
        )}
        <button className="secondary" type="button" onClick={refresh}>
          {t('Refresh sign-ups', 'حدّث التسجيلات')}
        </button>
      </div>
      {error && (
        <p role="alert">
          {t(
            'Could not load or change signup settings. Try again.',
            'ما قدرنا نحمّل أو نغيّر إعدادات التسجيل. جرّب مرّة تانية.'
          )}
        </p>
      )}
      {overview && (
        <>
          <p role="status">
            {overview.signupMode === 'open'
              ? t(
                  'New accounts open once their email is verified.',
                  'الحساب الجديد بيفتح بس يتأكّد الإيميل.'
                )
              : t('New accounts need your approval.', 'الحسابات الجديدة بدّها موافقتك.')}
          </p>
          {overview.attack && (
            <p className="owner-signup-alert" role="alert">
              {t(
                `${overview.blockedHour} signup attempts blocked this hour. Review the activity below.`,
                `توقّفت ${overview.blockedHour} محاولة تسجيل بهالساعة. راجع التفاصيل تحت.`
              )}
            </p>
          )}
          <div className="owner-metrics">
            <div>
              <strong>{overview.today}</strong>
              <span>{t('Sign-ups today', 'التسجيلات اليوم')}</span>
            </div>
            <div>
              <strong>{overview.week}</strong>
              <span>{t('Sign-ups this week', 'التسجيلات هالأسبوع')}</span>
            </div>
            {[
              ['bot', t('Bot checks', 'فحص الروبوتات')],
              ['device', t('Device limit', 'حدّ الجهاز')],
              ['ip', t('Network limit', 'حدّ الشبكة')],
              ['disposable', t('Temporary emails', 'إيميلات مؤقّتة')],
              ['honeypot', t('Spam trap', 'فخّ السبام')],
            ].map(([key, label]) => (
              <div key={key}>
                <strong>{overview.blockedToday[key]}</strong>
                <span>{t(`Blocked today · ${label}`, `توقّفت اليوم · ${label}`)}</span>
              </div>
            ))}
          </div>
          <details className="owner-activity">
            <summary>{t('Suspicious sign-ups', 'تسجيلات بدّها مراجعة')}</summary>
            <p>
              {t(
                'These accounts share a device or network with at least two others in the past seven days. Shared mobile networks can be legitimate.',
                'هالحسابات شاركت جهاز أو شبكة مع حسابين تانيين عالأقل بآخر سبعة أيام. مشاركة شبكة الموبايل ممكن تكون عاديّة.'
              )}
            </p>
            {overview.suspicious.length > 0 ? (
              <ul>
                {overview.suspicious.map((member) => (
                  <li key={`${member.id}-${member.kind}`}>
                    <bdi>{member.name}</bdi> · <bdi>{member.email}</bdi> ·{' '}
                    {member.kind === 'device'
                      ? t('Same device', 'نفس الجهاز')
                      : t('Same network', 'نفس الشبكة')}
                  </li>
                ))}
              </ul>
            ) : (
              <p>{t('No matches this week.', 'ما في حسابات مشتركة هالأسبوع.')}</p>
            )}
          </details>
        </>
      )}
    </section>
  );
}

export function OwnerDashboard({ mode, api, users, language }) {
  const dateLabel = (value) =>
    friendlyTimestamp(value, language) || (language === 'ar' ? 'بعد ما تسجّل' : 'Not recorded yet');
  const [stats, setStats] = useState(null),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false);
  async function refresh() {
    setBusy(true);
    setError('');
    try {
      setStats(await api('/admin/usage'));
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    if (mode === 'live') refresh();
  }, [mode, users]);
  const counts =
    mode === 'demo'
      ? {
          accounts: users.length,
          enabled: users.filter((u) => u.active).length,
          active_5m: 0,
          active_7d: 0,
          sign_ins: 0,
        }
      : stats?.counts;
  return (
    <section className="card owner-dashboard" aria-label="Owner dashboard">
      <div className="owner-heading">
        <div>
          <span className="eyebrow">OWNER AREA</span>
          <h2>Accounts & access</h2>
          <p>Review signups, grant ongoing or temporary access, and review usage.</p>
        </div>
        <span className="badge low">Payment collection not enabled</span>
      </div>
      <p className="owner-privacy">
        Each member has private records. This dashboard shows account activity, not their tasks,
        transactions or chats.
      </p>
      {mode === 'demo' && (
        <p className="info-note">
          Demo account counts only. Activity tracking is available after live sign-in.
        </p>
      )}
      {counts && (
        <div className="owner-metrics">
          {[
            ['accounts', 'Total accounts'],
            ['enabled', 'Enabled accounts'],
            ['active_5m', 'Active in last 5 minutes'],
            ['active_7d', 'Active in last 7 days'],
            ['sign_ins', 'Successful sign-ins'],
          ].map(([key, label]) => (
            <div key={key}>
              <strong>{counts[key]}</strong>
              <span>{label}</span>
            </div>
          ))}
          <div>
            <strong>{mode === 'demo' ? 0 : (stats?.ai_requests_month ?? 0)}</strong>
            <span>Gemini attempts this month</span>
          </div>
        </div>
      )}
      <p className="owner-caption">
        Activity is approximate signed-in request activity, not a live visitor count. Sign-ins count
        from when tracking was enabled. Disabled accounts are excluded from active counts.
      </p>
      {mode === 'live' && (
        <>
          <OwnerProblems api={api} language={language} />
          <OwnerSignup api={api} language={language} users={users} />
          <div className="button-row">
            <button className="secondary" disabled={busy} onClick={refresh}>
              {busy ? 'Refreshing…' : 'Refresh usage'}
            </button>
            {stats && <small>Updated {dateLabel(stats.generated_at)}</small>}
          </div>
          {stats && (
            <details className="owner-activity">
              <summary>Account activity details</summary>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Account</th>
                      <th>Last activity</th>
                      <th>Last sign-in</th>
                      <th>Sign-ins</th>
                    </tr>
                  </thead>
                  <tbody>
                    {users.map((user) => {
                      const activity = stats.activity.find((row) => row.id === user.id);
                      return (
                        <tr key={user.id}>
                          <td>
                            <strong>{user.name}</strong>
                            <small>
                              {user.role === 'admin' ? 'Owner' : 'Family member'} ·{' '}
                              {user.active ? 'Enabled' : 'Disabled'}
                            </small>
                          </td>
                          <td>{dateLabel(activity?.last_seen_at)}</td>
                          <td>{dateLabel(activity?.last_login_at)}</td>
                          <td>{activity?.login_count ?? 0}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </details>
          )}
        </>
      )}
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
    </section>
  );
}
