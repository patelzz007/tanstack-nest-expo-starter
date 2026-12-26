import { z } from 'zod';

/** The registries that `components.json` installs from, in the order that wins a shared file. */
export const RegistryNameSchema = z.enum(['reui', 'shadcn', 'svgl']);
export type RegistryName = z.infer<typeof RegistryNameSchema>;

/**
 * One file of a registry item. Parsing drops every other key, so a downloaded item can never ask
 * the shadcn CLI to install packages, edit CSS or set environment variables.
 */
export const ItemFileSchema = z.object({
  path: z.string(),
  type: z.string(),
  target: z.string().optional(),
  content: z.string().optional(),
});
export type ItemFile = z.infer<typeof ItemFileSchema>;

export const ItemSchema = z.object({
  name: z.string(),
  type: z.string(),
  files: z.array(ItemFileSchema).default([]),
});
export type Item = z.infer<typeof ItemSchema>;

export const IndexSchema = z.object({ items: z.array(ItemSchema) });

/** Which registry item each vendored file came from. Keys are relative to `packages/ui/src`. */
export const ManifestSchema = z.record(
  z.string(),
  z.object({ registry: RegistryNameSchema, item: z.string() }),
);
export type Manifest = z.infer<typeof ManifestSchema>;
export type Source = Manifest[string];

export const ComponentsSchema = z.looseObject({
  style: z.string(),
  aliases: z.record(z.string(), z.string()),
  registries: z.object({ '@reui': z.string(), '@svgl': z.string() }),
});
export type Components = z.infer<typeof ComponentsSchema>;
