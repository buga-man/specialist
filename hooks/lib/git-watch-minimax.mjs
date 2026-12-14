#!/usr/bin/env node
/**
 * MiniMax Code PostToolUse hook (matcher "bash") — the *-minimax.mjs bridge to git-watch.mjs — stale derived-artifact signals after tree-changing git operations.
 *
 * Normalizes the MiniMax-native payload (lowercase tool names, native tool_input) and
 * delegates to the shared Claude adapter (minimax-kit.mjs): one logic, no second copy.
 */
import { runMinimaxAdapter } from "./minimax-kit.mjs";

runMinimaxAdapter("git-watch.mjs");
