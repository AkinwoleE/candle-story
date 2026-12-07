import { PublicKey, SystemProgram, Transaction, TransactionInstruction } from "@solana/web3.js";
import { APP_MEMO } from "./config";

const TOKEN_PROGRAM = new PublicKey("TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA");
const ATA_PROGRAM = new PublicKey("ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL");
const MEMO_PROGRAM = new PublicKey("MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr");

export function tokenAccount(owner: PublicKey, mint: PublicKey): PublicKey {
  return PublicKey.findProgramAddressSync([owner.toBuffer(), TOKEN_PROGRAM.toBuffer(), mint.toBuffer()], ATA_PROGRAM)[0];
}

function createAta(payer: PublicKey, owner: PublicKey, mint: PublicKey, ata: PublicKey): TransactionInstruction {
  return new TransactionInstruction({
    programId: ATA_PROGRAM,
    keys: [
      { pubkey: payer, isSigner: true, isWritable: true },
      { pubkey: ata, isSigner: false, isWritable: true },
      { pubkey: owner, isSigner: false, isWritable: false },
      { pubkey: mint, isSigner: false, isWritable: false },
      { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
      { pubkey: TOKEN_PROGRAM, isSigner: false, isWritable: false },
    ],
    data: Buffer.from([1]),
  });
}

export function buildProTransaction(input: {
  payer: string;
  treasury: string;
  mint: string;
  reference: string;
  blockhash: string;
  asset: "usdc" | "sol";
  usdcRaw: bigint;
  lamports: number;
  decimals?: number;
  memo?: string;
}): Uint8Array {
  const payer = new PublicKey(input.payer);
  const treasury = new PublicKey(input.treasury);
  const reference = new PublicKey(input.reference);
  const memo = input.memo ?? APP_MEMO;
  const tx = new Transaction();
  tx.feePayer = payer;
  tx.recentBlockhash = input.blockhash;

  if (input.asset === "usdc") {
    const mint = new PublicKey(input.mint);
    const source = tokenAccount(payer, mint);
    const destination = tokenAccount(treasury, mint);
    tx.add(createAta(payer, payer, mint, source));
    tx.add(createAta(payer, treasury, mint, destination));
    const data = Buffer.alloc(10);
    data.writeUInt8(12, 0);
    data.writeBigUInt64LE(input.usdcRaw, 1);
    data.writeUInt8(input.decimals ?? 6, 9);
    tx.add(
      new TransactionInstruction({
        programId: TOKEN_PROGRAM,
        keys: [
          { pubkey: source, isSigner: false, isWritable: true },
          { pubkey: mint, isSigner: false, isWritable: false },
          { pubkey: destination, isSigner: false, isWritable: true },
          { pubkey: payer, isSigner: true, isWritable: false },
        ],
        data,
      }),
    );
  } else {
    tx.add(SystemProgram.transfer({ fromPubkey: payer, toPubkey: treasury, lamports: input.lamports }));
  }

  tx.add(
    new TransactionInstruction({
      programId: MEMO_PROGRAM,
      keys: [
        { pubkey: payer, isSigner: true, isWritable: false },
        { pubkey: reference, isSigner: false, isWritable: true },
      ],
      data: Buffer.from(memo, "utf8"),
    }),
  );
  return tx.serialize({ requireAllSignatures: false, verifySignatures: false });
}
