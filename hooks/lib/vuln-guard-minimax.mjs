#!/usr/bin/env node
/**
 * MiniMax Code PreToolUse hook (matcher "bash") — the *-minimax.mjs bridge to vuln-guard.mjs — semgrep at the commit boundary (bounded by the host's 10 s handler cap).
 *
 * Normalizes the MiniMax-native payload (lowercase tool names, native tool_input) and
 * delegates to the shared Claude adapter (minimax-kit.mjs): one logic, no second copy.
 */
import { runMinimaxAdapter } from "./minimax-kit.mjs";

runMinimaxAdapter("vuln-guard.mjs");
