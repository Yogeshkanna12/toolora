"use client";

import { useEffect, useState } from "react";
import { AiEngine } from "./engine";

/** One engine per open tool. Its models stay loaded for the next file, and go when the visitor leaves. */
export function useEngine(): AiEngine {
  const [engine] = useState(() => new AiEngine());
  useEffect(() => () => engine.release(), [engine]);
  return engine;
}
