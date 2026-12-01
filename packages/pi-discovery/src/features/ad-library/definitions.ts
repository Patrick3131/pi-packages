import { Type, type Static } from "typebox";
import { batchItemsSchema } from "./batch-input.js";
import { batchReceiptSchema } from "./batch-receipt.js";
import { adLibrarySearchDefinition } from "./unified.js";

const closed = { additionalProperties: false };
const { batch_id: receipt, expires_at, rows, counts } = batchReceiptSchema.properties;
const search = adLibrarySearchDefinition.parameters.properties;

// Pi model providers expect a top-level object. The executor enforces the three
// exclusive forms: an individual search, an items array, or a receipt alone.
const parameters = Type.Object({
  ...search,
  platform: Type.Optional(search.platform),
  items: Type.Optional(batchItemsSchema),
  receipt: Type.Optional({ ...receipt, description: "Pass the receipt alone to read a submitted batch." }),
}, closed);
export type AdLibraryToolParams = Static<typeof parameters>;

export const adLibraryDefinition = {
  ...adLibrarySearchDefinition,
  description: "Search the Meta, LinkedIn and Google ad libraries. Use items for a batch of first-page lookups, receipt to read batch results, or platform for an individual search, pagination or a LinkedIn ad detail.",
  promptGuidelines: [
    "After submitting items, read the returned receipt. If submission is unconfirmed, Pi checks the original submission again on the next turn. Starting a new batch can repeat searches.",
    "Report verified zeros only for the corresponding selector and filters. Label unsubmitted comparisons as not queried, and report sample findings against the number inspected.",
  ],
  parameters,
  outputSchema: Type.Union([
    adLibrarySearchDefinition.outputSchema,
    Type.Object({ status: Type.Literal("accepted"), receipt, expires_at }, closed),
    Type.Object({ status: Type.Enum(["in_progress", "complete"]), receipt, expires_at, rows, counts }, closed),
    Type.Object({ status: Type.Literal("error"), error: Type.Object({ code: Type.String() }, closed) }, closed),
  ]),
};
