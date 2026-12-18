/** Compare one reported output with a recipient's net ERC-20 Transfer events. */
export function checkFill(input) {
  const TRANSFER = "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef";
  const WORD = /^0x[0-9a-f]{64}$/i;
  const ADDRESS = /^0x[0-9a-f]{40}$/i;
  const QUANTITY = /^0x(?:0|[1-9a-f][0-9a-f]{0,63})$/i;

  function unavailable(reason, status = "unverified") {
    return {
      status, reason, net: null, netRaw: null, delta: null, deltaRaw: null, bps: null,
      reportedRaw: null, quotedRaw: null, reportedEqualsQuote: null,
      incomingRaw: null, outgoingRaw: null, matchedLogIndices: []
    };
  }

  class EvidenceError extends Error {}
  function requireThat(ok, message) {
    if (!ok) throw new EvidenceError(message);
  }

  function hex(value, pattern, label) {
    requireThat(typeof value === "string" && pattern.test(value), `Invalid or missing ${label}.`);
    return value.toLowerCase();
  }

  function identity(value, pattern, label) {
    const id = hex(value, pattern, label);
    requireThat(!/^0x0+$/.test(id), `The ${label} cannot be zero.`);
    return id;
  }

  function parseAmount(text, scale, label) {
    requireThat(typeof text === "string" && /^(?:0|[1-9][0-9]{0,77})(?:\.[0-9]{1,255})?$/.test(text),
      `Use a plain unsigned decimal string for ${label}.`);
    const [whole, fraction = ""] = text.split(".");
    requireThat(fraction.length <= scale, `${label} exceeds the token's decimal precision.`);
    const raw = BigInt(whole + fraction.padEnd(scale, "0"));
    requireThat(raw < (1n << 256n), `${label} exceeds the uint256 range.`);
    return raw;
  }

  function format(raw, scale, fixed = false) {
    const sign = raw < 0n ? "-" : "";
    const digits = String(raw < 0n ? -raw : raw).padStart(scale + 1, "0");
    if (scale === 0) return sign + digits;
    const tail = digits.slice(-scale);
    const fraction = fixed ? tail : tail.replace(/0+$/, "");
    return sign + digits.slice(0, -scale) + (fraction ? "." + fraction : "");
  }

  function basisPoints(delta, reported) {
    if (!reported) return null;
    const magnitude = delta < 0n ? -delta : delta;
    // 10,000 basis points per unit, times 100,000 for the five decimal places.
    const rounded = (magnitude * 1_000_000_000n + reported / 2n) / reported;
    return format(delta < 0n ? -rounded : rounded, 5, true);
  }

  function checkChain(object, expected) {
    if (object.chainId === undefined) return;
    const id = object.chainId;
    if (typeof id === "number") {
      requireThat(id === expected, "Embedded chain ID mismatch.");
    } else {
      requireThat(BigInt(hex(id, QUANTITY, "embedded chain ID")) === BigInt(expected),
        "Embedded chain ID mismatch.");
    }
  }

  try {
    requireThat(input && typeof input === "object" && !Array.isArray(input), "Expected a check input.");
    const { chainId, receiptChainId, decimals, receipt } = input;
    requireThat(Number.isSafeInteger(chainId) && chainId > 0 && receiptChainId === chainId,
      "Supply matching positive numeric chain IDs for the trade and receipt source.");
    const transactionHash = identity(input.transactionHash, WORD, "transaction hash");
    const token = identity(input.token, ADDRESS, "token contract");
    const recipient = identity(input.recipient, ADDRESS, "recipient");
    requireThat(Number.isInteger(decimals) && decimals >= 0 && decimals <= 255,
      "Token decimals must be an integer from 0 to 255.");
    const reported = parseAmount(input.reported, decimals, "reported");
    const quoted = input.quoted === undefined ? null : parseAmount(input.quoted, decimals, "quoted");

    requireThat(receipt && typeof receipt === "object" && !Array.isArray(receipt),
      "Supply the receipt object returned by eth_getTransactionReceipt.");
    checkChain(receipt, chainId);
    requireThat(hex(receipt.transactionHash, WORD, "receipt transaction hash") === transactionHash,
      "Receipt transaction hash mismatch.");
    const blockHash = identity(receipt.blockHash, WORD, "block hash");
    const blockNumber = hex(receipt.blockNumber, QUANTITY, "block number");
    const transactionIndex = hex(receipt.transactionIndex, QUANTITY, "transaction index");
    requireThat(receipt.removed === undefined || receipt.removed === false, "Receipt marked removed.");
    const status = hex(receipt.status, QUANTITY, "receipt status");
    if (status === "0x0") return unavailable("The receipt reports a reverted transaction.", "reverted");
    requireThat(status === "0x1", "Unknown receipt status.");
    requireThat(Array.isArray(receipt.logs), "Expected an array of receipt logs.");

    let incoming = 0n;
    let outgoing = 0n;
    let previousIndex = null;
    const matchedLogIndices = [];
    for (const log of receipt.logs) {
      requireThat(log && log.removed === false, "A log is removed or lacks a false removed flag.");
      checkChain(log, chainId);
      requireThat(hex(log.transactionHash, WORD, "log transaction hash") === transactionHash &&
        hex(log.blockHash, WORD, "log block hash") === blockHash &&
        hex(log.blockNumber, QUANTITY, "log block number") === blockNumber &&
        hex(log.transactionIndex, QUANTITY, "log transaction index") === transactionIndex,
        "A log belongs to another transaction or block.");
      const index = BigInt(hex(log.logIndex, QUANTITY, "log index"));
      requireThat(previousIndex === null || index === previousIndex + 1n,
        "Log indices must be consecutive, unique and in receipt order.");
      previousIndex = index;

      const address = hex(log.address, ADDRESS, "log contract");
      requireThat(Array.isArray(log.topics) && log.topics.length <= 4, "Invalid log topics.");
      const topics = Array.from(log.topics, topic => hex(topic, WORD, "log topic"));
      requireThat(typeof log.data === "string" && /^0x(?:[a-f0-9]{2})*$/i.test(log.data),
        "Invalid log data.");
      if (address !== token || topics[0] !== TRANSFER) continue;

      requireThat(topics.length === 3 && WORD.test(log.data) &&
        /^0x0{24}/.test(topics[1]) && /^0x0{24}/.test(topics[2]),
        "Ambiguous or malformed Transfer event for this token.");
      const from = "0x" + topics[1].slice(-40);
      const to = "0x" + topics[2].slice(-40);
      if (from === to || (from !== recipient && to !== recipient)) continue;
      if (to === recipient) incoming += BigInt(log.data);
      else outgoing += BigInt(log.data);
      matchedLogIndices.push(String(index));
    }

    requireThat(matchedLogIndices.length > 0,
      "No non-self Transfer for this token and recipient. A missing event cannot establish zero.");
    const net = incoming - outgoing;
    const delta = net - reported;
    return {
      status: delta > 0n ? "above" : delta < 0n ? "below" : "match",
      net: format(net, decimals), netRaw: String(net),
      delta: format(delta, decimals), deltaRaw: String(delta), bps: basisPoints(delta, reported),
      reportedRaw: String(reported), quotedRaw: quoted === null ? null : String(quoted),
      reportedEqualsQuote: quoted === null ? null : reported === quoted,
      incomingRaw: String(incoming), outgoingRaw: String(outgoing), matchedLogIndices
    };
  } catch (error) {
    if (error instanceof EvidenceError) return unavailable(error.message);
    throw error;
  }
}
