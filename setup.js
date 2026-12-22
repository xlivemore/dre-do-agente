// Step 1: creates (or reuses) the 3 test wallets and prepares USDC.
const s = require("./src/stellar");

(async () => {
  let wallets = s.readWallets();
  if (!wallets) {
    wallets = {};
    for (const name of s.NAMES) wallets[name] = s.Keypair.random();
    s.saveWallets(wallets);
    console.log("New wallets created and saved in wallets.secret (only on your computer).");
  } else {
    console.log("Using the wallets already saved on this computer.");
  }

  for (const name of s.NAMES) {
    const address = wallets[name].publicKey();
    if (!(await s.accountExists(address))) {
      await s.getTestXlm(address);
      console.log("  " + name.padEnd(10) + "got test XLM (to pay network fees)");
    }
    const hash = await s.acceptUsdc(wallets[name]);
    if (hash) console.log("  " + name.padEnd(10) + "now accepts USDC  " + s.txLink(hash));
  }

  console.log("\nAddresses:");
  for (const name of s.NAMES) console.log("  " + name.padEnd(10) + wallets[name].publicKey());

  const balance = await s.usdcBalance(wallets.client.publicKey());
  console.log("\nClient balance: " + balance.toFixed(2) + " test USDC");
  if (balance < 10) {
    console.log("\nTHE CLIENT NEEDS USDC. Do this once:");
    console.log("  1. Open https://faucet.circle.com");
    console.log("  2. Choose USDC and the Stellar Testnet network");
    console.log("  3. Paste the CLIENT address:");
    console.log("     " + wallets.client.publicKey());
    console.log("  4. Click send, then run again: node setup.js");
  } else {
    console.log("\nAll set. Now run: node demo.js");
  }
})().catch((e) => console.log("ERROR:", e.message));
