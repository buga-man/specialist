#!/usr/bin/env node
/**
 * MiniMax Code Stop hook — the *-minimax.mjs bridge to kb-gate.mjs — blocks the end of the turn on a stale documentation index (exit 2 = continue).
 *
 * Normalizes the MiniMax-native payload (lowercase tool names, native tool_input) and
 * delegates to the shared Claude adapter (minimax-kit.mjs): one logic, no second copy.
 */
import { runMinimaxAdapter } from "./minimax-kit.mjs";

runMinimaxAdapter("kb-gate.mjs");
