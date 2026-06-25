// SolStake — REAL Solana devnet staking dApp.
// Program:  DYUydX6wKUEVMN4EAaNatCPk9dvrAiEx2Cu8fcEtmZNy  (live on devnet)
// Stake token: wrapped SOL (wSOL). We wrap on stake and unwrap on withdraw, so
// from the user's side it's plain SOL in / SOL out. stake / unstake / claim are
// all real on-chain transactions — every one shows up on Solana Explorer.
import {
  Connection, PublicKey, Transaction, TransactionInstruction,
  SystemProgram, LAMPORTS_PER_SOL,
} from "https://esm.sh/@solana/web3.js@1.95.3";

const PROGRAM_ID = new PublicKey("DYUydX6wKUEVMN4EAaNatCPk9dvrAiEx2Cu8fcEtmZNy");
const TOKEN_PROGRAM_ID = new PublicKey("TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA");
const ATA_PROGRAM_ID = new PublicKey("ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL");
const WSOL = new PublicKey("So11111111111111111111111111111111111111112");
const POOL = new PublicKey("J26vbMPL85hM3scZQFMtu9u1bhrRGSJ9kb6oYkSa26UJ");
const VAULT = new PublicKey("BiB8rJbYxHJmSr3ccyHMswR8ByqeoV9RfK26jioipbVc");

// 8-byte Anchor instruction discriminators (validated on-chain via setup.mjs)
const DISC = {
  stake:   Uint8Array.of(0xce, 0xb0, 0xca, 0x12, 0xc8, 0xd1, 0xb3, 0x6c),
  unstake: Uint8Array.of(0x5a, 0x5f, 0x6b, 0x2a, 0xcd, 0x7c, 0x32, 0xe1),
  claim:   Uint8Array.of(0x3e, 0xc6, 0xd6, 0xc1, 0xd5, 0x9f, 0x6c, 0xd2),
};

const conn = new Connection("https://api.devnet.solana.com", "confirmed");
const $ = (id) => document.getElementById(id);
const enc = (s) => new TextEncoder().encode(s);
const getProvider = () => { const p = window.phantom?.solana || window.solana; return p && p.isPhantom ? p : null; };
const short = (a) => a.slice(0, 4) + "…" + a.slice(-4);
const fmt = (n, d = 4) => Number(n).toLocaleString(undefined, { minimumFractionDigits: d, maximumFractionDigits: d });
const sol = (base) => Number(base) / LAMPORTS_PER_SOL;

let wallet = null;          // PublicKey
let mode = "stake";
let staked = 0n;            // base units (wSOL lamports)
let pendingStored = 0n;
let lastTs = 0;
let rewardRate = 1_000_000n;

// ---------- PDA / ATA ----------
const userStakePda = (owner) =>
  PublicKey.findProgramAddressSync([enc("user"), POOL.toBuffer(), owner.toBuffer()], PROGRAM_ID)[0];
const ataFor = (owner) =>
  PublicKey.findProgramAddressSync([owner.toBuffer(), TOKEN_PROGRAM_ID.toBuffer(), WSOL.toBuffer()], ATA_PROGRAM_ID)[0];

// ---------- instruction builders (hand-built, no extra deps) ----------
const createAtaIdempotentIx = (owner, ata) => new TransactionInstruction({
  programId: ATA_PROGRAM_ID,
  keys: [
    { pubkey: owner, isSigner: true, isWritable: true },
    { pubkey: ata, isSigner: false, isWritable: true },
    { pubkey: owner, isSigner: false, isWritable: false },
    { pubkey: WSOL, isSigner: false, isWritable: false },
    { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
    { pubkey: TOKEN_PROGRAM_ID, isSigner: false, isWritable: false },
  ],
  data: Uint8Array.of(1), // CreateIdempotent
});
const syncNativeIx = (ata) => new TransactionInstruction({
  programId: TOKEN_PROGRAM_ID, keys: [{ pubkey: ata, isSigner: false, isWritable: true }], data: Uint8Array.of(17),
});
const closeAccountIx = (ata, owner) => new TransactionInstruction({
  programId: TOKEN_PROGRAM_ID,
  keys: [
    { pubkey: ata, isSigner: false, isWritable: true },
    { pubkey: owner, isSigner: false, isWritable: true },
    { pubkey: owner, isSigner: true, isWritable: false },
  ],
  data: Uint8Array.of(9), // CloseAccount → returns wSOL to owner as SOL
});
function modifyIx(disc, amount, owner) {
  let data;
  if (amount === null) { data = new Uint8Array(8); data.set(disc, 0); }
  else { data = new Uint8Array(16); data.set(disc, 0); new DataView(data.buffer).setBigUint64(8, amount, true); }
  return new TransactionInstruction({
    programId: PROGRAM_ID,
    keys: [
      { pubkey: POOL, isSigner: false, isWritable: true },
      { pubkey: userStakePda(owner), isSigner: false, isWritable: true },
      { pubkey: VAULT, isSigner: false, isWritable: true },
      { pubkey: ataFor(owner), isSigner: false, isWritable: true },
      { pubkey: owner, isSigner: true, isWritable: true },
      { pubkey: TOKEN_PROGRAM_ID, isSigner: false, isWritable: false },
      { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
    ],
    data,
  });
}

async function sendTx(ixs) {
  const tx = new Transaction();
  ixs.forEach((ix) => tx.add(ix));
  tx.feePayer = wallet;
  const { blockhash, lastValidBlockHeight } = await conn.getLatestBlockhash();
  tx.recentBlockhash = blockhash;
  const { signature } = await getProvider().signAndSendTransaction(tx);
  await conn.confirmTransaction({ signature, blockhash, lastValidBlockHeight }, "confirmed");
  return signature;
}

// ---------- on-chain reads ----------
async function loadPool() {
  const info = await conn.getAccountInfo(POOL);
  if (!info) return;
  const dv = new DataView(info.data.buffer, info.data.byteOffset, info.data.byteLength);
  rewardRate = dv.getBigUint64(104, true);            // after disc+authority+mint+vault
  $("tvl").textContent = fmt(sol(dv.getBigUint64(112, true)), 3) + " SOL";
}
async function loadVault() {
  try { const v = await conn.getTokenAccountBalance(VAULT); $("vaultBal").textContent = fmt(v.value.uiAmount, 3) + " SOL"; }
  catch (_) {}
}
async function refreshBalance() {
  if (!wallet) { $("bal").textContent = "—"; return; }
  try { $("bal").textContent = (await conn.getBalance(wallet) / LAMPORTS_PER_SOL).toFixed(3); } catch (_) {}
}
async function refreshPosition() {
  if (!wallet) { staked = 0n; pendingStored = 0n; lastTs = 0; renderPosition(); return; }
  const info = await conn.getAccountInfo(userStakePda(wallet));
  if (!info) { staked = 0n; pendingStored = 0n; lastTs = 0; renderPosition(); return; }
  const dv = new DataView(info.data.buffer, info.data.byteOffset, info.data.byteLength);
  staked = dv.getBigUint64(40, true);                 // after disc+owner
  pendingStored = dv.getBigUint64(48, true);
  lastTs = Number(dv.getBigInt64(56, true));
  renderPosition();
}
function currentPending() {
  let earned = 0n;
  if (staked > 0n && lastTs > 0) {
    const elapsed = BigInt(Math.floor(Date.now() / 1000)) - BigInt(lastTs);
    if (elapsed > 0n) earned = staked * rewardRate * elapsed / 1_000_000_000n;
  }
  return pendingStored + earned;
}
function renderPosition() {
  $("stakedAmt").textContent = fmt(sol(staked), 4);
  $("rewardsAmt").textContent = fmt(sol(currentPending()), 6);
}

// ---------- actions ----------
async function doAction() {
  if (!wallet) return toast("Connect your wallet first.", true);
  const amt = parseFloat($("amount").value) || 0;
  if (amt <= 0) return toast("Enter an amount greater than 0.", true);
  const base = BigInt(Math.round(amt * LAMPORTS_PER_SOL));
  const ata = ataFor(wallet);
  setBusy($("actionBtn"), true);
  try {
    let sig;
    if (mode === "stake") {
      sig = await sendTx([
        createAtaIdempotentIx(wallet, ata),
        SystemProgram.transfer({ fromPubkey: wallet, toPubkey: ata, lamports: Number(base) }),
        syncNativeIx(ata),
        modifyIx(DISC.stake, base, wallet),
      ]);
    } else {
      if (base > staked) { setBusy($("actionBtn"), false); return toast("You can't unstake more than you've staked.", true); }
      sig = await sendTx([
        createAtaIdempotentIx(wallet, ata),
        modifyIx(DISC.unstake, base, wallet),
        closeAccountIx(ata, wallet),
      ]);
    }
    toastTx(mode === "stake" ? "Staked " + amt + " SOL" : "Unstaked " + amt + " SOL", sig);
    await Promise.all([refreshPosition(), refreshBalance(), loadPool(), loadVault()]);
  } catch (e) { txError(e); }
  finally { setBusy($("actionBtn"), false); }
}

async function doClaim() {
  if (!wallet) return toast("Connect your wallet first.", true);
  if (currentPending() <= 0n) return toast("No rewards to claim yet — stake some SOL first.", true);
  const ata = ataFor(wallet);
  setBusy($("claimBtn"), true);
  try {
    const sig = await sendTx([
      createAtaIdempotentIx(wallet, ata),
      modifyIx(DISC.claim, null, wallet),
      closeAccountIx(ata, wallet),
    ]);
    toastTx("Claimed rewards", sig);
    await Promise.all([refreshPosition(), refreshBalance(), loadVault()]);
  } catch (e) { txError(e); }
  finally { setBusy($("claimBtn"), false); }
}

// ---------- connect ----------
function onConnected(pk) {
  wallet = new PublicKey(pk.toString());
  $("connectBtn").innerHTML = `<i class="ti ti-circle-check"></i> ${short(wallet.toString())}`;
  refreshBalance(); refreshPosition();
}
function onDisconnected() {
  wallet = null;
  $("connectBtn").innerHTML = `<i class="ti ti-wallet"></i> Connect Wallet`;
  $("bal").textContent = "—"; staked = 0n; pendingStored = 0n; lastTs = 0; renderPosition();
}
let connecting = false;
$("connectBtn").addEventListener("click", async () => {
  if (connecting) return;
  const provider = getProvider();
  if (!provider) {
    const inFrame = window.self !== window.top;
    alert(inFrame
      ? "Open this page in a real browser tab — wallet extensions can't run inside an embedded preview pane."
      : "Phantom not found. Install it from phantom.app, then reload.");
    if (!inFrame) window.open("https://phantom.app/download", "_blank");
    return;
  }
  if (wallet) { try { await provider.disconnect(); } catch (_) {} onDisconnected(); return; }
  connecting = true; $("connectBtn").innerHTML = "Connecting…";
  try { onConnected((await provider.connect()).publicKey); }
  catch (e) { onDisconnected(); if (e && e.code !== 4001) alert("Couldn't connect (" + (e.message || "unknown") + "). Unlock Phantom, keep one Solana wallet enabled, and use a real browser tab."); }
  finally { connecting = false; }
});
const _p = getProvider();
if (_p) { _p.on?.("disconnect", onDisconnected); _p.on?.("accountChanged", (pk) => (pk ? onConnected(pk) : onDisconnected())); }

// ---------- UI ----------
function toast(msg, isErr) {
  const t = $("toast"); t.textContent = msg; t.className = "toast show" + (isErr ? " err" : "");
  clearTimeout(toast._t); toast._t = setTimeout(() => (t.className = "toast"), 4500);
}
function toastTx(label, sig) {
  const t = $("toast"); t.className = "toast show";
  t.innerHTML = `<i class="ti ti-circle-check"></i> ${label} &nbsp;<a href="https://explorer.solana.com/tx/${sig}?cluster=devnet" target="_blank" rel="noopener">view on explorer ↗</a>`;
  clearTimeout(toast._t); toast._t = setTimeout(() => (t.className = "toast"), 9000);
}
function txError(e) {
  console.error(e);
  if (e && (e.code === 4001 || /reject|cancel|user/i.test(e.message || ""))) return;
  toast("Transaction failed: " + (e.message || "unknown"), true);
}
function setBusy(btn, busy) {
  if (busy) { btn.dataset.html = btn.innerHTML; btn.disabled = true; btn.innerHTML = '<i class="ti ti-loader-2 spin"></i> Working…'; }
  else { btn.disabled = false; if (btn.dataset.html) btn.innerHTML = btn.dataset.html; }
}

document.querySelectorAll(".tab").forEach((t) => t.addEventListener("click", () => {
  document.querySelectorAll(".tab").forEach((x) => x.classList.remove("active"));
  t.classList.add("active"); mode = t.dataset.tab;
  $("actionBtn").innerHTML = mode === "stake"
    ? '<i class="ti ti-arrow-down-circle"></i> Stake SOL'
    : '<i class="ti ti-arrow-up-circle"></i> Unstake SOL';
}));
$("maxBtn").addEventListener("click", () => {
  $("amount").value = mode === "stake"
    ? Math.max(0, (parseFloat($("bal").textContent) || 0) - 0.02).toFixed(3)  // leave gas + rent
    : sol(staked).toFixed(4);
});
$("actionBtn").addEventListener("click", doAction);
$("claimBtn").addEventListener("click", doClaim);

loadPool(); loadVault(); renderPosition();
setInterval(renderPosition, 1000);                       // smooth reward ticking
setInterval(() => { if (wallet) { refreshPosition(); loadPool(); loadVault(); } }, 15000);
$("year").textContent = new Date().getFullYear();
