// SolStake dApp — real devnet wallet connect.
// Connects Phantom, reads the live devnet SOL balance, handles errors + disconnect.
// Staking actions go live once the Anchor program is deployed to devnet.
import { Connection, PublicKey, clusterApiUrl, LAMPORTS_PER_SOL } from "https://esm.sh/@solana/web3.js@1.95.3";

const $ = (id) => document.getElementById(id);
const connection = new Connection(clusterApiUrl("devnet"), "confirmed");
let wallet = null;
let mode = "stake";

const connectBtn = $("connectBtn");
const getProvider = () => {
  const p = window.phantom?.solana || window.solana;
  return p && p.isPhantom ? p : null;
};
const short = (a) => a.slice(0, 4) + "…" + a.slice(-4);

async function refreshBalance() {
  if (!wallet) { $("bal").textContent = "—"; return; }
  try {
    const lamports = await connection.getBalance(wallet);
    $("bal").textContent = (lamports / LAMPORTS_PER_SOL).toFixed(3);
  } catch (_) {
    $("bal").textContent = "—";
  }
}

function onConnected(pk) {
  wallet = new PublicKey(pk.toString());
  connectBtn.innerHTML = `<i class="ti ti-circle-check"></i> ${short(wallet.toString())}`;
  refreshBalance();
}

function onDisconnected() {
  wallet = null;
  connectBtn.innerHTML = `<i class="ti ti-wallet"></i> Connect Wallet`;
  $("bal").textContent = "—";
}

connectBtn.addEventListener("click", async () => {
  const provider = getProvider();
  if (!provider) {
    alert("Phantom wallet not found. Install it from phantom.app, then reload this page.");
    window.open("https://phantom.app/download", "_blank");
    return;
  }
  if (wallet) { // already connected -> disconnect
    try { await provider.disconnect(); } catch (_) {}
    onDisconnected();
    return;
  }
  try {
    connectBtn.innerHTML = "Connecting…";
    const res = await provider.connect();
    onConnected(res.publicKey);
  } catch (e) {
    onDisconnected();
    alert("Connection cancelled or failed: " + (e?.message || e));
  }
});

// auto-reconnect if already trusted, and react to wallet events
(async () => {
  const provider = getProvider();
  if (!provider) return;
  provider.on?.("connect", (pk) => pk && onConnected(pk));
  provider.on?.("disconnect", onDisconnected);
  provider.on?.("accountChanged", (pk) => (pk ? onConnected(pk) : onDisconnected()));
  try {
    const res = await provider.connect({ onlyIfTrusted: true });
    onConnected(res.publicKey);
  } catch (_) { /* not previously connected — fine */ }
})();

// --- UI interactions ---
const tabs = document.querySelectorAll(".tab");
tabs.forEach((t) => t.addEventListener("click", () => {
  tabs.forEach((x) => x.classList.remove("active"));
  t.classList.add("active");
  mode = t.dataset.tab;
  $("actionBtn").textContent = mode === "stake" ? "Stake SOL" : "Unstake SOL";
}));

$("maxBtn").addEventListener("click", () => {
  $("amount").value = parseFloat(($("bal").textContent || "").replace(/,/g, "")) || 0;
});

$("actionBtn").addEventListener("click", () => {
  if (!wallet) { alert("Connect your wallet first."); return; }
  alert(`${mode === "stake" ? "Stake" : "Unstake"} goes live once the staking program is deployed to devnet. Your wallet is connected ✓`);
});

$("claimBtn").addEventListener("click", () => {
  if (!wallet) { alert("Connect your wallet first."); return; }
  alert("Claim goes live once the program is deployed to devnet.");
});

$("year").textContent = new Date().getFullYear();
