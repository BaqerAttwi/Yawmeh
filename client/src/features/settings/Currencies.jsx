import { formText } from '../../../../shared/companion-form-language.js';
import { HelpNote } from '../../components/ui.jsx';
import { workspaceText } from '../../lib/workspace-text.js';
import { CreationGuide } from '../demo/CreationGuide.jsx';
import React, { useState } from 'react';
import {
  currencyCatalog,
  currencyLabel,
  currencyDefinition,
  currencyInputSchema,
  rateSchema,
  missingLbpExpenseRate,
} from '../../../../shared/currency.js';
export function Currencies({ settings, change, busy, language }) {
  const t = workspaceText(language);
  const catalog = currencyCatalog(settings),
    home = settings.home_currency || 'USD';
  const [error, setError] = useState('');
  const references = catalog.filter((c) => c.rate > 0 && (c.code === 'USD' || c.code === home));
  async function add(event) {
    event.preventDefault();
    const form = event.currentTarget;
    setError('');
    try {
      const value = currencyInputSchema.parse(
          Object.fromEntries(new FormData(event.currentTarget))
        ),
        added = currencyDefinition(value, settings);
      const saved = await change({
        path: '/currencies',
        value,
        demo: (d) => {
          d.settings.custom_currencies = [...currencyCatalog(d.settings).slice(2), added];
        },
        message: 'Currency added. It is ready for new entries.',
      });
      if (saved) form.reset();
    } catch (e) {
      setError(e.issues?.[0]?.message || e.message);
    }
  }
  async function update(event, currency) {
    event.preventDefault();
    setError('');
    try {
      const v = Object.fromEntries(new FormData(event.currentTarget)),
        value = { currency, rate: rateSchema.parse(v.rate), reference: v.reference };
      await change({
        path: '/currencies/rate',
        method: 'PUT',
        value,
        demo: (d) => {
          const all = currencyCatalog(d.settings),
            rate = rateSchema.parse(
              Math.round(value.rate * all.find((c) => c.code === value.reference).rate * 1e6) / 1e6
            );
          if (currency === 'LBP') d.settings.current_rate = rate;
          else {
            all.find((c) => c.code === currency).rate = rate;
            d.settings.custom_currencies = all.slice(2);
          }
        },
        message: 'Default rate updated. Saved transactions are unchanged.',
      });
    } catch (e) {
      setError(e.issues?.[0]?.message || e.message);
    }
  }
  return (
    <section className="card settings-currencies">
      <div className="card-heading">
        <div>
          <h3>Your currencies</h3>
          <p>Set the currency your reports open in and manage exchange rates.</p>
        </div>
        <bdi className="settings-currency-code">{home}</bdi>
      </div>
      <div className="settings-currency-body">
        <form
          data-tour="home-currency"
          className="currency-home"
          onSubmit={(e) => {
            e.preventDefault();
            const currency = new FormData(e.currentTarget).get('currency');
            change({
              path: '/currencies/home',
              method: 'PUT',
              value: { currency },
              demo: (d) => {
                d.settings.home_currency = currency;
              },
              message: 'Home currency updated',
            });
          }}
        >
          <label className="field">
            <span>Home currency</span>
            <select aria-label="Home currency" name="currency" key={home} defaultValue={home}>
              {catalog
                .filter((c) => c.rate > 0)
                .map((c) => (
                  <option key={c.code} value={c.code}>
                    {currencyLabel(c)}
                  </option>
                ))}
            </select>
          </label>
          <button className="primary" disabled={busy}>
            Save home currency
          </button>
        </form>
        <HelpNote language={language}>
          {t(
            'Reports open in your home currency. Each transaction still has its own currency. USD is the fixed reference for storing rates.'
          )}
        </HelpNote>
        <CreationGuide kind="currency" language={language} />
        <details>
          <summary>Add a currency</summary>
          <form className="currency-add" onSubmit={add}>
            <label className="field">
              <span>Currency name (optional)</span>
              <input name="name" maxLength={40} placeholder="e.g. Euro" />
            </label>
            <label className="field">
              <span>Symbol (optional)</span>
              <input name="symbol" maxLength={12} placeholder="e.g. €" />
            </label>
            <label className="field">
              <span>1 of this reference currency</span>
              <select name="reference">
                {references.map((c) => (
                  <option key={c.code} value={c.code}>
                    {currencyLabel(c)}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>Equals this many of the new currency</span>
              <input
                name="rate"
                type="number"
                min="0.000001"
                max="1000000"
                step="0.000001"
                required
              />
            </label>
            <button className="primary" disabled={busy}>
              Add currency
            </button>
          </form>
        </details>
        <div className="currency-rate-list">
          {catalog.map((c) => (
            <article key={c.code}>
              <strong>{currencyLabel(c)}</strong>
              <p>
                {c.rate
                  ? `1 USD = ${Number(c.rate).toLocaleString('en-US', { maximumFractionDigits: 6 })} ${c.code}`
                  : t('Rate not set yet')}
              </p>
              {c.code === 'LBP' && !c.rate ? (
                <>
                  <p>{t('Set today’s rate so lira expenses can be converted')}</p>
                  <DefaultRateForm
                    currency={c}
                    references={references}
                    busy={busy}
                    onSubmit={(e) => update(e, c.code)}
                  />
                </>
              ) : (
                c.code !== 'USD' && (
                  <details>
                    <summary>Change default rate</summary>
                    <DefaultRateForm
                      currency={c}
                      references={references.filter((r) => r.code !== c.code)}
                      busy={busy}
                      onSubmit={(e) => update(e, c.code)}
                    />
                  </details>
                )
              )}
            </article>
          ))}
        </div>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <HelpNote language={language}>
          {t(
            'New rates affect new entries only. Budgets, savings-goal targets and subscription plan amounts remain labeled in USD.'
          )}
        </HelpNote>
      </div>
    </section>
  );
}
export function CurrencyFields({
  settings,
  currency,
  setCurrency,
  language = 'en',
  compact = false,
  expense = false,
  requireChoice = false,
  amountField,
  afterAmount,
}) {
  const t = (text) => formText(text, language);
  const catalog = currencyCatalog(settings),
    home = settings.home_currency || 'USD',
    [reference, setReference] = useState('USD');
  const base = currency === 'USD' ? 'USD' : reference === currency ? 'USD' : reference,
    source = catalog.find((c) => c.code === currency),
    referenceRate = catalog.find((c) => c.code === base)?.rate;
  const rate =
    source?.rate && referenceRate ? Math.round((source.rate / referenceRate) * 1e6) / 1e6 : '';
  const needsRate = rate === '' || !rateSchema.safeParse(rate).success;
  const rateFields = (
    <>
      {expense && currency === 'LBP' && needsRate && (
        <p className="form-hint">{t(missingLbpExpenseRate)}</p>
      )}
      <div className="field-pair">
        <label className="field">
          <span>{t('Rate compared to')}</span>
          <select
            aria-label={t('Rate compared to')}
            name="rate_reference"
            value={base}
            onChange={(e) => setReference(e.target.value)}
          >
            {catalog
              .filter(
                (c) =>
                  c.rate > 0 &&
                  (c.code === 'USD' ||
                    (currency !== 'USD' && c.code === home && c.code !== currency))
              )
              .map((c) => (
                <option key={c.code} value={c.code}>
                  {currencyLabel(c)}
                </option>
              ))}
          </select>
        </label>
        <label className="field">
          <span>{t(`1 ${base} equals how many ${currency}?`)}</span>
          <input
            aria-label={t('Exchange rate')}
            key={currency + base + rate}
            name="unit_rate"
            type="number"
            defaultValue={rate}
            readOnly={currency === 'USD'}
            min="0.000001"
            max="1000000"
            step="0.000001"
            required
          />
        </label>
      </div>
      <HelpNote language={language}>
        {t(
          'This rate is saved with this entry. It does not change your Settings default or older records. Add currencies in Settings → Your currencies.'
        )}
      </HelpNote>
    </>
  );
  const picker = (
    <label className="field">
      <span>{t(amountField ? 'Currency' : 'Currency for this entry')}</span>
      <select
        aria-label={t('Currency')}
        name="currency"
        value={currency}
        required={requireChoice}
        onChange={(e) => setCurrency(e.target.value)}
      >
        {requireChoice && (
          <option value="" disabled>
            {language === 'ar' ? 'اختار العملة' : 'Choose currency'}
          </option>
        )}
        {catalog.map((c) => (
          <option key={c.code} value={c.code}>
            {amountField ? c.code : currencyLabel(c)}
          </option>
        ))}
      </select>
    </label>
  );
  return (
    <>
      {amountField ? (
        <div className="expense-amount-currency">
          {amountField}
          {picker}
        </div>
      ) : (
        picker
      )}
      {afterAmount}
      {currency &&
        currency !== 'USD' &&
        (compact ? (
          <details
            className="entry-extra"
            open={needsRate}
            onInvalid={(event) => {
              event.currentTarget.open = true;
            }}
          >
            <summary>{language === 'ar' ? 'سعر الصرف' : 'Exchange rate'}</summary>
            {rateFields}
          </details>
        ) : (
          rateFields
        ))}
    </>
  );
}

function DefaultRateForm({ currency, references, busy, onSubmit }) {
  const [reference, setReference] = useState('USD'),
    base = references.find((c) => c.code === reference)?.rate || 1,
    rate = currency.rate ? Math.round((currency.rate / base) * 1e6) / 1e6 : '';
  return (
    <form onSubmit={onSubmit}>
      <label className="field">
        <span>1 reference currency</span>
        <select name="reference" value={reference} onChange={(e) => setReference(e.target.value)}>
          {references.map((c) => (
            <option key={c.code} value={c.code}>
              {currencyLabel(c)}
            </option>
          ))}
        </select>
      </label>
      <label className="field">
        <span>Equals how many {currency.code}?</span>
        <input
          name="rate"
          type="number"
          key={reference + rate}
          defaultValue={rate}
          min="0.000001"
          max="1000000"
          step="0.000001"
          required
        />
      </label>
      <button className="secondary" disabled={busy}>
        Save rate
      </button>
    </form>
  );
}
