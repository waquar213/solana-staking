# Solana Staking — Anchor Program + dApp

A non-custodial **staking protocol on Solana**: an **Anchor** on-chain program (stake / unstake / claim with a PDA-owned vault) plus a clean **front-end dApp**. Stake SPL tokens, accrue rewards over time, and withdraw anytime.

![Solana](https://img.shields.io/badge/Solana-9945FF?style=flat-square&logo=solana&logoColor=white)
![Anchor](https://img.shields.io/badge/Anchor-0.30-blue?style=flat-square)
![Rust](https://img.shields.io/badge/Rust-000000?style=flat-square&logo=rust&logoColor=white)
![License](https://img.shields.io/badge/license-MIT-blue?style=flat-square)

![SolStake dApp](assets/preview.svg)

## 🟢 Live on Devnet
The program is **deployed and running on Solana devnet**, and the dApp sends real `stake` / `unstake` / `claim` transactions against it.

| | Address |
| --- | --- |
| **Program** | [`DYUydX6wKUEVMN4EAaNatCPk9dvrAiEx2Cu8fcEtmZNy`](https://explorer.solana.com/address/DYUydX6wKUEVMN4EAaNatCPk9dvrAiEx2Cu8fcEtmZNy?cluster=devnet) |
| **Pool (PDA)** | [`J26vbMPL85hM3scZQFMtu9u1bhrRGSJ9kb6oYkSa26UJ`](https://explorer.solana.com/address/J26vbMPL85hM3scZQFMtu9u1bhrRGSJ9kb6oYkSa26UJ?cluster=devnet) |
| **Reward vault** | [`BiB8rJbYxHJmSr3ccyHMswR8ByqeoV9RfK26jioipbVc`](https://explorer.solana.com/address/BiB8rJbYxHJmSr3ccyHMswR8ByqeoV9RfK26jioipbVc?cluster=devnet) |
| **Stake token** | Wrapped SOL — you stake SOL, you get SOL back (wrapped on stake, unwrapped on withdraw) |

> Connect Phantom (set to **Devnet**), get free SOL from [faucet.solana.com](https://faucet.solana.com), and stake. The interface (IDL) lives at [`idl/staking.json`](idl/staking.json).

## Features
- ⚓ **Anchor program** — `initialize_pool`, `stake`, `unstake`, `claim`
- 🔐 **PDA-owned vault** — the program signs withdrawals; users keep custody until they stake
- ⏱️ **Time-based rewards** — `rewards = staked × reward_rate × seconds`, settled on every action
- 🖥️ **Front-end dApp** — wallet connect (Phantom), stake/unstake/claim UI, live position

## Architecture
| Part | Path | Purpose |
| --- | --- | --- |
| On-chain program | [`programs/staking/src/lib.rs`](programs/staking/src/lib.rs) | Staking logic, PDA vault, reward accrual |
| Front-end dApp | [`app/`](app/) | Static staking UI (no build step) |

## Run the dApp (front end)
```bash
cd app
python3 -m http.server 8081
# open http://localhost:8081
```

## Build & deploy the program
> Requires the Solana 1.18 + Anchor 0.30.1 toolchain: https://www.anchor-lang.com/docs/installation
```bash
anchor keys sync                 # set the real program ID
anchor build --no-idl            # builds the .so (see toolchain notes below)
solana program deploy target/deploy/staking.so \
  --program-id target/deploy/staking-keypair.json --url devnet
```

### Toolchain notes (Solana 1.18 + a modern crate ecosystem)
Solana 1.18 ships Rust 1.75, which trips over newer transitive deps. The repo is pinned to build cleanly:
- `Cargo.lock` is kept at **lockfile v3** (Solana's bundled cargo can't read v4).
- `blake3` and `proc-macro2` are pinned to Rust-1.75-compatible versions (`cargo update -p ...`).
- `--no-idl` skips Anchor's IDL generator (incompatible with current `proc-macro2`); the IDL is generated separately by [`scripts/gen_idl.mjs`](scripts/gen_idl.mjs).

## Initialize the pool & wire the dApp
```bash
cd scripts && npm install
node setup.mjs        # creates the wSOL pool + funds the reward vault on devnet
node gen_idl.mjs      # (re)generates idl/staking.json
```

## Notes
- `reward_rate` is scaled by `1e9` (rewards = `staked * reward_rate * seconds / 1e9`). The live pool uses an inflated **devnet demo rate** so rewards visibly accrue per second.
- The reward vault is the PDA vault — funded with wSOL so `claim` can pay out.
- ⚠️ Educational / portfolio project — **not audited**. Get a professional review before mainnet.

## License
MIT © Waquar M.
