// Saves your OpenRouter key to web/.env.local. Run it yourself, in your own terminal:
//   node web/scripts/set-openrouter-key.mjs
// The key is typed hidden, checked with OpenRouter, and never printed.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';

const envFile = fileURLToPath(new URL('../.env.local', import.meta.url));
const USUAL_LENGTH = 73; // "sk-or-v1-" and 64 characters

/** Returns { info } when the key works, or { problem } in plain words. */
async function check(key) {
  if (!key) return { problem: 'Nothing was received. Right-click in this window to paste, or press Ctrl+V once.' };
  if (!key.startsWith('sk-or-')) return { problem: `That does not start with sk-or- (${key.length} characters received).` };
  if (!/^[A-Za-z0-9-]+$/.test(key)) return { problem: 'It contains spaces or symbols. Copy only the key itself.' };

  let res;
  try {
    res = await fetch('https://openrouter.ai/api/v1/key', { headers: { Authorization: `Bearer ${key}` } });
  } catch {
    return { problem: 'Could not reach OpenRouter. Check your internet connection.' };
  }
  if (res.ok) return { info: (await res.json()).data ?? {} };

  const body = await res.json().catch(() => null);
  const reason = `OpenRouter said: ${body?.error?.message || 'no reason given'} (${res.status}).`;
  if (key.length !== USUAL_LENGTH) {
    return { problem: `${reason} ${key.length} characters were received, but a key usually has ${USUAL_LENGTH}, so the copy looks incomplete or has extra text.` };
  }
  return { problem: `${reason} The length is right, so this key was probably deleted or disabled. Create a new one.` };
}

function save(key) {
  const current = existsSync(envFile) ? readFileSync(envFile, 'utf8') : '';
  const eol = current.includes('\r\n') ? '\r\n' : '\n';
  const kept = current.split(/\r?\n/).filter((line) => !line.startsWith('OPENROUTER_API_KEY='));
  while (kept.length && kept.at(-1) === '') kept.pop();
  writeFileSync(envFile, [...kept, `OPENROUTER_API_KEY=${key}`, ''].join(eol));
}

const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: Boolean(process.stdin.isTTY) });
rl._writeToOutput = () => {}; // hide typed characters
console.log('Paste your NEW OpenRouter key ONCE and press Enter. Nothing shows while you paste. Ctrl+C stops.');

let saved = false;
for await (const line of rl) {
  const typed = line.trim();
  // A key pasted several times in a row is the same key repeated.
  const parts = typed.split(/(?=sk-or-)/);
  const key = parts.length > 1 && parts.every((part) => part === parts[0]) ? parts[0] : typed;
  if (key !== typed) console.log('(It was pasted more than once. Using one copy.)');

  const { info, problem } = await check(key);
  if (problem) {
    console.log(`\nNot saved. ${problem}\nPaste the key again and press Enter, or press Ctrl+C to stop.`);
    continue;
  }
  save(key);
  saved = true;
  console.log('\nKey works and is saved.');
  console.log(info.limit == null
    ? 'WARNING: this key has NO credit limit. Set one on OpenRouter before going live.'
    : `Credit limit on this key: $${info.limit}.`);
  break;
}
rl.close();
if (!saved) process.exitCode = 1;
