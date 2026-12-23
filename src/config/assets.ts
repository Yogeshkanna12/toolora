import files from "./asset-files.json";

/**
 * Where the large files are: AI models, the AI runtime and the proofreader.
 * Empty means this site itself. `scripts/copy-assets.mjs` follows the same setting.
 */
export const assetHost = (process.env.NEXT_PUBLIC_ASSET_BASE_URL ?? "").trim().replace(/\/+$/, "");

export interface AssetFile {
  path: string;
  bytes: number;
  sha256: string;
}

export const assetFiles: Record<keyof typeof files, AssetFile> = files;

export const assetUrl = (path: string) => `${assetHost}/${path}`;
