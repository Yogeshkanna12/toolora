import { gemini } from "./providers/gemini";
import type { Provider } from "./providers/shared";

/** The AI provider in use. Only one, and never a silent switch: visitors are told by name who receives their text. */
export const provider: Provider = gemini;
