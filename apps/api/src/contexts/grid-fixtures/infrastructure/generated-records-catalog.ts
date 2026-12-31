import type { GeneratedRecord } from "@repo/contracts";

import { defineGridCatalog, type GridCatalog } from "../../../platform/grid/grid-catalog.js";

/**
 * The fields of the generated records a grid may use. Every one can be filtered; only those that follow the index can
 * be sorted, because a million records are never sorted, only read forwards or backwards (answer 34).
 */
export const GENERATED_RECORDS_CATALOG: GridCatalog<GeneratedRecord> = defineGridCatalog<GeneratedRecord>(
  [
    { name: "id", kind: "text", nullable: false, sortable: true, read: (record: GeneratedRecord): string => record.id },
    { name: "index", kind: "number", nullable: false, sortable: true, read: (record: GeneratedRecord): number => record.index },
    { name: "name", kind: "text", nullable: false, sortable: false, read: (record: GeneratedRecord): string => record.name },
    { name: "region", kind: "text", nullable: false, sortable: false, read: (record: GeneratedRecord): string => record.region },
    { name: "status", kind: "text", nullable: false, sortable: false, read: (record: GeneratedRecord): string => record.status },
    {
      name: "amount",
      kind: "number",
      nullable: false,
      sortable: false,
      read: (record: GeneratedRecord): number => record.amount,
    },
    {
      name: "quantity",
      kind: "number",
      nullable: false,
      sortable: false,
      read: (record: GeneratedRecord): number => record.quantity,
    },
    {
      name: "score",
      kind: "number",
      nullable: true,
      sortable: false,
      read: (record: GeneratedRecord): number | null => record.score,
    },
    {
      name: "active",
      kind: "boolean",
      nullable: false,
      sortable: false,
      read: (record: GeneratedRecord): boolean => record.active,
    },
    {
      name: "createdAt",
      kind: "instant",
      nullable: false,
      sortable: true,
      read: (record: GeneratedRecord): number => record.createdAt,
    },
  ],
  { search: ["name"], id: "id" },
);
