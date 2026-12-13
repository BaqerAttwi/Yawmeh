import React, { useEffect, useRef, useState } from 'react';
import { Camera, Image } from 'lucide-react';
import { request } from '../../lib/request.js';
import { AIUsesLeft, refreshAIUsage, useAIStatus } from './AIUsage.jsx';
import {
  companionRequestTimeoutMs,
  companionStatusMessage,
} from '../../../../shared/companion-status.js';
import { receiptScanCategories } from '../../../../shared/expense-splits.js';

async function jpegData(file) {
  if (file.size > 25 * 1024 * 1024 || file.type === 'image/svg+xml') throw new Error('photo');
  const url = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
  const photo = new window.Image();
  photo.src = url;
  await photo.decode();
  const scale = Math.min(1, 2200 / Math.max(photo.naturalWidth, photo.naturalHeight));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(photo.naturalWidth * scale));
  canvas.height = Math.max(1, Math.round(photo.naturalHeight * scale));
  const context = canvas.getContext('2d', { alpha: false });
  context.fillStyle = getComputedStyle(document.documentElement)
    .getPropertyValue('--image-matte')
    .trim();
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(photo, 0, 0, canvas.width, canvas.height);
  for (const quality of [0.86, 0.72, 0.56]) {
    const encoded = canvas.toDataURL('image/jpeg', quality).split(',')[1];
    if (encoded?.length && encoded.length <= 1000000) return encoded;
  }
  throw new Error('photo');
}

export function ReceiptScan({ available, usage, busy, language, categories, onReview, onManual }) {
  const ar = language === 'ar',
    t = (en, arabic) => (ar ? arabic : en);
  const camera = useRef(),
    gallery = useRef(),
    active = useRef(null);
  const [scanning, setScanning] = useState(false),
    [error, setError] = useState(''),
    [denial, setDenial] = useState(null);
  const limit = usage?.remaining === 0 ? usage : denial?.previousUsage === usage ? denial : null;
  useEffect(
    () => () => {
      active.current?.abort();
    },
    []
  );
  async function scan(event) {
    const file = event.currentTarget.files[0];
    event.currentTarget.value = '';
    if (!file || active.current || !available || busy || limit) return;
    const controller = new AbortController();
    active.current = controller;
    setScanning(true);
    setError('');
    setDenial(null);
    try {
      const image = await jpegData(file).catch(() => {
        throw new Error('photo');
      });
      if (controller.signal.aborted) return;
      const result = await request(
        '/companion/receipt',
        'POST',
        { image, categories: receiptScanCategories(categories), language: ar ? 'ar' : 'en' },
        { timeoutMs: companionRequestTimeoutMs, signal: controller.signal }
      );
      if (!controller.signal.aborted) onReview(result);
    } catch (failure) {
      if (controller.signal.aborted) return;
      if (failure.code === 'daily_ai_limit') {
        setDenial({ limit: failure.allowance?.limit, previousUsage: usage });
        return;
      }
      setError(
        failure.message === 'photo' || failure.code === 'invalid_image'
          ? t('Choose a readable photo under 25 MB.', 'اختار صورة واضحة حجمها أقل من ٢٥ ميغابايت.')
          : failure.code === 'invalid_response'
            ? t(
                'Couldn’t read this receipt. Try a closer photo with the total visible.',
                'ما قدرنا نقرا هالإيصال. جرّب تصوّره من أقرب وخلّي المجموع مبين.'
              )
            : ['timeout', 'request_timeout'].includes(failure.code)
              ? t('That took too long. Try again.', 'أخد وقت أكتر من اللازم. جرّب مرّة تانية.')
              : ['provider_request', 'provider_auth', 'model_unavailable'].includes(failure.code)
                ? t(
                    'Receipt scanning is set up wrong. Please tell the owner.',
                    'إعدادات مسح الإيصالات فيها مشكلة. خبّر صاحب التطبيق.'
                  )
                : ['provider_quota', 'unavailable'].includes(failure.code)
                  ? t(
                      'Scanning is busy right now. Try again in a few minutes.',
                      'مسح الإيصالات مشغول هلّق. جرّب بعد كم دقيقة.'
                    )
                  : failure.status === 429
                    ? failure.allowance
                      ? companionStatusMessage(failure.code, language, failure.allowance)
                      : t(
                          'The scan limit was reached. Try again later or log the expense manually.',
                          'وصلت لحدّ المسح. جرّب بعدين أو سجّل المصروف بإيدك.'
                        )
                    : t(
                        'Receipt scanning is unavailable. Try again or log the expense manually.',
                        'مسح الإيصالات مش متاح. جرّب مرّة تانية أو سجّل المصروف بإيدك.'
                      )
      );
    } finally {
      refreshAIUsage();
      active.current = null;
      if (!controller.signal.aborted) setScanning(false);
    }
  }
  return (
    <div className="companion-tools">
      <strong>{t('Scan a receipt', 'مسح إيصال')}</strong>
      <small>
        {available
          ? t(
              'Your photo and category names are sent to Google Gemini to read and categorize the receipt. Yawmeh keeps no copy of the photo.',
              'الصورة وأسماء الفئات بتنبعت لـ Google Gemini ليقرا الإيصال ويصنّف الأغراض. يومِه ما بيحتفظ بنسخة من الصورة.'
            )
          : t(
              'Receipt scanning needs the online AI connection. You can still add an expense manually.',
              'مسح الإيصال بده اتصال بالذكاء الاصطناعي. فيك بعدك تضيف المصروف بإيدك.'
            )}
      </small>
      {available && <AIUsesLeft usage={usage} language={language} />}
      <div className="button-row">
        <button
          type="button"
          disabled={!available || busy || scanning || !!limit}
          onClick={() => camera.current?.click()}
        >
          <Camera size={15} />
          {t('Snap a receipt', 'صوّر الإيصال')}
        </button>
        <button
          type="button"
          disabled={!available || busy || scanning || !!limit}
          onClick={() => gallery.current?.click()}
        >
          <Image size={15} />
          {t('Choose photo', 'اختار صورة')}
        </button>
      </div>
      <input
        type="file"
        accept="image/*"
        capture="environment"
        ref={camera}
        hidden
        onChange={scan}
      />
      <input type="file" accept="image/*" ref={gallery} hidden onChange={scan} />
      {scanning && <small role="status">{t('Reading receipt…', 'عم نقرا الإيصال…')}</small>}
      {error && <small role="alert">{error}</small>}
      {limit && (
        <>
          <small role="status">{companionStatusMessage('daily_ai_limit', language, limit)}</small>
          <button type="button" className="secondary" onClick={onManual}>
            {t('Add it by hand', 'سجّله بإيدك')}
          </button>
        </>
      )}
    </div>
  );
}

export function WorkspaceReceiptScan(props) {
  const status = useAIStatus();
  if (!status)
    return (
      <p role="status">
        {props.language === 'ar' ? 'عم نتحقّق من اتصال المسح…' : 'Checking receipt scanning…'}
      </p>
    );
  return <ReceiptScan {...props} available={status.available} usage={status.usage} />;
}
