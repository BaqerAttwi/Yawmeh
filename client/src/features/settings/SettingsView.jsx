import { Currencies } from './Currencies.jsx';
import { Sessions } from './Sessions.jsx';
import { InstallApp } from './InstallApp.jsx';
import { ReportEmails } from './ReportEmails.jsx';
import { ThemePreference } from './ThemePreference.jsx';
import { PasswordForm } from '../auth/PasswordForm.jsx';
import { CompanionLook } from '../assistant/CompanionLook.jsx';
import { CardTitle, Field, HelpNote } from '../../components/ui.jsx';
import { LaunchSettings } from './LaunchSettings.jsx';
import { OwnerAlertTest } from './OwnerAlertTest.jsx';
import { AccountTrust } from './AccountTrust.jsx';
import { SetupStatus } from './SetupStatus.jsx';
import React from 'react';
import { Settings, Mail, Check, LogOut, Users, Compass } from 'lucide-react';
import { schemas } from '../../../../shared/validation.js';
import { APP_LABELS } from '../../../../shared/access.js';

export function SettingsView({
  api,
  busy,
  can,
  change,
  current,
  data,
  language,
  mode,
  onHelp,
  setError,
  signOut,
  t,
  user,
}) {
  return (
    <div className="settings-workspace">
      <section className="settings-group" aria-labelledby="settings-preferences">
        <h2 id="settings-preferences">
          <Settings size={18} aria-hidden="true" />
          Preferences
        </h2>
        {can('money') && (
          <Currencies language={language} settings={data.settings} change={change} busy={busy} />
        )}
        <section data-tour="profile-settings" className="card">
          <CardTitle
            title="Profile and notifications"
            subtitle="Your name and where reminders should arrive."
          />
          <form
            className="settings-form"
            key={mode}
            onSubmit={(e) => {
              e.preventDefault();
              const parsed = schemas.settings.safeParse(Object.fromEntries(new FormData(e.target)));
              if (!parsed.success) {
                setError(parsed.error.issues[0].message);
                return;
              }
              const value = parsed.data;
              change({
                path: '/settings',
                method: 'PUT',
                value,
                demo: (d) => {
                  d.settings = { ...d.settings, ...value };
                },
              });
            }}
          >
            <Field
              label="Your name"
              name="name"
              defaultValue={data.settings.name}
              required
              maxLength={100}
            />
            <Field
              label="Reminder email"
              name="email"
              type="email"
              defaultValue={data.settings.email}
              placeholder="you@example.com"
            />
            <div className="field-pair">
              <Field
                label="Quiet hours start (optional)"
                name="quiet_start"
                type="time"
                defaultValue={data.settings.quiet_start || ''}
              />
              <Field
                label="Quiet hours end (optional)"
                name="quiet_end"
                type="time"
                defaultValue={data.settings.quiet_end || ''}
              />
            </div>
            <HelpNote language={language}>
              {t(
                'Email reminders wait until quiet hours end, in the server timezone (default Asia/Beirut). Clear both times to disable. Overnight ranges are supported.'
              )}
            </HelpNote>
            <div className="info-note">
              <Mail size={17} />
              Reminders for your allowed apps use this address.
            </div>
            <button className="primary" disabled={busy}>
              Save preferences
            </button>
          </form>
        </section>
        {mode === 'live' && (can('money') || can('tasks')) && (
          <ReportEmails
            settings={data.settings}
            money={can('money')}
            tasks={can('tasks')}
            emailConfigured={data.connections?.email}
            busy={busy}
            onChange={(enabled) =>
              change({
                path: '/settings/report-emails',
                method: 'PUT',
                value: { enabled },
                message: enabled ? 'Report emails enabled' : 'Report emails turned off',
              })
            }
          />
        )}
      </section>
      <div className="settings-side">
        <section className="card" aria-labelledby="settings-help">
          <h2 id="settings-help">{language === 'ar' ? 'المساعدة' : 'Help'}</h2>
          {onHelp ? (
            <button type="button" className="secondary" onClick={onHelp}>
              {t('Help & contact')}
            </button>
          ) : (
            <a className="secondary" href={'/contact?lang=' + language}>
              {language === 'ar' ? 'تواصل معنا' : 'Contact us'}
            </a>
          )}
        </section>
        <section className="settings-group" aria-labelledby="settings-device">
          <h2 id="settings-device">
            <Compass size={18} aria-hidden="true" />
            Workspace
          </h2>
          <ThemePreference language={language || document.documentElement.lang} />
          <CompanionLook language={language || document.documentElement.lang} />
          <InstallApp />
          {user.role === 'admin' && <SetupStatus mode={mode} api={api} />}
          {user.role === 'admin' && mode === 'live' && (
            <>
              <LaunchSettings api={api} language={language || document.documentElement.lang} />
              <OwnerAlertTest api={api} language={language || document.documentElement.lang} />
            </>
          )}
        </section>
        <section className="settings-group" aria-labelledby="settings-account">
          <h2 id="settings-account">
            <Users size={18} aria-hidden="true" />
            Account and devices
          </h2>
          <section className="card">
            <CardTitle
              title="Your account & access"
              subtitle={
                mode === 'demo'
                  ? 'You’re using sample data in a demo workspace.'
                  : 'Your records are private to your account.'
              }
            />
            <div className="settings-form">
              <div className="connection-line">
                <span>Signed in as</span>
                <strong>{user.email}</strong>
              </div>
              <div className="connection-line">
                <span>Role</span>
                <span className="badge low">
                  {user.role === 'admin' ? 'Owner' : 'Family member'}
                </span>
              </div>
              <div className="access-chips">
                {user.permissions
                  .filter((p) => p !== 'assistant')
                  .map((p) => (
                    <span key={p}>
                      <Check size={11} />
                      {APP_LABELS[p]}
                    </span>
                  ))}
              </div>
              <p className="muted">
                {user.role === 'admin'
                  ? 'Manage user accounts and app permissions in Users & access.'
                  : 'To change your access or reset a password, contact your administrator.'}
              </p>
              <button className="secondary" onClick={signOut}>
                <LogOut size={15} />
                Sign out
              </button>
              <hr />
              <PasswordForm
                kind="change"
                language={language || document.documentElement.lang}
                request={api}
                disabled={mode !== 'live'}
                onDone={signOut}
              />
              <hr />
              <AccountTrust
                api={api}
                user={user}
                data={data}
                current={current}
                mode={mode}
                language={language || document.documentElement.lang}
              />
            </div>
          </section>
          <Sessions api={api} mode={mode} />
        </section>
      </div>
    </div>
  );
}
