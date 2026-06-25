// SolStake dApp — real devnet wallet connect + interactive staking preview.
// Wallet connect & balance are LIVE on devnet. Stake/unstake/claim run as a
// front-end demo until the Anchor program is deployed (then they become real CPIs).
import { Connection, PublicKey, clusterApiUrl, LAMPORTS_PER_SOL } from "https://esm.sh/@solana/web3.js@1.95.3";

const $ = (id) => document.getElementById(id);
const connection = new Connection(clusterApiUrl("devnet"), "confirmed");
let wallet = null;
let mode = "stake";

// demo staking state
let staked = 0;
let rewards = 0;
const APY = 0.142;

const connectBtn = $("connectBtn");
const getProvider = () => { const p = window.phantom?.solana || window.solana; return p && p.isPhantom ? p : null; };
const short = (a) => a.slice(0, 4) + "…" + a.slice(-4);
const fmt = (n, d = 2) => n.toLocaleString(undefined, { minimumFractionDigits: d, maximumFractionDigits: d });

async function refreshBalance() {
  if (!wallet) { $("bal").textContent = "—"; return; }
  try { const l = await connection.getBalance(wallet); $("bal").textContent = (l / LAMPORTS_PER_SOL).toFixed(3); }
  catch (_) { $("bal").textContent = "—"; }
}
function renderPosition() {
  $("stakedAmt").textContent = fmt(staked, 2);
  $("rewardsAmt").textContent = fmt(rewards, 4);
}
function onConnected(pk) { wallet = new PublicKey(pk.toString()); connectBtn.innerHTML = `<i class="ti ti-circle-check"></i> ${short(wallet.toString())}`; refreshBalance(); }
function onDisconnected() { wallet = null; connectBtn.innerHTML = `<i class="ti ti-wallet"></i> Connect Wallet`; $("bal").textContent = "—"; }

let connecting = false;
connectBtn.addEventListener("click", async () => {
  if (connecting) return;                       // guard against double / racing connects
  const provider = getProvider();
  if (!provider) {
    const inFrame = window.self !== window.top;
    alert(inFrame
      ? "Open http://localhost:8081 in a real browser tab — wallet extensions can't run inside an embedded preview pane."
      : "Phantom not found. Install it from phantom.app, then reload this page.");
    if (!inFrame) window.open("https://phantom.app/download", "_blank");
    return;
  }
  if (wallet) { try { await provider.disconnect(); } catch (_) {} onDisconnected(); return; }
  connecting = true;
  connectBtn.innerHTML = "Connecting…";
  try {
    const res = await provider.connect();
    onConnected(res.publicKey);
  } catch (e) {
    onDisconnected();
    if (e && e.code !== 4001) {                  // 4001 = user dismissed the popup; no alert needed
      alert("Couldn't connect (" + (e.message || "unknown") + ").\n\nChecklist: unlock Phantom, keep only ONE Solana wallet enabled, and open localhost:8081 in a real browser tab (not the preview pane).");
    }
  } finally {
    connecting = false;
  }
});

// react to wallet events — no auto-connect on load (that was racing the click)
const _provider = getProvider();
if (_provider) {
  _provider.on?.("disconnect", onDisconnected);
  _provider.on?.("accountChanged", (pk) => (pk ? onConnected(pk) : onDisconnected()));
}

// tabs
const tabs = document.querySelectorAll(".tab");
tabs.forEach((t) => t.addEventListener("click", () => {
  tabs.forEach((x) => x.classList.remove("active"));
  t.classList.add("active");
  mode = t.dataset.tab;
  $("actionBtn").textContent = mode === "stake" ? "Stake SOL" : "Unstake SOL";
}));

$("maxBtn").addEventListener("click", () => {
  $("amount").value = mode === "stake" ? (parseFloat(($("bal").textContent || "").replace(/,/g, "")) || 0) : staked;
});

function flash(btn, html) { const o = btn.innerHTML; btn.disabled = true; btn.innerHTML = html; setTimeout(() => { btn.innerHTML = o; btn.disabled = false; }, 1600); }

$("actionBtn").addEventListener("click", () => {
  if (!wallet) { alert("Connect your wallet first."); return; }
  const amt = parseFloat($("amount").value) || 0;
  if (amt <= 0) { alert("Enter an amount greater than 0."); return; }
  if (mode === "stake") {
    staked += amt;
    flash($("actionBtn"), `<i class="ti ti-circle-check"></i> Staked ${fmt(amt, 2)} SOL`);
  } else {
    if (amt > staked) { alert("You can't unstake more than you've staked."); return; }
    staked -= amt;
    flash($("actionBtn"), `<i class="ti ti-circle-check"></i> Unstaked ${fmt(amt, 2)} SOL`);
  }
  renderPosition();
});

$("claimBtn").addEventListener("click", () => {
  if (!wallet) { alert("Connect your wallet first."); return; }
  if (rewards <= 0) { alert("No rewards to claim yet — stake some SOL first."); return; }
  flash($("claimBtn"), `<i class="ti ti-circle-check"></i> Claimed ${fmt(rewards, 4)} SOL`);
  rewards = 0; renderPosition();
});

// live reward accrual (visual demo)
setInterval(() => { if (staked > 0) { rewards += (staked * APY) / (365 * 24 * 60 * 60); renderPosition(); } }, 1000);

renderPosition();
$("year").textContent = new Date().getFullYear();
