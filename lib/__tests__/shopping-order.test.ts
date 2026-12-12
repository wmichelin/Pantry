import { expect, it } from "bun:test";
import { catalogOrder } from "../shopping-order";

const milk = { listKey: "recipe:milk", metadataId: "milk", category: "dairy", sortOrder: 30 };
const manual = { ...milk, listKey: "manual:123", sortOrder: 10 };
const tea = { listKey: "manual:456", metadataId: "tea", category: "drinks", sortOrder: 20 };

it("writes a shared catalog id once and keeps the recipe position in either order", () => {
  expect(catalogOrder([milk, manual])).toEqual([milk]);
  expect(catalogOrder([manual, milk])).toEqual([milk]);
});

it("keeps manual-only catalog entries and ignores missing metadata", () => {
  expect(catalogOrder([manual, tea, { ...milk, metadataId: "" }])).toEqual([manual, tea]);
});
