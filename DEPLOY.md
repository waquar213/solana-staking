# Deployment record — Devnet

The staking program is **deployed and live on Solana devnet**, the pool is
initialized, and the front-end calls it for real.

| | Value |
| --- | --- |
| Program Id | `DYUydX6wKUEVMN4EAaNatCPk9dvrAiEx2Cu8fcEtmZNy` |
| Upgrade authority | `deTYqQNWAQKbwD7hdTZuz8WYFREDQ3qyuxfh5n3jamD` |
| Pool (PDA, seeds `["pool", wSOL]`) | `J26vbMPL85hM3scZQFMtu9u1bhrRGSJ9kb6oYkSa26UJ` |
| Reward vault (PDA, seeds `["vault", pool]`) | `BiB8rJbYxHJmSr3ccyHMswR8ByqeoV9RfK26jioipbVc` |
| Stake mint | wSOL `So11111111111111111111111111111111111111112` |

Explorer: https://explorer.solana.com/address/DYUydX6wKUEVMN4EAaNatCPk9dvrAiEx2Cu8fcEtmZNy?cluster=devnet

## Reproduce from scratch

```bash
# 0) toolchain on PATH
export PATH="$HOME/.cargo/bin:$PATH"
solana config set --url https://api.devnet.solana.com
solana airdrop 2                      # repeat / use faucet.solana.com if rate-limited

# 1) program ID + build  (see README "Toolchain notes" for the pins)
anchor keys sync
anchor build --no-idl
solana program deploy target/deploy/staking.so \
  --program-id target/deploy/staking-keypair.json --url devnet

# 2) initialize the pool + fund the reward vault, then (re)generate the IDL
cd scripts && npm install
node setup.mjs
node gen_idl.mjs
```

## Run the dApp
```bash
cd app && python3 -m http.server 8081   # open http://localhost:8081 in a real browser tab
```
Connect Phantom (Devnet), then Stake / Unstake / Claim — each is an on-chain
transaction with a "view on Explorer" link.
