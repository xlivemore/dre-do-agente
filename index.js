// Entrada do pacote: o que outro projeto usa com require("dre-do-agente").
const { protegerAgente } = require("./src/proteger");
const { criarDisjuntor, verificar, situacao, comVenda } = require("./src/disjuntor");
const { lerMovimentosUSDC, mostrarDRE } = require("./dre");

module.exports = { protegerAgente, comVenda, criarDisjuntor, verificar, situacao, lerMovimentosUSDC, mostrarDRE };
