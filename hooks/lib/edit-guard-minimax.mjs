#!/usr/bin/env node
/**
 * MiniMax Code PostToolUse hook (matcher "edit|write") — the *-minimax.mjs bridge to edit-guard.mjs — boundary notes, formatter, linter, opt-in semgrep (bounded by the host's 10 s handler cap).
 *
 * Normalizes the MiniMax-native payload (lowercase tool names, native tool_input) and
 * delegates to the shared Claude adapter (minimax-kit.mjs): one logic, no second copy.
 */
import { runMinimaxAdapter } from "./minimax-kit.mjs";

runMinimaxAdapter("edit-guard.mjs");
