// Passo 1: cria (ou reaproveita) as 3 carteiras de teste e prepara o USDC.
const s = require("./src/stellar");

(async () => {
  let carteiras = s.lerCarteiras();
  if (!carteiras) {
    carteiras = {};
    for (const nome of s.NOMES) carteiras[nome] = s.Keypair.random();
    s.salvarCarteiras(carteiras);
    console.log("Carteiras novas criadas e salvas em carteiras.secret (so no seu computador).");
  } else {
    console.log("Usando as carteiras ja salvas em carteiras.secret.");
  }

  for (const nome of s.NOMES) {
    const endereco = carteiras[nome].publicKey();
    if (!(await s.contaExiste(endereco))) {
      await s.pedirXlmDeTeste(endereco);
      console.log("  " + nome.padEnd(11) + "recebeu XLM de teste (para pagar as taxas da rede)");
    }
    const hash = await s.aceitarUSDC(carteiras[nome]);
    if (hash) console.log("  " + nome.padEnd(11) + "agora aceita USDC  " + s.linkTx(hash));
  }

  console.log("\nEnderecos:");
  for (const nome of s.NOMES) console.log("  " + nome.padEnd(11) + carteiras[nome].publicKey());

  const saldo = await s.saldoUSDC(carteiras.cliente.publicKey());
  console.log("\nSaldo do cliente: " + saldo.toFixed(2) + " USDC de teste");
  if (saldo < 10) {
    console.log("\nFALTA USDC NO CLIENTE. Faca isto uma vez:");
    console.log("  1. Abra https://faucet.circle.com");
    console.log("  2. Escolha USDC e a rede Stellar Testnet");
    console.log("  3. Cole o endereco do CLIENTE:");
    console.log("     " + carteiras.cliente.publicKey());
    console.log("  4. Clique em enviar e depois rode de novo: node setup.js");
  } else {
    console.log("\nTudo pronto. Agora rode: node demo.js");
  }
})().catch(e => console.log("ERRO:", e.message));
