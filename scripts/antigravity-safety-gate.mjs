import fs from 'node:fs';

function emit(payload) {
  process.stdout.write(`${JSON.stringify(payload)}\n`);
  process.exit(0);
}

const DENY_RULES = [
  {
    name: 'env_access',
    reason: 'Bloqueado por política de seguridad: acceso a archivos .env reales no permitido.',
    test: (text) => /(^|[\s"'`\/=:])\.env(?!\.example\b)(\.[a-z0-9_-]+)?([\s"'`\/]|$)/i.test(text),
  },
  {
    name: 'destructive_rm',
    reason: 'Bloqueado por política de seguridad: comando destructivo rm -rf detectado.',
    test: (text) => /\brm\s+(?:-[a-zA-Z]*r[a-zA-Z]*f|-[a-zA-Z]*f[a-zA-Z]*r|--recursive\s+--force|--force\s+--recursive|-r\s+-f|-f\s+-r)\b/i.test(text),
  },
  {
    name: 'service_role_exposure',
    reason: 'Bloqueado por política de seguridad: referencia a clave privilegiada service_role.',
    test: (text) => /\bservice_role\b/i.test(text),
  },
  {
    name: 'permissive_rls',
    reason: 'Bloqueado por política de seguridad: política RLS permisiva USING (true) detectada.',
    test: (text) => /\bUSING\s*\(\s*true\s*\)/i.test(text),
  },
];

function extractCandidateStrings(value, acc = []) {
  if (typeof value === 'string') {
    acc.push(value);
  } else if (Array.isArray(value)) {
    for (const item of value) extractCandidateStrings(item, acc);
  } else if (value && typeof value === 'object') {
    for (const [key, val] of Object.entries(value)) {
      if (key === 'reason' || key === 'description' || key === 'toolSummary' || key === 'toolAction') {
        continue;
      }
      extractCandidateStrings(val, acc);
    }
  }
  return acc;
}

try {
  const raw = fs.readFileSync(0, 'utf8').trim();
  if (!raw) {
    emit({ decision: 'deny', reason: 'Fail-closed: entrada JSON vacía en antigravity-safety-gate.' });
  }

  const parsed = JSON.parse(raw);
  if (!parsed || typeof parsed !== 'object') {
    emit({ decision: 'deny', reason: 'Fail-closed: estructura JSON inválida en antigravity-safety-gate.' });
  }

  // Solo inspeccionar los campos de entrada/parámetros de la herramienta cuando existen
  const target = parsed.tool_input ?? parsed.toolInput ?? parsed.input ?? parsed.args ?? parsed;
  const strings = extractCandidateStrings(target);
  const combined = strings.join('\n');

  for (const rule of DENY_RULES) {
    if (rule.test(combined)) {
      emit({ decision: 'deny', reason: rule.reason });
    }
  }

  emit({ decision: 'allow' });
} catch (_err) {
  emit({ decision: 'deny', reason: 'Fail-closed: error inesperado al validar la política de seguridad.' });
}
