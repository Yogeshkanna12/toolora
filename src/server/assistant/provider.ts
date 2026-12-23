import { cloudflare, cloudflareFiles } from "./providers/cloudflare";
import type { FileProvider, Provider } from "./providers/shared";

/** The AI provider in use. Only one, and never a silent switch: visitors are told by name who receives their text. */
export const provider: Provider = cloudflare;
/** Receives pictures and recordings, after a question of its own. */
export const fileProvider: FileProvider = cloudflareFiles;
