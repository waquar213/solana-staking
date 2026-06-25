// End-to-end on-chain test: stake -> (accrue) -> claim -> unstake on devnet.
// Uses the same instruction encoding as the browser dApp.
import {
  Connection, Keypair, PublicKey, SystemProgram, Transaction,
  TransactionInstruction, sendAndConfirmTransaction, LAMPORTS_PER_SOL,
} from "@solana/web3.js";
import {
  NATIVE_MINT, TOKEN_PROGRAM_ID, getAssociatedTokenAddressSync,
  createAssociatedTokenAccountIdempotentInstruction, createSyncNativeInstruction,
  createCloseAccountInstruction,
} from "@solana/spl-token";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import os from "node:os";

const PROGRAM_ID = new PublicKey("DYUydX6wKUEVMN4EAaNatCPk9dvrAiEx2Cu8fcEtmZNy");
const conn = new Connection("https://api.devnet.solana.com", "confirmed");
const payer = Keypair.fromSecretKey(new Uint8Array(JSON.parse(readFileSync(`${os.homedir()}/.config/solana/id.json`, "utf8"))));
const mint = NATIVE_MINT;
const [pool] = PublicKey.findProgramAddressSync([Buffer.from("pool"), mint.toBuffer()], PROGRAM_ID);
const [vault] = PublicKey.findProgramAddressSync([Buffer.from("vault"), pool.toBuffer()], PROGRAM_ID);
const [userStake] = PublicKey.findProgramAddressSync([Buffer.from("user"), pool.toBuffer(), payer.publicKey.toBuffer()], PROGRAM_ID);
const ata = getAssociatedTokenAddressSync(mint, payer.publicKey);

const disc = (n) => createHash("sha256").update(`global:${n}`).digest().subarray(0, 8);
const u64 = (n) => { const b = Buffer.alloc(8); b.writeBigUInt64LE(BigInt(n)); return b; };
const keys = [
  { pubkey: pool, isSigner: false, isWritable: true },
  { pubkey: userStake, isSigner: false, isWritable: true },
  { pubkey: vault, isSigner: false, isWritable: true },
  { pubkey: ata, isSigner: false, isWritable: true },
  { pubkey: payer.publicKey, isSigner: true, isWritable: true },
  { pubkey: TOKEN_PROGRAM_ID, isSigner: false, isWritable: false },
  { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
];
const modIx = (name, amount) => new TransactionInstruction({
  programId: PROGRAM_ID, keys,
  data: amount == null ? disc(name) : Buffer.concat([disc(name), u64(amount)]),
});
const send = (ixs) => sendAndConfirmTransaction(conn, new Transaction().add(...ixs), [payer]);
const ataIx = () => createAssociatedTokenAccountIdempotentInstruction(payer.publicKey, ata, payer.publicKey, mint);
const readUser = async () => {
  const d = (await conn.getAccountInfo(userStake)).data;
  const dv = new DataView(d.buffer, d.byteOffset, d.byteLength);
  return { staked: dv.getBigUint64(40, true), pending: dv.getBigUint64(48, true) };
};

const AMT = Math.floor(0.05 * LAMPORTS_PER_SOL);
console.log("user_stake", userStake.toBase58());

console.log("stake   ", await send([ataIx(), SystemProgram.transfer({ fromPubkey: payer.publicKey, toPubkey: ata, lamports: AMT }), createSyncNativeInstruction(ata), modIx("stake", AMT)]));
console.log("  state ", await readUser());

await new Promise((r) => setTimeout(r, 6000)); // let rewards accrue

console.log("claim   ", await send([ataIx(), modIx("claim", null), createCloseAccountInstruction(ata, payer.publicKey, payer.publicKey)]));
console.log("  state ", await readUser());

console.log("unstake ", await send([ataIx(), modIx("unstake", AMT), createCloseAccountInstruction(ata, payer.publicKey, payer.publicKey)]));
console.log("  state ", await readUser());
console.log("DONE — stake/claim/unstake all confirmed on devnet.");
