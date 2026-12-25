import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const ROOT_DIR = path.resolve(import.meta.dirname, '..');

const IGNORED_DIRS = new Set(['node_modules', '.git', '.cache', 'coverage']);
const BINARY_EXTS = new Set([
  '.avif', '.webp', '.jpg', '.jpeg', '.png', '.gif', '.ico',
  '.woff', '.woff2', '.ttf', '.otf', '.eot',
  '.pdf', '.zip', '.gz', '.tar', '.mp4', '.mov', '.webm', '.mp3',
]);
const IGNORED_FILES = new Set(['.env.example', 'bun.lock', 'package-lock.json']);

const SECRET_PATTERNS = [
  { name: 'Private key header', re: /-----BEGIN (?:RSA |EC |DSA |OPENSSH |PGP )?PRIVATE KEY-----/ },
  { name: 'AWS access key', re: /\bAKIA[0-9A-Z]{16}\b/ },
  { name: 'Google API key', re: /\bAIza[0-9A-Za-z_-]{35}\b/ },
  { name: 'GitHub token', re: /\b(?:gh[pousr]_[A-Za-z0-9_]{36,}|github_pat_[A-Za-z0-9_]{22,})\b/ },
  { name: 'Slack token', re: /\bxox[baprs]-[0-9A-Za-z-]{10,}\b/ },
  { name: 'Stripe secret key', re: /\bsk_(?:live|test)_[0-9A-Za-z]{20,}\b/ },
  { name: 'AI provider API key', re: /\bsk-(?:proj-|ant-)[A-Za-z0-9_-]{20,}\b/ },
  { name: 'Supabase secret token', re: /\b(?:sbp_[a-f0-9]{30,}|sb_secret_[A-Za-z0-9_-]{20,})\b/ },
  {
    name: 'Hardcoded secret assignment',
    re: /\b(?:TURNSTILE_SECRET_KEY|API_SECRET|CLIENT_SECRET|PRIVATE_TOKEN|DB_PASSWORD)\s*[:=]\s*['"](?!change|your|example|placeholder)[A-Za-z0-9_\-\/+]{16,}['"]/i,
  },
];

const findings = [];

function scanText(source, text) {
  const lines = text.split(/\r?\n/);
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    for (const pattern of SECRET_PATTERNS) {
      if (pattern.re.test(line)) {
        findings.push({
          source,
          line: i + 1,
          rule: pattern.name,
        });
      }
    }
  }
}

function walkTree(dir) {
  let entries;
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch (_err) {
    return;
  }

  for (const entry of entries) {
    if (IGNORED_DIRS.has(entry.name)) continue;
    const fullPath = path.join(dir, entry.name);
    const relPath = path.relative(ROOT_DIR, fullPath).replace(/\\/g, '/');

    if (entry.isDirectory()) {
      walkTree(fullPath);
      continue;
    }

    if (!entry.isFile()) continue;
    if (IGNORED_FILES.has(entry.name)) continue;
    if (BINARY_EXTS.has(path.extname(entry.name).toLowerCase())) continue;

    // Evitar auto-coincidencia en la definición de reglas del propio escáner
    if (relPath === 'scripts/secret-scan.mjs') continue;

    try {
      const stat = fs.statSync(fullPath);
      if (stat.size > 2 * 1024 * 1024) continue;
      const buf = fs.readFileSync(fullPath);
      if (buf.includes(0)) continue; // archivo binario
      scanText(relPath, buf.toString('utf8'));
    } catch (_err) {
      // Continuar con el resto de archivos
    }
  }
}

function scanGitHistory() {
  try {
    const out = execFileSync(
      'git',
      [
        'log',
        '--all',
        '-p',
        '--no-color',
        '--',
        '.',
        ':!*.pdf',
        ':!*.avif',
        ':!*.webp',
        ':!*.jpg',
        ':!*.jpeg',
        ':!*.png',
        ':!*.woff2',
        ':!*.example',
        ':!bun.lock',
        ':!package-lock.json',
        ':!scripts/secret-scan.mjs',
      ],
      {
        cwd: ROOT_DIR,
        maxBuffer: 32 * 1024 * 1024,
        encoding: 'utf8',
      }
    );

    let currentCommit = 'unknown';
    let currentFile = 'unknown';
    const lines = out.split(/\r?\n/);

    for (const line of lines) {
      if (line.startsWith('commit ')) {
        currentCommit = line.slice(7, 19);
        continue;
      }
      if (line.startsWith('+++ b/')) {
        currentFile = line.slice(6);
        continue;
      }
      if (!line.startsWith('+') || line.startsWith('+++')) continue;
      const content = line.slice(1);
      for (const pattern of SECRET_PATTERNS) {
        if (pattern.re.test(content)) {
          findings.push({
            source: `git:${currentCommit}:${currentFile}`,
            line: 0,
            rule: pattern.name,
          });
        }
      }
    }
  } catch (err) {
    // Si no hay repo Git inicializado, advertir sin bloquear falsamente
    if (String(err?.message || '').includes('not a git repository')) {
      return;
    }
    process.stderr.write(`WARN: No se pudo completar el escaneo del historial Git: ${err?.message || err}\n`);
  }
}

walkTree(ROOT_DIR);
scanGitHistory();

if (findings.length > 0) {
  process.stderr.write(`SECRET_SCAN_FAILED: se detectaron ${findings.length} posibles secretos.\n`);
  for (const f of findings) {
    const loc = f.line > 0 ? `${f.source}:${f.line}` : f.source;
    process.stderr.write(`  - [${f.rule}] ${loc}\n`);
  }
  process.exit(1);
}

process.stdout.write('SECRET_SCAN_OK: 0 secretos detectados en el árbol de trabajo y el historial Git.\n');
process.exit(0);
