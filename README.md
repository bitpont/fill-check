# Bitpont Fill Check

[Open Portfolio Activity on Bitpont.com](https://www.bitpont.com/portfolio/activity/#portfolioSwapReceipt) · [Read the verification guide](https://www.bitpont.com/help/ai-agents/verified-swap-receipts/) · [Review route fees](https://www.bitpont.com/fees/)

If the receipt form is hidden, go to **Financial tasks & trade receipts** in Portfolio Activity. Enter the original private workspace key and choose **Open workspace**. Keep the key private. In **Trade receipt**, enter the original execution ID and choose **Check receipt**. The hosted swap check covers Jupiter and fee-bearing KyberSwap executions. A generic ERC-20 transfer log cannot identify the Bitpont order or prove fee collection.

## Check with hosted MCP

[Connect to Bitpont](https://www.bitpont.com/help/ai-agents/connect-bitpont-mcp/) using Streamable HTTP at `https://www.bitpont.com/api/v1/mcp?catalog=compact`. Clients that support `mcpServers` can merge the [Bitpont entry](examples/client.json) into their settings once. Leave credentials out of the configuration.

Keep `?catalog=compact` for this example. It exposes three helpers, including a dispatcher. For schema inspection, allow only `bitpont_getTool` and keep `bitpont_callTool` disabled. Changing the catalogue does not restrict permissions.

Try this discovery request first. It sends only a tool name.

> Use `bitpont_getTool` to inspect `bitpont_swapReceipt`. Show the required inputs, scope and read-only hint. Stop before calling `bitpont_callTool`.

For the original execution, inspect `bitpont_swapReceipt`. It takes an `executionId` in the original private workspace. For a broader execution record, inspect `bitpont_tradeReceipt`. A public tool description gives no access to another workspace’s receipts.

| Evidence | What to check |
| --- | --- |
| Transaction | Match the venue, network, wallet, transaction ID and tokens to the reviewed order. |
| Output | Compare `actualOutput` and `minimumOutput` in the same token’s base units only when the output is attributable. Native gas, rent or wrapping can change a balance. |
| Bitpont fee | Match the fee token and recipient. Require `fee.state` of `verified` and a present `fee.receivedAmount` before recording revenue. |

Keep missing evidence unknown. A quoted fee cannot prove collection. Recover the original execution after an interruption. Do not sign a second swap to refresh a receipt.

Review the exact tool and arguments before approving each lookup. Stop if the scope or fields differ, or if Bitpont is unavailable. Use Bitpont.com for private details. Keep secrets, receipts and wallet data out of prompts and GitHub.

## Moving from the offline version

The current branch replaces the offline CLI, library and calculator with links and connection settings. The HTML page makes no requests before you choose a link and accepts no data. Existing [v0.1.0 releases](https://github.com/bitpont/fill-check/releases/tag/v0.1.0) and the [MIT notice](LICENSE) remain unchanged. Historical calculations cannot certify Bitpont settlement.

[Recovery guide](https://www.bitpont.com/developers/agent-recovery/) · [Security](SECURITY.md) · [Contributing](CONTRIBUTING.md)
