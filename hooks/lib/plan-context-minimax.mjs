#!/usr/bin/env node
/**
 * MiniMax Code SessionStart hook — the *-minimax.mjs bridge to plan-context.mjs — orientation context printed to stdout.
 *
 * Normalizes the MiniMax-native payload (lowercase tool names, native tool_input) and
 * delegates to the shared Claude adapter (minimax-kit.mjs): one logic, no second copy.
 */
import { runMinimaxAdapter } from "./minimax-kit.mjs";

runMinimaxAdapter("plan-context.mjs");
