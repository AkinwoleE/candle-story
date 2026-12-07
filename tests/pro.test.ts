import assert from "node:assert/strict";
import { generateKeyPairSync, sign } from "node:crypto";
import test from "node:test";
import { Keypair, PublicKey, Transaction } from "@solana/web3.js";
import { tierLimit } from "../lib/rateLimit.ts";
import { associatedTokenAddress } from "../lib/solana/ata.ts";
import { APP_MEMO, PRO_WINDOW_MS } from "../lib/solana/config.ts";
import { parsePayment, paymentIsValid, type ParsedPayment, type PaymentRules } from "../lib/solana/payment.ts";
import { freshClaims, openSession, sealSession } from "../lib/solana/session.ts";
import { signInMessage } from "../lib/solana/siws.ts";
import { buildProTransaction } from "../lib/solana/tx.ts";
import { verifyEd25519 } from "../lib/solana/verify.ts";

test("a wallet signature matches the sign-in message and fails if the message changes", () => {
  const { publicKey, privateKey } = generateKeyPairSync("ed25519");
  const der = publicKey.export({ format: "der", type: "spki" });
  const raw = new Uint8Array(der.subarray(der.length - 32));
  const message = signInMessage({
    domain: "candle-story.vercel.app",
    wallet: "wallet",
    nonce: "nonce-1",
    issuedAt: "2026-12-07T00:00:00.000Z",
    uri: "https://candle-story.vercel.app",
    chain: "solana:devnet",
  });
  assert.match(message, /wants you to sign in with your Solana account/);
  assert.match(message, /Nonce: nonce-1/);
  const bytes = new TextEncoder().encode(message);
  const signature = new Uint8Array(sign(null, Buffer.from(bytes), privateKey));
  assert.equal(verifyEd25519(bytes, signature, raw), true);
  const tampered = new Uint8Array(bytes);
  tampered[0] ^= 1;
  assert.equal(verifyEd25519(tampered, signature, raw), false);
});

function rules(over: Partial<PaymentRules> = {}): PaymentRules {
  const treasury = Keypair.generate().publicKey.toBase58();
  const payer = Keypair.generate().publicKey.toBase58();
  const mint = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
  return {
    payer,
    treasury,
    treasuryUsdcAccount: associatedTokenAddress(treasury, mint),
    usdcMint: mint,
    minUsdcRaw: 5_000_000n,
    minLamports: 20_000_000,
    memo: APP_MEMO,
    now: Date.parse("2026-12-07T00:00:00.000Z"),
    maxAgeMs: PRO_WINDOW_MS,
    ...over,
  };
}

function payment(base: PaymentRules, over: Partial<ParsedPayment> = {}): ParsedPayment {
  return {
    timeMs: base.now - 60_000,
    feePayer: base.payer,
    memo: APP_MEMO,
    accountKeys: [base.payer, base.treasury, "ref"],
    sol: [],
    tokens: [{ source: "source", destination: base.treasuryUsdcAccount, mint: base.usdcMint, raw: 5_000_000n, authority: base.payer }],
    ...over,
  };
}

test("a transfer counts only with the right payer, mint, amount, recipient, and age", () => {
  const base = rules();
  const ok = paymentIsValid(payment(base), base);
  assert.equal(ok.ok, true);
  if (ok.ok) assert.equal(ok.paidUntil, base.now - 60_000 + PRO_WINDOW_MS);

  assert.equal(paymentIsValid(payment(base, { feePayer: "other" }), base).ok, false);
  assert.equal(paymentIsValid(payment(base, { tokens: [{ ...payment(base).tokens[0], mint: "other" }] }), base).ok, false);
  assert.equal(paymentIsValid(payment(base, { tokens: [{ ...payment(base).tokens[0], raw: 4_000_000n }] }), base).ok, false);
  assert.equal(paymentIsValid(payment(base, { tokens: [{ ...payment(base).tokens[0], destination: "elsewhere" }] }), base).ok, false);
  assert.equal(paymentIsValid(payment(base, { tokens: [{ ...payment(base).tokens[0], authority: "other" }] }), base).ok, false);
  assert.equal(paymentIsValid(payment(base, { timeMs: base.now - PRO_WINDOW_MS - 1000 }), base).ok, false);
  assert.equal(paymentIsValid(payment(base, { memo: null, accountKeys: [base.payer] }), base).ok, false);
  assert.equal(paymentIsValid(payment(base, { memo: null }), { ...base, reference: "ref" }).ok, true);
  assert.equal(
    paymentIsValid(payment(base, { tokens: [], sol: [{ source: base.payer, destination: base.treasury, lamports: 20_000_000 }] }), base).ok,
    true,
  );
  assert.equal(
    paymentIsValid(payment(base, { tokens: [], sol: [{ source: base.payer, destination: "elsewhere", lamports: 50_000_000 }] }), base).ok,
    false,
  );
});

test("a parsed network transaction keeps the memo, mint, and reference", () => {
  const parsed = parsePayment({
    blockTime: 1_700_000_000,
    transaction: {
      message: {
        accountKeys: [
          { pubkey: "payer", signer: true },
          { pubkey: "ref", signer: false },
        ],
        instructions: [
          { program: "spl-memo", parsed: APP_MEMO },
          {
            program: "spl-token",
            parsed: {
              type: "transferChecked",
              info: {
                authority: "payer",
                destination: "ata",
                mint: "mint",
                source: "source",
                tokenAmount: { amount: "5000000", decimals: 6 },
              },
            },
          },
        ],
      },
    },
  });
  assert.ok(parsed);
  assert.equal(parsed?.memo, APP_MEMO);
  assert.equal(parsed?.feePayer, "payer");
  assert.equal(parsed?.tokens[0]?.raw, 5_000_000n);
  assert.ok(parsed?.accountKeys.includes("ref"));
});

test("the pro transaction carries the reference and the memo", () => {
  const payer = Keypair.generate().publicKey;
  const treasury = Keypair.generate().publicKey;
  const reference = Keypair.generate().publicKey;
  const bytes = buildProTransaction({
    payer: payer.toBase58(),
    treasury: treasury.toBase58(),
    mint: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v",
    reference: reference.toBase58(),
    blockhash: Keypair.generate().publicKey.toBase58(),
    asset: "usdc",
    usdcRaw: 5_000_000n,
    lamports: 0,
  });
  const tx = Transaction.from(bytes);
  const keys = tx.compileMessage().accountKeys.map((key) => key.toBase58());
  assert.ok(keys.includes(reference.toBase58()));
  const memo = tx.instructions.find((instruction) => instruction.data.toString("utf8").includes(APP_MEMO));
  assert.ok(memo);
});

test("tier limits raise the signed-in cap and give Pro about five times the story route", () => {
  assert.equal(tierLimit("story", "anon").limit, 24);
  assert.ok(tierLimit("story", "free").limit > tierLimit("story", "anon").limit);
  assert.equal(tierLimit("story", "pro").limit, 120);
  assert.equal(tierLimit("search", "pro").limit, 300);
  assert.equal(tierLimit("liquidations", "pro").limit, 150);
  assert.equal(tierLimit("market", "pro").limit, 150);
  assert.equal(tierLimit("openai", "anon").limit, 6);
  assert.equal(tierLimit("openai", "free").limit, 6);
  assert.equal(tierLimit("openai", "pro").limit, 60);
});

test("the token account matches the standard associated-token derivation", () => {
  const owner = Keypair.generate().publicKey;
  const mint = new PublicKey("4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU");
  const tokenProgram = new PublicKey("TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA");
  const ataProgram = new PublicKey("ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL");
  const [expected] = PublicKey.findProgramAddressSync([owner.toBuffer(), tokenProgram.toBuffer(), mint.toBuffer()], ataProgram);
  assert.equal(associatedTokenAddress(owner.toBase58(), mint.toBase58()), expected.toBase58());
});

test("pay routes load without the web3 client and checkout requires a session", async () => {
  process.env.SOLANA_CLUSTER = "devnet";
  const offer = await import("../app/api/pay/offer/route.ts");
  const checkout = await import("../app/api/pay/checkout/route.ts");
  await import("../app/api/pay/verify/route.ts");
  await import("../app/api/pay/restore/route.ts");
  const response = await offer.GET(new Request("http://localhost/api/pay/offer"));
  assert.equal(response.status, 200);
  const body = (await response.json()) as { cluster: string; chain: string; priceUsdc: number; mint: string };
  assert.equal(body.cluster, "devnet");
  assert.equal(body.chain, "solana:devnet");
  assert.equal(body.priceUsdc, 5);
  assert.equal(body.mint, "4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU");
  const denied = await checkout.POST(new Request("http://localhost/api/pay/checkout", { method: "POST" }));
  assert.equal(denied.status, 401);
  const error = (await denied.json()) as { error: string };
  assert.equal(error.error, "Connect a Solana wallet first.");
});

test("a session cookie survives a round trip and drops Pro after it expires", () => {
  const secret = "test-secret";
  const now = Date.parse("2026-12-07T00:00:00.000Z");
  const live = sealSession(freshClaims("wallet", now + 86_400_000, now), secret);
  const opened = openSession(live, secret, now + 1000);
  assert.equal(opened?.plan, "pro");
  assert.equal(opened?.wallet, "wallet");
  const lapsed = sealSession({ wallet: "wallet", plan: "pro", paidUntil: now - 1000, iat: now, exp: now + 86_400_000 }, secret);
  assert.equal(openSession(lapsed, secret, now)?.plan, "free");
  assert.equal(openSession(`${live}x`, secret, now), null);
});
