# Bitpont Fill Check

Did the recipient receive the reported ERC-20 output? Compare a saved
transaction receipt with the amount returned by a trading application.
The checker reads local JSON, needs no wallet or RPC key and makes no network
requests.

## Use with Bitpont

[Verify a Bitpont swap receipt](https://www.bitpont.com/help/ai-agents/verified-swap-receipts/) · [Review a new swap ↗](https://www.bitpont.com/swap/?utm_source=github&utm_medium=readme&utm_campaign=fill-check) · [Partner integrations](https://www.bitpont.com/business/?utm_source=github&utm_medium=readme&utm_campaign=fill-check&utm_content=partner)

Compare the expected and minimum output before signing. Keep the receipt and use the exact token contract when checking the transfer.

The local analysis is free. [Route and network fees](https://www.bitpont.com/fees/) can apply when you transact. The links include this project’s campaign name and carry no receipt or wallet data.

## Offline demo

**[Download the browser checker](https://github.com/bitpont/fill-check/releases/download/v0.1.0/Bitpont-Fill-Check.html)** and open the
saved file locally. Or run the same comparison with Node.js 24+ and no
dependencies.

[![Bitpont Fill Check showing a Base transfer 285 raw units above the reported fill](demo/preview.png)](https://github.com/bitpont/fill-check/releases/download/v0.1.0/Bitpont-Fill-Check.html)

## Reproduce two public examples

```sh
node cli.mjs examples/base.json
node cli.mjs examples/bsc.json
node --test
```

| Receipt | Reported output | Net from logs | Difference | Basis points |
| --- | ---: | ---: | ---: | ---: |
| [Base · USDC](examples/base.json) | 2.052311 | 2.052596 | 0.000285 | 1.38868 |
| [BSC · WBNB](examples/bsc.json) | 0.005343872269267638 | 0.005341482781839096 | -0.000002389487428542 | -4.47145 |

The reported and quoted amounts come from
[Hummingbot Gateway issue #771](https://github.com/hummingbot/gateway/issues/771).
Both replies repeated their quotes. The respective receipt logs show a
difference in opposite directions. Inspect
[Base log 26](https://basescan.org/tx/0xf786a1537a52cf29ed2facdb787e63570e7a234120faf29ef59185fc2c404385#eventlog)
and [BSC log 344](https://bscscan.com/tx/0xe6724562f97658639701a74b118957d6a6a8af23f0a05cf1c6ba635883e706f4#eventlog).
These are two historical transactions. The examples make no claim about
current software versions.

## Use the library

```js
import { checkFill } from "./index.mjs";
import input from "./examples/base.json" with { type: "json" };

const result = checkFill(input);
console.log(result.status, result.deltaRaw, result.matchedLogIndices);
// above 285 [ '26' ]
```

Pass a file path or `-` for standard input to the CLI. It exits with 0 for
a comparison, 2 for `unverified` or `reverted`, and 1 for invalid JSON or a
file or usage error. See the [TypeScript definitions](index.d.mts).

## Check another transaction

1. Save the original trade's numeric `chainId`, `transactionHash`, output
   `token` contract address and intended `recipient`. Use the recipient even
   when a different address sent the transaction.
2. Verify the token's `decimals` on that network. Pass `reported` and optional
   `quoted` as unsigned plain decimal strings in token units. Use no exponent,
   leading zeros or digits beyond the token's scale.
3. Supply the entire [eth_getTransactionReceipt result](https://ethereum.org/en/developers/docs/apis/json-rpc/#eth_gettransactionreceipt)
   in `receipt`, including all logs in order. Record the provider's independently
   checked numeric chain ID as `receiptChainId`. Most receipts omit it. Matching
   input fields alone cannot authenticate a chain.

## Read the evidence

The checker adds incoming [ERC-20 Transfer](https://eips.ethereum.org/EIPS/eip-20#transfer-1)
amounts and subtracts outgoing amounts for the selected token and recipient.
Self-transfers are ignored. `matchedLogIndices` identifies the contributing
events. The calculation uses integer base units throughout.

- `delta` is net transfer minus reported output. Its exact sign determines
  `above`, `below` or `match`. The optional quote is compared separately.
- `bps` is delta divided by reported output times 10,000, rounded to five
  places with ties away from zero. It is null for a zero report.
- `unverified` and `reverted` carry a reason and withhold the numbers.
  Missing evidence never establishes a zero transfer. Logs must have
  `removed: false`, consistent transaction and block identities, and consecutive
  unique indices. Malformed target Transfer events prevent comparison.

This is a transaction-wide log comparison. Multiple trades, refunds, mints,
burns or unrelated transfers of the same token can affect the result. It cannot
attribute a single swap in a batch, measure native currency or gas, authenticate
a receipt, prove finality, detect every omitted event or verify a token's
actual balance changes. A difference alone does not establish its cause.

[MIT license](LICENSE)

[Contribute](CONTRIBUTING.md) · [Security](SECURITY.md)

The MIT license covers the original code. Bitpont’s name and brand mark remain separate. See [the build script](demo/build.mjs) to regenerate the complete offline page using `node demo/build.mjs`.
