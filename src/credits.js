// Credit and accounts paid with x402 (https://x402.org): `credits` reads the balance, `buy` makes an account, `top-up`
// adds credit. Paying signs a USDC TransferWithAuthorization (EIP-3009) with the wallet key in X402_WALLET_KEY; the key
// never leaves this process and is never printed: only the signature is sent.
import { randomBytes } from 'node:crypto';
import { parseArgs } from 'node:util';

/** The EIP-712 chain of each network a 402 can name. */
export const CHAINS = { base: 8453, 'base-sepolia': 84532 };
const TYPES = {
  TransferWithAuthorization: [
    { name: 'from', type: 'address' }, { name: 'to', type: 'address' }, { name: 'value', type: 'uint256' },
    { name: 'validAfter', type: 'uint256' }, { name: 'validBefore', type: 'uint256' }, { name: 'nonce', type: 'bytes32' },
  ],
};

/** A refusal with a message for people (and the CLI's exit code). */
export class PaymentError extends Error {
  constructor(message, code = 1) {
    super(message);
    this.code = code;
  }
}

const usdc = (units) => `$${(Number(units) / 1e6).toFixed(2)}`;
const usd = (cents) => `${cents < 0 ? '−' : ''}$${(Math.abs(cents) / 100).toFixed(2)}`;
const DEFAULT_API = 'https://llms.ink';

function endpoint(opts, path) {
  return `${(opts.api ?? DEFAULT_API).replace(/\/+$/, '')}${path}`;
}

async function send(opts, path, init) {
  const doFetch = opts.fetch ?? fetch;
  try {
    return await doFetch(endpoint(opts, path), { ...init, redirect: 'error', headers: { accept: 'application/json', ...(opts.userAgent && { 'user-agent': opts.userAgent }), ...init.headers } });
  } catch {
    throw new PaymentError(`Couldn’t reach ${endpoint(opts, '')}. Check your connection.`);
  }
}

/** The answer as JSON; a problem's `detail` (or a 402's `error`) as the error. */
async function answer(res, path) {
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new PaymentError(data?.detail || data?.error || `${res.status} ${res.statusText || 'error'} from ${path}`);
  return data;
}

/** GET /api/v0/credits: `{balance, entries, newLinkCents}` (US cents) for the account of `key`. */
export async function getCredits({ key, ...opts } = {}) {
  if (!key) throw new PaymentError('Set LLMS_INK_KEY (or --key) to an account’s API key.', 2);
  const res = await send(opts, '/api/v0/credits', { method: 'GET', headers: { authorization: `Bearer ${key}` } });
  return answer(res, '/api/v0/credits');
}

/** Signs `req` (one entry of a 402's `accepts`) from `walletKey`: the X-PAYMENT value and who paid. */
export async function signPayment(req, walletKey, { now = Date.now() } = {}) {
  const chainId = CHAINS[req?.network];
  if (!chainId) throw new PaymentError(`Can’t pay on network “${req?.network}”: only ${Object.keys(CHAINS).join(' and ')}.`);
  if (req.scheme !== 'exact' || !req.payTo || !req.asset || !req.extra?.name || !req.extra?.version || !/^\d+$/.test(String(req.maxAmountRequired))) throw new PaymentError('The 402 doesn’t describe an x402 “exact” USDC payment.');
  const { privateKeyToAccount } = await import('viem/accounts');
  let wallet;
  try {
    wallet = privateKeyToAccount(normalizeKey(walletKey));
  } catch {
    throw new PaymentError('X402_WALLET_KEY isn’t a private key (32 bytes, hex).', 2);
  }
  const seconds = Math.floor(now / 1000);
  const authorization = {
    from: wallet.address, to: req.payTo, value: String(req.maxAmountRequired),
    validAfter: String(seconds - 60), validBefore: String(seconds + Number(req.maxTimeoutSeconds || 60)),
    nonce: `0x${randomBytes(32).toString('hex')}`,
  };
  const signature = await wallet.signTypedData({
    domain: { name: req.extra.name, version: req.extra.version, chainId, verifyingContract: req.asset },
    types: TYPES,
    primaryType: 'TransferWithAuthorization',
    message: { ...authorization, value: BigInt(authorization.value), validAfter: BigInt(authorization.validAfter), validBefore: BigInt(authorization.validBefore) },
  });
  const payload = { x402Version: 1, scheme: 'exact', network: req.network, payload: { signature, authorization } };
  return { header: Buffer.from(JSON.stringify(payload)).toString('base64'), payer: wallet.address };
}

function normalizeKey(key) {
  const text = String(key ?? '').trim();
  return /^0x/i.test(text) ? text : `0x${text}`;
}

/**
 * One paid POST: asks, reads the 402, and (unless `dryRun`) signs exactly what it asked and sends it again. Returns
 * `{quote}` for a dry run, else `{quote, paid, receipt}`: the answer and the decoded X-PAYMENT-RESPONSE.
 */
async function pay(path, { key, walletKey, body, dryRun, now, ...opts }) {
  const headers = { ...(body && { 'content-type': 'application/json' }), ...(key && { authorization: `Bearer ${key}` }) };
  const init = { method: 'POST', headers, ...(body && { body: JSON.stringify(body) }) };
  const asked = await send(opts, path, init);
  if (asked.status !== 402) {
    await answer(asked, path);
    throw new PaymentError(`Expected a 402 with what to pay from POST ${path}, got ${asked.status}.`);
  }
  const quote = (await asked.json().catch(() => null))?.accepts?.[0];
  if (!quote) throw new PaymentError(`POST ${path} answered 402 without \`accepts\`.`);
  if (dryRun) return { quote };
  if (!walletKey) throw new PaymentError('Set X402_WALLET_KEY to the private key of a wallet holding the USDC. It stays on this machine.', 2);
  const { header, payer } = await signPayment(quote, walletKey, { now });
  const res = await send(opts, path, { ...init, headers: { ...headers, 'x-payment': header } });
  const data = await res.json().catch(() => null);
  if (res.status === 402) throw new PaymentError(`Payment refused: ${data?.error || 'no reason given'}. Nothing was taken.`);
  if (!res.ok) throw new PaymentError(data?.detail || `${res.status} from POST ${path}`);
  let receipt = null;
  try { receipt = JSON.parse(Buffer.from(res.headers.get('x-payment-response') ?? '', 'base64').toString()); } catch { /* none */ }
  return { quote, paid: data, receipt, payer };
}

/** POST /api/v0/accounts paid with x402: `{quote}` with `dryRun`, else also `paid` = `{account, key, credits, transaction}`. */
export function buyAccount(opts = {}) {
  return pay('/api/v0/accounts', { ...opts, key: undefined });
}

/** POST /api/v0/credits with `{cents}` for the account of `key`, paid with x402: `paid` = `{credits, transaction}`. */
export function topUp({ cents, ...opts } = {}) {
  if (!opts.key) throw new PaymentError('Set LLMS_INK_KEY (or --key) to the API key of the account to add credit to.', 2);
  if (!Number.isInteger(cents) || cents <= 0) throw new PaymentError('Give an amount in dollars, like 5 or 2.50.', 2);
  return pay('/api/v0/credits', { ...opts, body: { cents } });
}

const HELP = `Usage
  llms-ink credits [--json]                 the account's credit balance and latest rows (needs LLMS_INK_KEY)
  llms-ink buy [--yes] [--json]             buy an account with x402: an API key and its price as credit
  llms-ink top-up <dollars> [--yes] [--json]  add credit to the account of LLMS_INK_KEY with x402

Paying signs a USDC transfer on Base with the wallet key in X402_WALLET_KEY. The key is never printed or sent;
only the signature is. Without --yes, buy and top-up only show what would be paid.

Options
      --yes          pay (otherwise nothing is signed)
      --json         the answer as JSON
      --api <url>    API base URL (or LLMS_INK_API)
      --key <key>    API key (or LLMS_INK_KEY)
  -h, --help         this help

Docs: https://llms.ink/docs/#credits`;

/** `llms-ink credits | buy | top-up`. 0 done (or a dry run), 1 failed or refused, 2 wrong usage. */
export async function cmdCredits(command, argv, { env, stdout, stderr, fetch: fetchImpl, userAgent }) {
  const out = (text) => stdout.write(`${text}\n`);
  try {
    let parsed;
    try {
      parsed = parseArgs({ args: argv, allowPositionals: true, options: { yes: { type: 'boolean' }, json: { type: 'boolean' }, api: { type: 'string' }, key: { type: 'string' }, quiet: { type: 'boolean' }, help: { type: 'boolean', short: 'h' } } });
    } catch (err) {
      throw new PaymentError(`${err.message.replace(/\. To specify.*$/, '')}\nRun llms-ink ${command} --help for the options.`, 2);
    }
    const { values, positionals } = parsed;
    if (values.help) { out(HELP); return 0; }
    const opts = { api: values.api ?? env.LLMS_INK_API, fetch: fetchImpl, userAgent };
    const key = (values.key ?? env.LLMS_INK_KEY)?.trim() || undefined;
    if (command === 'credits') {
      if (positionals.length) throw new PaymentError('credits takes no arguments.', 2);
      if (values.yes) throw new PaymentError('--yes is for buy and top-up.', 2);
      const c = await getCredits({ ...opts, key });
      if (values.json) { out(JSON.stringify(c, null, 2)); return 0; }
      const rows = (c.entries ?? []).slice(0, 10).map((e) => `  ${usd(e.cents).padStart(9)}  ${e.kind.padEnd(8)} ${new Date(e.at).toISOString().slice(0, 16).replace('T', ' ')} UTC`);
      out([`Credit: ${usd(c.balance)}${c.newLinkCents ? ` · ${c.newLinkCents}¢ a new link past the free allowance` : ''}`, ...(rows.length ? ['Latest:', ...rows] : [])].join('\n'));
      return 0;
    }
    let cents;
    if (command === 'top-up') {
      if (positionals.length !== 1) throw new PaymentError('Give an amount in dollars: llms-ink top-up 5', 2);
      if (!/^\d+(\.\d{1,2})?$/.test(positionals[0])) throw new PaymentError('Give an amount in dollars, like 5 or 2.50.', 2);
      cents = Math.round(Number(positionals[0]) * 100);
    } else if (positionals.length) {
      throw new PaymentError('buy takes no arguments.', 2);
    }
    const walletKey = env.X402_WALLET_KEY;
    const run = (dryRun) => (command === 'buy' ? buyAccount({ ...opts, walletKey, dryRun }) : topUp({ ...opts, key, cents, walletKey, dryRun }));
    const result = await run(!values.yes);
    const q = result.quote;
    if (!values.yes) {
      if (values.json) out(JSON.stringify({ paid: false, quote: q }, null, 2));
      else out(`Would pay ${usdc(q.maxAmountRequired)} USDC on ${q.network} to ${q.payTo}\n  for: ${q.description}\nNothing was signed. Run again with --yes to pay from X402_WALLET_KEY.`);
      return 0;
    }
    const { paid, receipt, payer } = result;
    if (values.json) { out(JSON.stringify({ ...paid, receipt }, null, 2)); return 0; }
    const lines = [`Paid ${usdc(q.maxAmountRequired)} USDC on ${receipt?.network ?? q.network} from ${payer}. Transaction ${paid.transaction ?? receipt?.transaction ?? 'unknown'}.`];
    if (paid.key) lines.push(`Account ${paid.account}`, `API key ${paid.key}   (shown once: keep it, e.g. as LLMS_INK_KEY)`);
    lines.push(`Credit: ${usd(paid.credits?.balance ?? 0)}`);
    out(lines.join('\n'));
    return 0;
  } catch (err) {
    if (err instanceof PaymentError) {
      stderr.write(`llms-ink: ${err.message}\n`);
      return err.code;
    }
    stderr.write(`llms-ink: ${err?.message ?? err}\n`);
    return 1;
  }
}
