// Entrada do pacote: o que outro projeto usa com require("dre-do-agente").
const { protegerAgente } = require("./src/proteger");
const { criarDisjuntor, verificar, situacao } = require("./src/disjuntor");
const { lerMovimentosUSDC, mostrarDRE } = require("./dre");

module.exports = { protegerAgente, criarDisjuntor, verificar, situacao, lerMovimentosUSDC, mostrarDRE };
