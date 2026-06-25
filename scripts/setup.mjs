// Initialize the SolStake pool on devnet and fund the reward vault.
// Stake token = wrapped SOL (wSOL), so anyone with devnet SOL can use the dApp.
// Run once:  node setup.mjs
import {
  Connection, Keypair, PublicKey, SystemProgram, SYSVAR_RENT_PUBKEY,
  Transaction, TransactionInstruction, sendAndConfirmTransaction, LAMPORTS_PER_SOL,
} from "@solana/web3.js";
import {
  NATIVE_MINT, TOKEN_PROGRAM_ID, getAssociatedTokenAddress,
  createAssociatedTokenAccountInstruction, createSyncNativeInstruction,
  createTransferInstruction, getAccount,
} from "@solana/spl-token";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import os from "node:os";

const PROGRAM_ID = new PublicKey("DYUydX6wKUEVMN4EAaNatCPk9dvrAiEx2Cu8fcEtmZNy");
const RPC = "https://api.devnet.solana.com";
const REWARD_RATE = 1_000_000n; // demo rate: ~visible accrual on devnet (see README)
const VAULT_FUND_SOL = 0.5;     // wSOL reward reserve

const disc = (name) => createHash("sha256").update(`global:${name}`).digest().subarray(0, 8);
const u64le = (n) => { const b = Buffer.alloc(8); b.writeBigUInt64LE(BigInt(n)); return b; };

const conn = new Connection(RPC, "confirmed");
const payer = Keypair.fromSecretKey(
  new Uint8Array(JSON.parse(readFileSync(`${os.homedir()}/.config/solana/id.json`, "utf8")))
);
const mint = NATIVE_MINT;
const [pool] = PublicKey.findProgramAddressSync([Buffer.from("pool"), mint.toBuffer()], PROGRAM_ID);
const [vault] = PublicKey.findProgramAddressSync([Buffer.from("vault"), pool.toBuffer()], PROGRAM_ID);

console.log("payer ", payer.publicKey.toBase58());
console.log("mint  ", mint.toBase58(), "(wSOL)");
console.log("pool  ", pool.toBase58());
console.log("vault ", vault.toBase58());
console.log("disc.initialize_pool", disc("initialize_pool").toString("hex"));
console.log("disc.stake          ", disc("stake").toString("hex"));
console.log("disc.unstake        ", disc("unstake").toString("hex"));
console.log("disc.claim          ", disc("claim").toString("hex"));

// 1) initialize_pool (idempotent)
if (!(await conn.getAccountInfo(pool))) {
  const ix = new TransactionInstruction({
    programId: PROGRAM_ID,
    keys: [
      { pubkey: pool, isSigner: false, isWritable: true },
      { pubkey: mint, isSigner: false, isWritable: false },
      { pubkey: vault, isSigner: false, isWritable: true },
      { pubkey: payer.publicKey, isSigner: true, isWritable: true },
      { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
      { pubkey: TOKEN_PROGRAM_ID, isSigner: false, isWritable: false },
      { pubkey: SYSVAR_RENT_PUBKEY, isSigner: false, isWritable: false },
    ],
    data: Buffer.concat([disc("initialize_pool"), u64le(REWARD_RATE)]),
  });
  const sig = await sendAndConfirmTransaction(conn, new Transaction().add(ix), [payer]);
  console.log("✓ initialize_pool", sig);
} else {
  console.log("• pool already initialized");
}

// 2) fund the reward vault with wSOL
const vaultAcc = await getAccount(conn, vault);
console.log("vault wSOL balance:", Number(vaultAcc.amount) / LAMPORTS_PER_SOL);
if (vaultAcc.amount < BigInt(Math.floor(VAULT_FUND_SOL * LAMPORTS_PER_SOL))) {
  const ata = await getAssociatedTokenAddress(mint, payer.publicKey);
  const lamports = Math.floor(VAULT_FUND_SOL * LAMPORTS_PER_SOL);
  const tx = new Transaction();
  if (!(await conn.getAccountInfo(ata)))
    tx.add(createAssociatedTokenAccountInstruction(payer.publicKey, ata, payer.publicKey, mint));
  tx.add(SystemProgram.transfer({ fromPubkey: payer.publicKey, toPubkey: ata, lamports }));
  tx.add(createSyncNativeInstruction(ata));
  tx.add(createTransferInstruction(ata, vault, payer.publicKey, lamports));
  const sig = await sendAndConfirmTransaction(conn, tx, [payer]);
  console.log("✓ funded vault", sig);
} else {
  console.log("• vault already funded");
}
console.log("DONE — pool live on devnet.");
