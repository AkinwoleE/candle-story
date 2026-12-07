import { createHash } from "node:crypto";
import { decodeBase58, encodeBase58 } from "./base58";

const TOKEN_PROGRAM = decodeBase58("TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA");
const ATA_PROGRAM = decodeBase58("ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL");
const PDA_MARKER = Buffer.from("ProgramDerivedAddress");

const P = (1n << 255n) - 19n;
const D = 37095705934669439343138083508754565189542113879843219016388785533085940283555n;
const SQRT_M1 = 19681161376707505956807079304988542015446066515923890162744021073123829784752n;

function mod(value: bigint): bigint {
  const rest = value % P;
  return rest >= 0n ? rest : rest + P;
}

function pow(base: bigint, exp: bigint): bigint {
  let result = 1n;
  let square = mod(base);
  let exponent = exp;
  while (exponent > 0n) {
    if (exponent & 1n) result = mod(result * square);
    square = mod(square * square);
    exponent >>= 1n;
  }
  return result;
}

/** Ed25519 curve check used to reject PDA candidates. Matches the Solana address derivation. */
export function isOnCurve(bytes: Uint8Array): boolean {
  if (bytes.length !== 32) return false;
  let y = 0n;
  for (let i = 0; i < 32; i += 1) y |= BigInt(bytes[i]) << BigInt(8 * i);
  const sign = Number((y >> 255n) & 1n);
  y &= (1n << 255n) - 1n;
  if (y >= P) return false;
  const y2 = mod(y * y);
  const x2 = mod(mod(y2 - 1n) * pow(mod(D * y2 + 1n), P - 2n));
  if (x2 === 0n) return sign === 0;
  const root = pow(x2, (P + 3n) / 8n);
  if (mod(root * root - x2) === 0n) return true;
  return mod(mod(root * SQRT_M1) * mod(root * SQRT_M1) - x2) === 0n;
}

function findProgramAddress(seeds: Uint8Array[], programId: Uint8Array): Uint8Array {
  for (let bump = 255; bump >= 0; bump -= 1) {
    const hash = createHash("sha256")
      .update(Buffer.concat([...seeds, Buffer.from([bump]), programId, PDA_MARKER]))
      .digest();
    if (!isOnCurve(hash)) return hash;
  }
  throw new Error("Could not derive the token account.");
}

export function associatedTokenAddress(owner: string, mint: string): string {
  const address = findProgramAddress([decodeBase58(owner), TOKEN_PROGRAM, decodeBase58(mint)], ATA_PROGRAM);
  return encodeBase58(address);
}
