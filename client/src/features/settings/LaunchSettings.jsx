import React, { useEffect, useState } from 'react';

export function LaunchSettings({ api, language }) {
  const t = (en, ar) => (language === 'ar' ? ar : en);
  const [settings, setSettings] = useState(null),
    [usage, setUsage] = useState(null),
    [busy, setBusy] = useState(false),
    [status, setStatus] = useState('');
  function update(result) {
    setSettings(result.settings);
    setUsage(result.ai);
  }
  useEffect(() => {
    let active = true;
    api('/admin/launch-settings')
      .then((result) => {
        if (active) update(result);
      })
      .catch(() => {
        if (active) setStatus('error');
      });
    return () => {
      active = false;
    };
  }, []);
  async function save(event) {
    event.preventDefault();
    setBusy(true);
    setStatus('');
    const values = Object.fromEntries(new FormData(event.currentTarget));
    try {
      update(
        await api('/admin/launch-settings', 'PUT', {
          signup_mode: values.signup_mode,
          signup_device_limit: Number(values.signup_device_limit),
          signup_ip_limit: Number(values.signup_ip_limit),
          signup_blocked_alert: Number(values.signup_blocked_alert),
          ai_user_daily: values.ai_user_daily === '' ? null : Number(values.ai_user_daily),
          chat_daily: values.chat_daily === '' ? null : Number(values.chat_daily),
          receipt_daily: values.receipt_daily === '' ? null : Number(values.receipt_daily),
          global_daily: Number(values.global_daily),
        })
      );
      setStatus('saved');
    } catch {
      setStatus('error');
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="card">
      <header className="card-heading">
        <h3>{t('New accounts and AI limits', 'الحسابات الجديدة وحدود الذكاء الاصطناعي')}</h3>
      </header>
      {settings && (
        <form className="settings-form" onSubmit={save}>
          <label className="field">
            <span>
              {t('AI uses per person per day', 'استعمالات الذكاء الاصطناعي لكلّ شخص بالنهار')}
            </span>
            <input
              type="number"
              name="ai_user_daily"
              min="0"
              max="100"
              step="1"
              defaultValue={settings.ai_user_daily}
              placeholder="5"
            />
          </label>
          <label className="field">
            <span>
              {t('New accounts per device in 30 days', 'حسابات جديدة لكلّ جهاز خلال ٣٠ يوم')}
            </span>
            <input
              type="number"
              name="signup_device_limit"
              min="1"
              max="100"
              defaultValue={settings.signup_device_limit ?? 2}
              required
            />
          </label>
          <label className="field">
            <span>{t('New accounts per network per day', 'حسابات جديدة لكلّ شبكة بالنهار')}</span>
            <input
              type="number"
              name="signup_ip_limit"
              min="1"
              max="1000"
              defaultValue={settings.signup_ip_limit ?? 5}
              required
            />
          </label>
          <label className="field">
            <span>{t('New accounts', 'الحسابات الجديدة')}</span>
            <select name="signup_mode" defaultValue={settings.signup_mode}>
              <option value="approval">{t('Needs approval', 'بحاجة لموافقة')}</option>
              <option value="open">{t('Open', 'مفتوح')}</option>
            </select>
          </label>
          {[
            [
              'signup_blocked_alert',
              t(
                'Blocked signups per hour before an alert',
                'محاولات التسجيل المرفوضة بالساعة قبل التنبيه'
              ),
              50000,
            ],
            ['chat_daily', t('AI chat per user per day', 'طلبات دردشة لكلّ حساب بالنهار'), 100],
            [
              'receipt_daily',
              t('Receipt scans per user per day', 'مسح إيصالات لكلّ حساب بالنهار'),
              100,
            ],
            [
              'global_daily',
              t('Total AI requests per day', 'مجموع طلبات الذكاء الاصطناعي بالنهار'),
              5000,
            ],
          ].map(([name, label, max]) => (
            <label className="field" key={name}>
              <span>{label}</span>
              <input
                type="number"
                name={name}
                min={name === 'signup_blocked_alert' ? '1' : '0'}
                max={max}
                step="1"
                defaultValue={settings[name] ?? (name === 'signup_blocked_alert' ? 200 : '')}
                required={name === 'global_daily' || name === 'signup_blocked_alert'}
              />
            </label>
          ))}
          <p>
            {t(
              'Set a limit to 0 to pause it. Leave the chat or scan limit blank to use the server setting, if there is one.',
              'حطّ الحدّ صفر لتوقّف هالميزة. خلّي حدّ الدردشة أو المسح فاضي ليستعمل التطبيق حدّ السيرفر، إذا في واحد.'
            )}
          </p>
          <button className="secondary" disabled={busy}>
            {t('Save limits and account access', 'احفظ الحدود وإعدادات الدخول')}
          </button>
        </form>
      )}
      {usage && (
        <p className="settings-form">
          {t(
            `Today: ${usage.total} total · ${usage.chat} chat · ${usage.receipt} scans`,
            `اليوم: ${usage.total} طلب بالمجموع · ${usage.chat} دردشة · ${usage.receipt} مسح إيصال`
          )}
        </p>
      )}
      {status && (
        <p className="settings-form" role={status === 'error' ? 'alert' : 'status'}>
          {status === 'error'
            ? t('Couldn’t load or save launch settings.', 'ما قدرنا نحمّل أو نحفظ الإعدادات.')
            : t('Settings saved.', 'انحفظت الإعدادات.')}
        </p>
      )}
    </section>
  );
}
