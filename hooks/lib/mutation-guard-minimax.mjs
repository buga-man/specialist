#!/usr/bin/env node
/**
 * MiniMax Code PreToolUse hook (matcher "bash") — the *-minimax.mjs bridge to mutation-guard.mjs — blocks agent-run pushes, history rewrites and hook bypasses (opt-in).
 *
 * Normalizes the MiniMax-native payload (lowercase tool names, native tool_input) and
 * delegates to the shared Claude adapter (minimax-kit.mjs): one logic, no second copy.
 */
import { runMinimaxAdapter } from "./minimax-kit.mjs";

runMinimaxAdapter("mutation-guard.mjs");
