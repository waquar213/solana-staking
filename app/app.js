// Minimal front-end logic for the SolStake demo dApp.
// Wallet connect uses Phantom if present; staking figures are demo values
// (in production they come from the on-chain Anchor program via @solana/web3.js).

const $ = (id) => document.getElementById(id);
let mode = "stake";

const tabs = document.querySelectorAll(".tab");
tabs.forEach((t) => {
  t.addEventListener("click", () => {
    tabs.forEach((x) => x.classList.remove("active"));
    t.classList.add("active");
    mode = t.dataset.tab;
    $("actionBtn").textContent = mode === "stake" ? "Stake SOL" : "Unstake SOL";
    $("bal").textContent = mode === "stake" ? "250.0" : "1,000.0";
  });
});

$("maxBtn").addEventListener("click", () => {
  $("amount").value = parseFloat($("bal").textContent.replace(/,/g, ""));
});

$("connectBtn").addEventListener("click", async () => {
  const provider = window.phantom?.solana || window.solana;
  if (provider?.isPhantom) {
    try {
      const res = await provider.connect();
      const k = res.publicKey.toString();
      $("connectBtn").innerHTML = `<i class="ti ti-circle-check"></i> ${k.slice(0, 4)}…${k.slice(-4)}`;
    } catch (_) {}
  } else {
    window.open("https://phantom.app/download", "_blank");
  }
});

$("actionBtn").addEventListener("click", () => {
  const amt = $("amount").value;
  $("actionBtn").textContent = `${mode === "stake" ? "Staking" : "Unstaking"} ${amt} SOL…`;
  setTimeout(() => {
    $("actionBtn").textContent = mode === "stake" ? "Stake SOL" : "Unstake SOL";
  }, 1500);
});

$("claimBtn").addEventListener("click", () => {
  $("claimBtn").innerHTML = `<i class="ti ti-circle-check"></i> Claimed!`;
});

$("year").textContent = new Date().getFullYear();
