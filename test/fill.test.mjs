import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { checkFill } from "../index.mjs";
import base from "../examples/base.json" with { type: "json" };
import bsc from "../examples/bsc.json" with { type: "json" };

const word = n => "0x" + BigInt(n).toString(16).padStart(64, "0");
const stranger = "0x" + "11".repeat(20);
const [signature, pool, wallet] = base.receipt.logs[0].topics;

function synthetic(reported, ...events) {
  const example = structuredClone(base);
  example.decimals = 0;
  example.reported = reported;
  delete example.quoted;
  example.receipt.logs = events.map(([value, from = pool, to = wallet], i) => ({
    ...base.receipt.logs[0], logIndex: "0x" + i.toString(16),
    topics: [signature, from, to], data: word(value)
  }));
  return example;
}

function unavailable(input, status = "unverified") {
  const result = checkFill(input);
  assert.equal(result.status, status);
  assert.ok(result.reason);
  for (const key of ["net", "netRaw", "delta", "deltaRaw", "bps", "incomingRaw", "outgoingRaw"]) {
    assert.equal(result[key], null, key);
  }
  assert.deepEqual(result.matchedLogIndices, []);
}

test("Base USDC receipt exceeds the reported fill by 285 base units", () => {
  const result = checkFill(base);
  assert.deepEqual(result, {
    status: "above", net: "2.052596", netRaw: "2052596", delta: "0.000285",
    deltaRaw: "285", bps: "1.38868", reportedRaw: "2052311", quotedRaw: "2052311",
    reportedEqualsQuote: true, incomingRaw: "2052596", outgoingRaw: "0", matchedLogIndices: ["26"]
  });
});

test("BSC WBNB receipt preserves all 18 decimal places", () => {
  const result = checkFill(bsc);
  assert.equal(result.status, "below");
  assert.equal(result.net, "0.005341482781839096");
  assert.equal(result.delta, "-0.000002389487428542");
  assert.equal(result.deltaRaw, "-2389487428542");
  assert.equal(result.bps, "-4.47145");
  assert.equal(result.reportedEqualsQuote, true);
  assert.deepEqual(result.matchedLogIndices, ["344"]);
});

test("quote differences never replace the reported amount", () => {
  const result = checkFill({ ...base, reported: "2.052596" });
  assert.equal(result.status, "match");
  assert.equal(result.reportedEqualsQuote, false);
  assert.equal(result.delta, "0");
  assert.equal(result.bps, "0.00000");
});

test("decimal formatting differences compare using base units", () => {
  const result = checkFill({ ...base, reported: "2.0", quoted: "2.000000" });
  assert.equal(result.reportedEqualsQuote, true);
  assert.equal(result.deltaRaw, "52596");
});

test("multiple credits and debits net, self-transfers and third parties do not count", () => {
  const result = checkFill(synthetic("10", [8], [5], [3, wallet, pool], [33, wallet, wallet],
    [50, pool, word(1)]));
  assert.equal(result.incomingRaw, "13");
  assert.equal(result.outgoingRaw, "3");
  assert.equal(result.net, "10");
  assert.equal(result.status, "match");
  assert.equal(result.quotedRaw, null);
  assert.equal(result.reportedEqualsQuote, null);
  assert.deepEqual(result.matchedLogIndices, ["0", "1", "2"]);
});

test("outgoing-only evidence produces a signed amount", () => {
  const result = checkFill(synthetic("5", [3, wallet, pool]));
  assert.equal(result.net, "-3");
  assert.equal(result.delta, "-8");
  assert.equal(result.bps, "-16000.00000");
});

test("a zero-value transfer is explicit evidence", () => {
  const result = checkFill(synthetic("0", [0]));
  assert.equal(result.status, "match");
  assert.equal(result.net, "0");
  assert.equal(result.bps, null);
});

test("zero report with a positive transfer has no relative difference", () => {
  const result = checkFill(synthetic("0", [1]));
  assert.equal(result.status, "above");
  assert.equal(result.bps, null);
});

test("mint and burn addresses are legal event counterparties", () => {
  const result = checkFill(synthetic("7", [9, word(0), wallet], [2, wallet, word(0)]));
  assert.equal(result.netRaw, "7");
});

test("exact uint256 maximum and a one-unit delta survive JSON serialization", () => {
  const max = (1n << 256n) - 1n;
  const result = JSON.parse(JSON.stringify(checkFill(synthetic(String(max), [max - 1n]))));
  assert.equal(result.netRaw, String(max - 1n));
  assert.equal(result.status, "below");
  assert.equal(result.deltaRaw, "-1");
  assert.equal(result.bps, "0.00000");
});

test("rounds positive and negative basis point ties away from zero", () => {
  assert.equal(checkFill(synthetic("2000000000", [2000000001])).bps, "0.00001");
  assert.equal(checkFill(synthetic("2000000000", [1999999999])).bps, "-0.00001");
});

test("maximum token scale preserves a one-unit value", () => {
  const smallest = "0." + "0".repeat(254) + "1";
  const result = checkFill({ ...synthetic(smallest, [1]), decimals: 255 });
  assert.equal(result.net, smallest);
  assert.equal(result.status, "match");
});

test("hexadecimal identifiers compare by value and preserve input", () => {
  const input = structuredClone(base);
  input.token = input.token.toUpperCase();
  input.transactionHash = input.transactionHash.toUpperCase();
  input.receipt.logs[0].topics = input.receipt.logs[0].topics.map(x => x.toUpperCase());
  input.receipt.chainId = "0x2105";
  input.receipt.logs[0].chainId = 8453;
  const before = structuredClone(input);
  assert.deepEqual(checkFill(input), checkFill(base));
  assert.deepEqual(input, before);
});

test("reverted receipt never exposes net amounts", () => {
  unavailable({ ...base, receipt: { ...base.receipt, status: "0x0", logs: [] } }, "reverted");
});

test("foreign reverted receipt is withheld before interpreting its status", () => {
  unavailable({ ...base, receipt: { ...base.receipt, status: "0x0", transactionHash: word(2) } });
});

for (const [label, patch] of [
  ["missing chain IDs", { chainId: undefined, receiptChainId: undefined }],
  ["zero chain ID", { chainId: 0, receiptChainId: 0 }],
  ["unsafe chain IDs", { chainId: 2 ** 53, receiptChainId: 2 ** 53 }],
  ["mismatched receipt chain", { receiptChainId: 56 }],
  ["string receipt chain", { receiptChainId: "8453" }],
  ["zero token", { token: "0x" + "0".repeat(40) }],
  ["token symbol", { token: "USDC" }],
  ["other token", { token: stranger }],
  ["other recipient", { recipient: stranger }],
  ["zero recipient", { recipient: "0x" + "0".repeat(40) }],
  ["missing expected hash", { transactionHash: undefined }],
  ["foreign expected hash", { transactionHash: bsc.transactionHash }],
  ["missing receipt", { receipt: null }],
  ["fractional decimals", { decimals: 6.1 }],
  ["negative decimals", { decimals: -1 }],
  ["excessive decimals", { decimals: 256 }],
  ["numeric report", { reported: 2.052311 }],
  ["negative report", { reported: "-0.5" }],
  ["excess precision", { reported: "0.0000001" }],
  ["exponent", { reported: "1e2" }],
  ["leading zero", { reported: "02.5" }],
  ["uint256 overflow", { reported: String(1n << 256n), decimals: 0, quoted: undefined }],
  ["invalid optional quote", { quoted: null }],
  ["trailing whitespace", { quoted: "1.2 " }]
]) test("unverified input / " + label, () => unavailable({ ...base, ...patch }));

for (const [label, patch] of [
  ["embedded chain mismatch", { chainId: "0x38" }],
  ["missing block number", { blockNumber: null }],
  ["zero block hash", { blockHash: word(0) }],
  ["noncanonical transaction index", { transactionIndex: "0x00" }],
  ["unknown status", { status: "0x2" }],
  ["missing status", { status: undefined }],
  ["removed receipt", { removed: true }],
  ["no logs", { logs: [] }],
  ["missing log array", { logs: null }],
  ["duplicate index", { logs: [base.receipt.logs[0], base.receipt.logs[0]] }],
  ["gap in log list", { logs: [base.receipt.logs[0], base.receipt.logs[2]] }],
  ["out-of-order logs", { logs: [...base.receipt.logs].reverse() }]
]) test("unverified receipt / " + label, () => unavailable({ ...base, receipt: { ...base.receipt, ...patch } }));

for (const [label, patch] of [
  ["removed", { removed: true }],
  ["missing removal flag", { removed: undefined }],
  ["different chain", { chainId: 56 }],
  ["foreign transaction", { transactionHash: word(5) }],
  ["different block hash", { blockHash: word(2) }],
  ["different block height", { blockNumber: "0x3" }],
  ["different transaction index", { transactionIndex: "0x0" }],
  ["missing index", { logIndex: null }],
  ["malformed contract", { address: "0x1234" }],
  ["no topics", { topics: null }],
  ["malformed topic", { topics: [signature, pool, "0xab"] }],
  ["wrong signature", { topics: [word(2), pool, wallet] }],
  ["ERC-721 layout", { topics: [signature, pool, wallet, word(5)], data: "0x" }],
  ["missing sender", { topics: [signature, wallet] }],
  ["nonzero address padding", { topics: [signature, word(1n << 160n), wallet] }],
  ["self-transfer only", { topics: [signature, wallet, wallet] }],
  ["odd hex length", { data: "0xabc" }],
  ["oversized amount", { data: word(5) + "00" }],
  ["empty amount", { data: "0x" }]
]) test("unverified event / " + label, () => {
  const input = structuredClone(base);
  Object.assign(input.receipt.logs[0], patch);
  unavailable(input);
});

test("invalid later log withholds an otherwise valid earlier match", () => {
  const input = structuredClone(base);
  input.receipt.logs.at(-1).removed = true;
  unavailable(input);
});

test("CLI distinguishes reports, withheld comparisons and malformed JSON", () => {
  const run = input => spawnSync(process.execPath, ["cli.mjs", "-"], {
    cwd: new URL("../", import.meta.url), encoding: "utf8", input
  });
  const result = run(JSON.stringify(base));
  assert.equal(result.status, 0);
  assert.deepEqual(JSON.parse(result.stdout), checkFill(base));
  assert.equal(run("{}").status, 2);
  assert.equal(run("[").status, 1);
});
