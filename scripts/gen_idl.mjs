// Generate an Anchor-0.30-format IDL for the staking program.
// (Hand-assembled because anchor's idl-build is incompatible with the current
// rustc; discriminators are computed the same way Anchor does — sha256 prefixes.)
import { createHash } from "node:crypto";
import { writeFileSync, mkdirSync } from "node:fs";

const ix = (n) => [...createHash("sha256").update(`global:${n}`).digest().subarray(0, 8)];
const acc = (n) => [...createHash("sha256").update(`account:${n}`).digest().subarray(0, 8)];
const cseed = (s) => ({ kind: "const", value: [...Buffer.from(s)] });
const aseed = (path) => ({ kind: "account", path });

const PROGRAM_ID = "DYUydX6wKUEVMN4EAaNatCPk9dvrAiEx2Cu8fcEtmZNy";
const modifyAccounts = [
  { name: "pool", writable: true },
  { name: "user_stake", writable: true, pda: { seeds: [cseed("user"), aseed("pool"), aseed("owner")] } },
  { name: "vault", writable: true },
  { name: "user_token", writable: true },
  { name: "owner", writable: true, signer: true },
  { name: "token_program", address: "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA" },
  { name: "system_program", address: "11111111111111111111111111111111" },
];

const idl = {
  address: PROGRAM_ID,
  metadata: { name: "staking", version: "0.1.0", spec: "0.1.0", description: "Solana SPL-token staking pool with time-based rewards" },
  instructions: [
    {
      name: "initialize_pool",
      discriminator: ix("initialize_pool"),
      accounts: [
        { name: "pool", writable: true, pda: { seeds: [cseed("pool"), aseed("staking_mint")] } },
        { name: "staking_mint" },
        { name: "vault", writable: true, pda: { seeds: [cseed("vault"), aseed("pool")] } },
        { name: "authority", writable: true, signer: true },
        { name: "system_program", address: "11111111111111111111111111111111" },
        { name: "token_program", address: "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA" },
        { name: "rent", address: "SysvarRent111111111111111111111111111111111" },
      ],
      args: [{ name: "reward_rate", type: "u64" }],
    },
    { name: "stake", discriminator: ix("stake"), accounts: modifyAccounts, args: [{ name: "amount", type: "u64" }] },
    { name: "unstake", discriminator: ix("unstake"), accounts: modifyAccounts, args: [{ name: "amount", type: "u64" }] },
    { name: "claim", discriminator: ix("claim"), accounts: modifyAccounts, args: [] },
  ],
  accounts: [
    { name: "Pool", discriminator: acc("Pool") },
    { name: "UserStake", discriminator: acc("UserStake") },
  ],
  errors: [
    { code: 6000, name: "ZeroAmount", msg: "Amount must be greater than zero" },
    { code: 6001, name: "InsufficientStake", msg: "Insufficient staked balance" },
    { code: 6002, name: "WrongMint", msg: "Token account mint does not match the pool" },
  ],
  types: [
    { name: "Pool", type: { kind: "struct", fields: [
      { name: "authority", type: "pubkey" }, { name: "staking_mint", type: "pubkey" },
      { name: "vault", type: "pubkey" }, { name: "reward_rate", type: "u64" },
      { name: "total_staked", type: "u64" }, { name: "bump", type: "u8" },
    ] } },
    { name: "UserStake", type: { kind: "struct", fields: [
      { name: "owner", type: "pubkey" }, { name: "amount", type: "u64" },
      { name: "pending", type: "u64" }, { name: "last_update_ts", type: "i64" },
    ] } },
  ],
};

const json = JSON.stringify(idl, null, 2);
for (const dir of ["../target/idl/", "../idl/"]) {
  mkdirSync(new URL(dir, import.meta.url), { recursive: true });
  writeFileSync(new URL(dir + "staking.json", import.meta.url), json);
}
console.log("wrote target/idl/staking.json and idl/staking.json");
