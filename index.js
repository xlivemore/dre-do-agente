// Package entry point: what another project gets with require("dre-do-agente").
const { protectAgent } = require("./src/protect");
const { createBreaker, check, summarize, withSale } = require("./src/breaker");
const { readUsdcMovements, printPnL } = require("./dre");

module.exports = { protectAgent, withSale, createBreaker, check, summarize, readUsdcMovements, printPnL };
