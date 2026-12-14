#!/usr/bin/env node
/**
 * MiniMax Code PreToolUse hook (matcher "edit|write") — the *-minimax.mjs bridge to config-guard.mjs — the native write input carries `path`, normalized to an absolute `file_path`.
 *
 * Normalizes the MiniMax-native payload (lowercase tool names, native tool_input) and
 * delegates to the shared Claude adapter (minimax-kit.mjs): one logic, no second copy.
 */
import { runMinimaxAdapter } from "./minimax-kit.mjs";

runMinimaxAdapter("config-guard.mjs");
