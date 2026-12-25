import { execFileSync } from 'node:child_process';
import path from 'node:path';

const ROOT_DIR = path.resolve(import.meta.dirname, '..');

function emit(payload) {
  process.stdout.write(`${JSON.stringify(payload)}\n`);
  process.exit(0);
}

try {
  execFileSync('npm', ['run', 'check'], {
    cwd: ROOT_DIR,
    stdio: 'pipe',
    encoding: 'utf8',
    timeout: 20000,
  });
} catch (err) {
  const detail = String(err?.stderr || err?.stdout || err?.message || 'Error en npm run check').trim().slice(0, 400);
  emit({
    decision: 'continue',
    reason: `Corregí los errores de sintaxis detectados por npm run check antes de terminar: ${detail}`,
  });
}

try {
  execFileSync(process.execPath, ['scripts/secret-scan.mjs'], {
    cwd: ROOT_DIR,
    stdio: 'pipe',
    encoding: 'utf8',
    timeout: 20000,
  });
} catch (err) {
  const detail = String(err?.stderr || err?.stdout || err?.message || 'Error en secret-scan.mjs').trim().slice(0, 400);
  emit({
    decision: 'continue',
    reason: `Resolvé los hallazgos de scripts/secret-scan.mjs antes de terminar: ${detail}`,
  });
}

emit({ decision: 'allow' });
