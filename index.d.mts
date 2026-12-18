/** JSON-RPC result object. Keep the original ordered log list intact. */
export interface Receipt {
  transactionHash: string;
  blockHash: string;
  blockNumber: string;
  transactionIndex: string;
  status: string;
  chainId?: number | string;
  removed?: boolean;
  logs: readonly {
    address: string;
    topics: readonly string[];
    data: string;
    transactionHash: string;
    blockHash: string;
    blockNumber: string;
    transactionIndex: string;
    logIndex: string;
    removed: boolean;
    chainId?: number | string;
    [field: string]: unknown;
  }[];
  [field: string]: unknown;
}

export interface FillInput {
  chainId: number;
  receiptChainId: number;
  transactionHash: string;
  token: string;
  recipient: string;
  decimals: number;
  reported: string;
  quoted?: string;
  receipt: Receipt;
}

export interface FillComparison {
  status: "above" | "below" | "match";
  net: string;
  netRaw: string;
  delta: string;
  deltaRaw: string;
  /** Rounded to five places. Null for a zero reported amount. */
  bps: string | null;
  reportedRaw: string;
  quotedRaw: string | null;
  reportedEqualsQuote: boolean | null;
  incomingRaw: string;
  outgoingRaw: string;
  matchedLogIndices: string[];
  reason?: never;
}

export interface NoComparison {
  status: "unverified" | "reverted";
  reason: string;
  net: null;
  netRaw: null;
  delta: null;
  deltaRaw: null;
  bps: null;
  reportedRaw: null;
  quotedRaw: null;
  reportedEqualsQuote: null;
  incomingRaw: null;
  outgoingRaw: null;
  matchedLogIndices: [];
}

export type FillResult = FillComparison | NoComparison;
export function checkFill(input: FillInput): FillResult;
