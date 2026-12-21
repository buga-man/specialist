#!/usr/bin/env node
/**
 * MiniMax Code PreToolUse hook (matcher "bash") — the *-minimax.mjs bridge to secrets-guard.mjs — blocks secrets at the git boundary.
 *
 * Normalizes the MiniMax-native payload (lowercase tool names, native tool_input) and
 * delegates to the shared Claude adapter (minimax-kit.mjs): one logic, no second copy.
 */
import { runMinimaxAdapter } from "./minimax-kit.mjs";

runMinimaxAdapter("secrets-guard.mjs");
