// Drop-in Wallet Integration Kit for stellar_signXDR and stellar_signAuthEntry (Freighter, LOBSTR, WalletConnect).
import {
  type AuthEntryView, type AuthNodeView, type DescriptorSource, en, type InvocationView, type PhrasePack,
  readAuthPreimage, readTransaction, type Resolver, toSentence, type TransactionView,
} from "../../src/index.ts";
import { createRpcResolver, type CuratedToken } from "../../src/rpc.ts";

export interface WalletKitOptions {
  networkPassphrase: string;
  rpcUrl?: string;
  resolver?: Resolver;
  descriptors: DescriptorSource;
  phrases?: PhrasePack;
  curatedTokens?: readonly CuratedToken[];
  maxContracts?: number;
}

export interface WalletOperationSummary {
  index: number;
  type: string;
  described: boolean;
  sentence: string;
  cautions: string[];
  raw: { label: string; value: string }[];
}

export interface SignXdrPrompt {
  kind: "stellar_signXDR";
  source: string;
  feeSource?: string;
  hasUnexplained: boolean;
  operations: WalletOperationSummary[];
  view: TransactionView;
}

export interface SignAuthEntryPrompt {
  kind: "stellar_signAuthEntry";
  authorizer: string | null;
  expirationLedger: number | null;
  addressNotSigned: boolean;
  hasUnexplained: boolean;
  sentence: string;
  view: AuthEntryView;
}

function authNodeHasUnexplained(node: AuthNodeView): boolean {
  const selfUnexplained = "kind" in node.invocation || !node.invocation.described;
  return selfUnexplained || node.children.some(authNodeHasUnexplained);
}

function invocationCautions(view: InvocationView): string[] {
  const cautions: string[] = [];
  if (!view.described) {
    cautions.push(`Not explained (${view.reason}): ${view.reasonText}`);
    return cautions;
  }
  const unlabeled = Math.max(0, view.omitted - (view.outsideFields ?? 0));
  if (unlabeled > 0) cautions.push(`${unlabeled} parameter(s) have no label.`);
  if ((view.unshownItems ?? 0) > 0) cautions.push(`${view.unshownItems} list item(s) are not shown.`);
  if ((view.unshownMembers ?? 0) > 0) cautions.push(`${view.unshownMembers} struct/tuple member(s) are not shown.`);
  for (const field of view.fields) {
    if (field.unverified) cautions.push(`${field.label}: token contract supplied its own symbol or decimals.`);
    if (field.tokenFailed) cautions.push(`${field.label}: token metadata lookup failed.`);
    if (field.extreme) cautions.push(`${field.label}: extreme value (${field.extreme}).`);
  }
  return cautions;
}

/** Creates a wallet clear-signing helper for `stellar_signXDR` and `stellar_signAuthEntry` prompts. */
export function createWalletClearSigner(options: WalletKitOptions) {
  const pack = options.phrases ?? en;
  const resolveWith = (signal?: AbortSignal): Resolver => {
    if (options.resolver) return options.resolver;
    if (!options.rpcUrl) throw new Error("Provide either resolver or rpcUrl.");
    return createRpcResolver({
      rpcUrl: options.rpcUrl,
      networkPassphrase: options.networkPassphrase,
      ...(options.curatedTokens ? { curatedTokens: options.curatedTokens } : {}),
      ...(signal ? { signal } : {}),
    });
  };

  return {
    async explainSignXdr(envelopeXdr: string, signal?: AbortSignal): Promise<SignXdrPrompt> {
      const view = await readTransaction(envelopeXdr, {
        networkPassphrase: options.networkPassphrase,
        resolver: resolveWith(signal),
        descriptors: options.descriptors,
        ...(options.maxContracts !== undefined ? { maxContracts: options.maxContracts } : {}),
        ...(signal ? { signal } : {}),
      });
      const operations: WalletOperationSummary[] = view.operations.map((op) => {
        if (op.invocation) {
          return {
            index: op.index,
            type: op.type,
            described: op.invocation.described,
            sentence: toSentence(op.invocation, pack),
            cautions: invocationCautions(op.invocation),
            raw: op.invocation.raw.map((line) => ({ label: line.label, value: line.value })),
          };
        }
        return {
          index: op.index,
          type: op.type,
          described: op.explanation !== undefined,
          sentence: op.explanation ? `${op.type} (classic operation)` : (op.note ?? `Unexplained operation: ${op.type}`),
          cautions: op.explanation ? [] : [`Operation ${op.type} is shown raw.`],
          raw: (op.raw ?? []).map((line) => ({ label: line.label, value: line.value })),
        };
      });
      return {
        kind: "stellar_signXDR",
        source: view.source,
        ...(view.feeSource !== undefined ? { feeSource: view.feeSource } : {}),
        hasUnexplained:
          operations.some((op) => !op.described)
          || view.operations.some((op) => op.auth.some((entry) => authNodeHasUnexplained(entry.root))),
        operations,
        view,
      };
    },

    async explainSignAuthEntry(preimageXdr: string, signal?: AbortSignal): Promise<SignAuthEntryPrompt> {
      const view = await readAuthPreimage(preimageXdr, {
        networkPassphrase: options.networkPassphrase,
        resolver: resolveWith(signal),
        descriptors: options.descriptors,
        ...(options.maxContracts !== undefined ? { maxContracts: options.maxContracts } : {}),
        ...(signal ? { signal } : {}),
      });
      const rootInv = view.root.invocation;
      const sentence = "kind" in rootInv ? "Create contract" : toSentence(rootInv, pack);
      return {
        kind: "stellar_signAuthEntry",
        authorizer: view.authorizer,
        expirationLedger: view.expirationLedger,
        addressNotSigned: view.addressNotSigned,
        hasUnexplained: authNodeHasUnexplained(view.root),
        sentence,
        view,
      };
    },
  };
}
