# Deploying the staking program to Devnet

Run these in your **own terminal** (Terminal.app) — it needs normal internet to
download the Rust crates. You already have the toolchain (Rust, Solana CLI 1.18,
Anchor 0.30.1).

```bash
cd solana-staking

# 1) Point the CLI at devnet
solana config set --url https://api.devnet.solana.com

# 2) Wallet + devnet SOL (skip keygen if you already have ~/.config/solana/id.json)
solana-keygen new
solana airdrop 2          # re-run if the faucet rate-limits, or use https://faucet.solana.com

# 3) Sync the program ID, build, deploy
anchor keys sync          # writes your program keypair into declare_id! + Anchor.toml
anchor build
anchor deploy --provider.cluster devnet
```

`anchor deploy` prints your **Program Id** — copy it.
The interface file (IDL) is generated at **`target/idl/staking.json`**.

## After it deploys
Send me the **Program Id** and the contents of **`target/idl/staking.json`**, and
I'll wire the front-end (`app/`) to call the live program for real **stake /
unstake / claim** on devnet — turning this into a fully working, verifiable dApp.

> Note: the program was authored carefully but `anchor build` may surface a few
> Anchor/borrow nits on first compile. Paste any errors and I'll fix them fast.
