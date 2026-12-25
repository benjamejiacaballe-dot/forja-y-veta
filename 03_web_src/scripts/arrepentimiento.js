/**
 * Formulario de Botón de Arrepentimiento (Ley 24.240 Art. 34, Res. 424/2020,
 * Disp. 3/2026 y Art. 1116 CCyC). Sin registro previo, 4 estados de UI:
 * listo / enviando / error / comprobante con código AR-FV-YYYYMMDD-XXXX.
 */
(() => {
  'use strict';

  const form = document.getElementById('arrepentimiento-form');
  const submitBtn = document.getElementById('arr-submit');
  const statusBox = document.getElementById('arr-status');
  const resultCard = document.getElementById('arr-result');
  const resetBtn = document.getElementById('arr-new');

  if (!form || !submitBtn || !statusBox || !resultCard) return;

  const CONSENT_STORAGE_KEY = 'forjayveta_consent_v2';

  function hasAnalyticsConsent() {
    try {
      if (navigator.globalPrivacyControl === true) return false;
      const raw = localStorage.getItem(CONSENT_STORAGE_KEY);
      if (!raw) return false;
      const parsed = JSON.parse(raw);
      return Boolean(parsed && parsed.analytics === true);
    } catch (_err) {
      return false;
    }
  }

  function trackSubmit() {
    if (!hasAnalyticsConsent()) return;
    try {
      fetch('/api/events', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ event: 'arrepentimiento_submit', detail: 'form' }),
        keepalive: true,
      }).catch(() => {});
    } catch (_err) {
      // Silencioso
    }
  }

  function showStatus(text, isError) {
    statusBox.textContent = text;
    statusBox.classList.toggle('is-error', Boolean(isError));
    statusBox.hidden = false;
  }

  function clearStatus() {
    statusBox.textContent = '';
    statusBox.classList.remove('is-error');
    statusBox.hidden = true;
  }

  function renderReceipt(data) {
    resultCard.replaceChildren();

    const heading = document.createElement('h2');
    heading.style.marginTop = '0';
    heading.textContent = 'Solicitud registrada';

    const intro = document.createElement('p');
    intro.textContent = data.message || 'Registramos tu solicitud de arrepentimiento.';

    const codeLabel = document.createElement('p');
    codeLabel.style.margin = '1rem 0 0.25rem';
    codeLabel.style.fontWeight = '700';
    codeLabel.style.color = 'var(--text-primary)';
    codeLabel.textContent = 'Código de trámite (guardalo como comprobante)';

    const codeBox = document.createElement('div');
    codeBox.className = 'legal-code-box';
    codeBox.textContent = String(data.tramiteCode || '');

    const meta = document.createElement('p');
    meta.style.marginTop = '1rem';
    meta.style.fontSize = '0.88rem';
    const receivedDate = data.receivedAt ? new Date(data.receivedAt) : new Date();
    const dateFmt = Number.isNaN(receivedDate.getTime())
      ? String(data.receivedAt || '')
      : receivedDate.toLocaleString('es-AR', { timeZone: 'America/Argentina/Salta' });
    meta.textContent = `Fecha y hora de recepción: ${dateFmt}. Plazo de confirmación: dentro de ${data.responseDeadlineHours || 24} horas. Base legal: ${data.legalBasis || 'Ley 24.240 Art. 34 y Res. 424/2020'}.`;

    const note = document.createElement('p');
    note.style.marginTop = '0.75rem';
    note.style.fontSize = '0.88rem';
    note.textContent = 'Conforme a la Disposición 3/2026 podremos verificar tu identidad por el mismo medio habitual antes de procesar la revocación, sin alterar los plazos ni la gratuidad.';

    resultCard.appendChild(heading);
    resultCard.appendChild(intro);
    resultCard.appendChild(codeLabel);
    resultCard.appendChild(codeBox);
    resultCard.appendChild(meta);
    resultCard.appendChild(note);

    form.hidden = true;
    resultCard.hidden = false;
    if (resetBtn) resetBtn.hidden = false;
    resultCard.focus();
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    clearStatus();

    const fullName = String(document.getElementById('arr-name')?.value || '').trim();
    const contact = String(document.getElementById('arr-contact')?.value || '').trim();
    const orderRef = String(document.getElementById('arr-order')?.value || '').trim();
    const serviceDate = String(document.getElementById('arr-date')?.value || '').trim();
    const reason = String(document.getElementById('arr-reason')?.value || '').trim();
    const honeypot = String(document.getElementById('arr_company_website')?.value || '');

    if (fullName.length < 2) {
      showStatus('Ingresá tu nombre y apellido (al menos 2 caracteres).', true);
      document.getElementById('arr-name')?.focus();
      return;
    }
    if (contact.length < 5) {
      showStatus('Ingresá un teléfono, WhatsApp o correo electrónico válido para responderte.', true);
      document.getElementById('arr-contact')?.focus();
      return;
    }
    if (orderRef.length < 2) {
      showStatus('Indicá la referencia del presupuesto, seña o trabajo.', true);
      document.getElementById('arr-order')?.focus();
      return;
    }

    // Estado: enviando
    submitBtn.disabled = true;
    submitBtn.textContent = 'Registrando solicitud...';
    showStatus('Enviando tu solicitud...', false);

    try {
      const payload = {
        fullName,
        contact,
        orderRef,
        serviceDate,
        reason,
        company_website: honeypot,
      };

      const resp = await fetch('/api/arrepentimiento', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        showStatus(data?.error || 'No pudimos registrar la solicitud. Revisá los datos e intentá nuevamente.', true);
        return;
      }

      clearStatus();
      trackSubmit();
      renderReceipt(data);
    } catch (_err) {
      showStatus('Hubo un problema de conexión. Intentá nuevamente en unos segundos.', true);
    } finally {
      submitBtn.disabled = false;
      submitBtn.textContent = 'Enviar solicitud de arrepentimiento';
    }
  });

  resetBtn?.addEventListener('click', () => {
    form.reset();
    clearStatus();
    resultCard.hidden = true;
    resetBtn.hidden = true;
    form.hidden = false;
    document.getElementById('arr-name')?.focus();
  });
})();
