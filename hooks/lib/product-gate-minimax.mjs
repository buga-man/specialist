#!/usr/bin/env node
/**
 * MiniMax Code Stop hook (never blocks) — the *-minimax.mjs bridge to product-gate.mjs — the product-layer stamp and advisory.
 *
 * Normalizes the MiniMax-native payload (lowercase tool names, native tool_input) and
 * delegates to the shared Claude adapter (minimax-kit.mjs): one logic, no second copy.
 */
import { runMinimaxAdapter } from "./minimax-kit.mjs";

runMinimaxAdapter("product-gate.mjs");
