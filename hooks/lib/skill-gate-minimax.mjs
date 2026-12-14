#!/usr/bin/env node
/**
 * MiniMax Code PreToolUse hook (matcher "skill") — the *-minimax.mjs bridge to skill-gate.mjs — the native skill tool carries `name`, normalized to `skill`.
 *
 * Normalizes the MiniMax-native payload (lowercase tool names, native tool_input) and
 * delegates to the shared Claude adapter (minimax-kit.mjs): one logic, no second copy.
 */
import { runMinimaxAdapter } from "./minimax-kit.mjs";

runMinimaxAdapter("skill-gate.mjs");
