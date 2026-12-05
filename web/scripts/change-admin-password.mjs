// Changes the super admin password. Run it yourself, in your own terminal:
//   node --env-file=web/.env.local web/scripts/change-admin-password.mjs
// The password is typed hidden and is never printed, logged or saved to a file.
import { createInterface } from 'node:readline';
import { createClient } from '@supabase/supabase-js';

const EMAIL = 'admin@pixoraautomations.com';
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const publicKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const options = { auth: { autoRefreshToken: false, persistSession: false } };

// Ends by throwing, not process.exit(), which can crash Node on Windows while a
// network connection is still closing.
process.on('uncaughtException', (error) => {
  console.error(`\n${error.message}`);
  process.exitCode = 1;
});
function stop(message) {
  throw new Error(message);
}

if (!url || !serviceKey || !publicKey) stop('Supabase settings are missing from web/.env.local.');

const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: Boolean(process.stdin.isTTY) });
const lines = rl[Symbol.asyncIterator]();
rl._writeToOutput = () => {}; // hide typed characters
async function askHidden(label) {
  console.log(label);
  const { value, done } = await lines.next();
  return done ? '' : value;
}

console.log(`New password for ${EMAIL} (12 or more characters). Nothing shows while you type.`);
const password = await askHidden('New password: ');
const repeat = await askHidden('Type it again: ');
rl.close();
if (password.length < 12) stop('Too short. Use 12 or more characters. Nothing was changed.');
if (password !== repeat) stop('The two did not match. Nothing was changed.');

const signIn = () => {
  const client = createClient(url, publicKey, options);
  return client.auth.signInWithPassword({ email: EMAIL, password }).then((result) => ({ client, ...result }));
};

const current = await signIn();
if (!current.error) {
  await current.client.auth.signOut({ scope: 'local' });
  stop('That is already the current password. Choose a different one. Nothing was changed.');
}

const admin = createClient(url, serviceKey, options);
const { data: row, error: rowError } = await admin.from('platform_admins').select('auth_user_id').eq('email', EMAIL).maybeSingle();
if (rowError || !row?.auth_user_id) stop('Could not find the super admin account. Nothing was changed.');

const { error: updateError } = await admin.auth.admin.updateUserById(row.auth_user_id, { password });
if (updateError) stop(`Supabase refused the change: ${updateError.message}`);
console.log('Password changed.');

const check = await signIn();
if (check.error) stop(`Changed, but the test sign-in failed: ${check.error.message}. Devices were NOT signed out.`);
const { error: signOutError } = await check.client.auth.signOut({ scope: 'global' });
if (signOutError) stop(`The new password works, but signing out other devices failed: ${signOutError.message}`);
console.log('New password works, and every device has been signed out. Sign in again with the new password.');
