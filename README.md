# Solana Staking — Anchor Program + dApp

A non-custodial **staking protocol on Solana**: an **Anchor** on-chain program (stake / unstake / claim with a PDA-owned vault) plus a clean **front-end dApp**. Stake SPL tokens, accrue rewards over time, and withdraw anytime.

![Solana](https://img.shields.io/badge/Solana-9945FF?style=flat-square&logo=solana&logoColor=white)
![Anchor](https://img.shields.io/badge/Anchor-0.30-blue?style=flat-square)
![Rust](https://img.shields.io/badge/Rust-000000?style=flat-square&logo=rust&logoColor=white)
![License](https://img.shields.io/badge/license-MIT-blue?style=flat-square)

![SolStake dApp](assets/preview.svg)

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

## Build & test the program
> Requires the Solana + Anchor toolchain: https://www.anchor-lang.com/docs/installation
```bash
anchor keys sync     # set the real program ID
anchor build
anchor test          # spins up a local validator and runs tests
```

## Notes
- `reward_rate` is scaled by `1e9` (rewards = `staked * reward_rate * seconds / 1e9`).
- The reward vault is the same PDA vault — fund it with extra tokens to cover `claim`.
- ⚠️ Educational / portfolio project — **not audited**. Verify with `anchor build` and a professional review before mainnet.

## License
MIT © Waquar M.
