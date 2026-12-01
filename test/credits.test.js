import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts';
import { verifyTypedData } from 'viem';
import { buyAccount, getCredits, main, topUp } from '../src/cli.js';
import { KEY } from './mock.js';

// A stand-in for llms.ink's x402 routes: 402 with `accepts`, then a signed X-PAYMENT checked here with viem, as a
// facilitator would check it. No network, no real wallet: the key is made for this run and holds nothing.
const WALLET = generatePrivateKey();
const PAYER = privateKeyToAccount(WALLET).address;
const PAY_TO = '0x1111111111111111111111111111111111111111';
const ASSET = '0x036CbD53842c5426634e7929541eC2318f3dCF7e';
const TYPES = { TransferWithAuthorization: [
  { name: 'from', type: 'address' }, { name: 'to', type: 'address' }, { name: 'value', type: 'uint256' },
  { name: 'validAfter', type: 'uint256' }, { name: 'validBefore', type: 'uint256' }, { name: 'nonce', type: 'bytes32' },
] };

let api, server, requests, balance, refuse;
const accepts = (origin, path, cents, description) => ({
  scheme: 'exact', network: 'base-sepolia', maxAmountRequired: String(cents * 10_000), resource: `${origin}${path}`, description,
  mimeType: 'application/json', payTo: PAY_TO, maxTimeoutSeconds: 120, asset: ASSET, extra: { name: 'USDC', version: '2' },
});

async function verify(header, req) {
  const p = JSON.parse(Buffer.from(header, 'base64').toString());
  assert.equal(p.x402Version, 1);
  assert.equal(p.scheme, 'exact');
  assert.equal(p.network, req.network);
  const a = p.payload.authorization;
  assert.equal(a.to, req.payTo);
  assert.equal(a.value, req.maxAmountRequired);
  assert.match(a.nonce, /^0x[0-9a-f]{64}$/);
  const now = Math.floor(Date.now() / 1000);
  assert.ok(Number(a.validAfter) <= now && Number(a.validBefore) > now && Number(a.validBefore) <= now + req.maxTimeoutSeconds + 5);
  return verifyTypedData({
    address: a.from, domain: { name: req.extra.name, version: req.extra.version, chainId: 84532, verifyingContract: req.asset },
    types: TYPES, primaryType: 'TransferWithAuthorization',
    message: { ...a, value: BigInt(a.value), validAfter: BigInt(a.validAfter), validBefore: BigInt(a.validBefore) },
    signature: p.payload.signature,
  });
}

test.before(async () => {
  server = createServer(async (req, res) => {
    let body = '';
    for await (const chunk of req) body += chunk;
    const url = new URL(req.url, api);
    requests.push({ method: req.method, path: url.pathname, body, authorization: req.headers.authorization, payment: req.headers['x-payment'] });
    const json = (status, value, headers = {}) => { res.writeHead(status, { 'content-type': 'application/json', ...headers }); res.end(JSON.stringify(value)); };
    const keyed = req.headers.authorization === `Bearer ${KEY}`;
    if (url.pathname === '/api/v0/credits' && req.method === 'GET') {
      if (!keyed) return json(401, { code: 'key_required', detail: 'Send Authorization: Bearer lk_… with an account’s API key.' });
      return json(200, { balance, entries: [{ ref: 'links:1', cents: -1, kind: 'links', at: Date.UTC(2026, 10, 24, 12) }, { ref: 'x402:0xabc', cents: 500, kind: 'payment', at: Date.UTC(2026, 10, 24, 11) }], newLinkCents: 1 });
    }
    let cents, description;
    if (url.pathname === '/api/v0/accounts' && req.method === 'POST') [cents, description] = [500, 'An llms.ink account with an API key and $5.00 of credit'];
    else if (url.pathname === '/api/v0/credits' && req.method === 'POST') {
      if (!keyed) return json(401, { code: 'key_required', detail: 'Send Authorization: Bearer lk_… with an account’s API key.' });
      cents = JSON.parse(body).cents;
      description = `$${(cents / 100).toFixed(2)} of llms.ink credit`;
    } else return json(404, { detail: 'Not found.' });
    const req402 = accepts(api, url.pathname, cents, description);
    const header = req.headers['x-payment'];
    if (!header) return json(402, { x402Version: 1, error: 'X-PAYMENT header is required', accepts: [req402] });
    if (refuse) return json(402, { x402Version: 1, error: refuse, accepts: [req402] });
    if (!(await verify(header, req402))) return json(402, { x402Version: 1, error: 'invalid_exact_evm_payload_signature', accepts: [req402] });
    balance += cents;
    const receipt = Buffer.from(JSON.stringify({ success: true, transaction: '0xfeed', network: 'base-sepolia', payer: PAYER })).toString('base64');
    if (url.pathname === '/api/v0/accounts') return json(201, { account: 'acct123', key: KEY, credits: { balance }, transaction: '0xfeed' }, { 'x-payment-response': receipt });
    return json(200, { credits: { balance }, transaction: '0xfeed' }, { 'x-payment-response': receipt });
  });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  api = `http://127.0.0.1:${server.address().port}`;
});
test.after(() => new Promise((done) => server.close(done)));
test.beforeEach(() => { requests = []; balance = 0; refuse = null; });

async function cli(argv, env = {}) {
  let stdout = '', stderr = '';
  const code = await main({ argv, env: { LLMS_INK_API: api, ...env }, stdout: { write: (s) => { stdout += s; } }, stderr: { write: (s) => { stderr += s; } } });
  return { code, stdout, stderr };
}

test('buy without --yes shows the price and signs nothing', async () => {
  const r = await cli(['buy'], { X402_WALLET_KEY: WALLET });
  assert.equal(r.code, 0, r.stderr);
  assert.match(r.stdout, /Would pay \$5\.00 USDC on base-sepolia to 0x1111/);
  assert.match(r.stdout, /--yes/);
  assert.equal(requests.length, 1);
  assert.equal(requests[0].payment, undefined);
  assert.ok(!r.stdout.includes(WALLET.slice(2)) && !r.stderr.includes(WALLET.slice(2)));
});

test('buy --yes: 402, then a signed EIP-3009 authorization in X-PAYMENT that verifies; prints the account and key', async () => {
  const r = await cli(['buy', '--yes'], { X402_WALLET_KEY: WALLET });
  assert.equal(r.code, 0, r.stderr);
  assert.deepEqual(requests.map((q) => [q.method, q.path, !!q.payment]), [['POST', '/api/v0/accounts', false], ['POST', '/api/v0/accounts', true]]);
  assert.equal(JSON.parse(Buffer.from(requests[1].payment, 'base64').toString()).payload.authorization.from, PAYER);
  assert.match(r.stdout, /Paid \$5\.00 USDC on base-sepolia/);
  assert.match(r.stdout, /Account acct123/);
  assert.ok(r.stdout.includes(`API key ${KEY}`));
  assert.match(r.stdout, /Credit: \$5\.00/);
  // The wallet key is never printed or sent.
  const sent = JSON.stringify(requests);
  for (const text of [r.stdout, r.stderr, sent]) assert.ok(!text.includes(WALLET.slice(2)));
});

test('buy --yes without X402_WALLET_KEY is a usage error after the quote', async () => {
  const r = await cli(['buy', '--yes']);
  assert.equal(r.code, 2);
  assert.match(r.stderr, /X402_WALLET_KEY/);
  assert.ok(requests.every((q) => !q.payment));
});

test('a refused payment shows the facilitator’s error', async () => {
  refuse = 'insufficient_funds';
  const r = await cli(['buy', '--yes'], { X402_WALLET_KEY: WALLET });
  assert.equal(r.code, 1);
  assert.match(r.stderr, /Payment refused: insufficient_funds/);
});

test('top-up sends {cents} with the API key, needs --yes to pay, and checks the amount', async () => {
  const dry = await cli(['top-up', '2.50'], { LLMS_INK_KEY: KEY, X402_WALLET_KEY: WALLET });
  assert.equal(dry.code, 0, dry.stderr);
  assert.match(dry.stdout, /Would pay \$2\.50 USDC/);
  assert.equal(requests.length, 1);
  assert.deepEqual(JSON.parse(requests[0].body), { cents: 250 });
  assert.equal(requests[0].authorization, `Bearer ${KEY}`);

  requests = [];
  const r = await cli(['top-up', '2.50', '--yes', '--json'], { LLMS_INK_KEY: KEY, X402_WALLET_KEY: WALLET });
  assert.equal(r.code, 0, r.stderr);
  assert.equal(requests.length, 2);
  assert.ok(requests.every((q) => JSON.parse(q.body).cents === 250 && q.authorization === `Bearer ${KEY}`));
  const out = JSON.parse(r.stdout);
  assert.equal(out.credits.balance, 250);
  assert.equal(out.receipt.transaction, '0xfeed');

  for (const argv of [['top-up'], ['top-up', 'five'], ['top-up', '1.234']]) assert.equal((await cli(argv, { LLMS_INK_KEY: KEY })).code, 2, argv.join(' '));
  assert.equal((await cli(['top-up', '5'])).code, 2);
});

test('credits prints the balance in dollars and the latest rows; --json the answer', async () => {
  balance = 499;
  const r = await cli(['credits'], { LLMS_INK_KEY: KEY });
  assert.equal(r.code, 0, r.stderr);
  assert.match(r.stdout, /^Credit: \$4\.99 · 1¢ a new link/);
  assert.match(r.stdout, /−\$0\.01\s+links/);
  assert.match(r.stdout, /\$5\.00\s+payment\s+2026-11-24 11:00 UTC/);
  assert.equal(requests[0].authorization, `Bearer ${KEY}`);
  assert.equal(JSON.parse((await cli(['credits', '--json'], { LLMS_INK_KEY: KEY })).stdout).balance, 499);
  const none = await cli(['credits']);
  assert.equal(none.code, 2);
  assert.match(none.stderr, /LLMS_INK_KEY/);
});

test('the same flows as functions', async () => {
  const quote = await buyAccount({ api, dryRun: true });
  assert.equal(quote.quote.maxAmountRequired, '5000000');
  assert.equal(quote.paid, undefined);
  const bought = await buyAccount({ api, walletKey: WALLET });
  assert.equal(bought.paid.key, KEY);
  assert.equal(bought.payer, PAYER);
  const added = await topUp({ api, key: KEY, cents: 100, walletKey: WALLET });
  assert.equal(added.paid.credits.balance, 600);
  assert.equal((await getCredits({ api, key: KEY })).balance, 600);
});

test('help lists the commands', async () => {
  const r = await cli(['credits', '--help']);
  assert.equal(r.code, 0);
  assert.match(r.stdout, /llms-ink buy/);
  assert.match(r.stdout, /X402_WALLET_KEY/);
  const top = await cli(['--help']);
  assert.match(top.stdout, /llms-ink top-up <dollars>/);
});
