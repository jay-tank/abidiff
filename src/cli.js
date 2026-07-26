#!/usr/bin/env node
// abidiff CLI — compare two contract ABIs and report breaking changes + a semver bump.

import { readFileSync } from "node:fs";
import { diffAbi, extractAbi } from "./core.js";

const VERSION = "0.1.0";

function main(argv) {
  const args = argv.slice(2);
  let json = false;
  let color = true;
  const files = [];

  for (const a of args) {
    if (a === "-h" || a === "--help") return help(), 0;
    if (a === "--version") return console.log(`abidiff ${VERSION}`), 0;
    if (a === "--json") { json = true; continue; }
    if (a === "--no-color") { color = false; continue; }
    if (a.startsWith("-")) { console.error(`error: unknown flag ${a}`); return 2; }
    files.push(a);
  }

  if (files.length !== 2) {
    console.error("usage: abidiff <old-abi.json> <new-abi.json> [--json] [--no-color]");
    return 2;
  }

  let oldAbi, newAbi;
  try {
    oldAbi = extractAbi(JSON.parse(readFileSync(files[0], "utf8")));
    newAbi = extractAbi(JSON.parse(readFileSync(files[1], "utf8")));
  } catch (e) {
    console.error(`error: ${e.message}`);
    return 2;
  }

  const result = diffAbi(oldAbi, newAbi);
  if (json) {
    console.log(JSON.stringify(result, null, 2));
  } else {
    process.stdout.write(render(result, color));
  }
  return result.breaking.length ? 1 : 0;
}

function render(result, color) {
  const paint = (s, c) => (color ? `\x1b[${c}m${s}\x1b[0m` : s);
  const { breaking, additions, notes, bump } = result;
  let out = "";

  if (!breaking.length && !additions.length && !notes.length) {
    return `\n${paint("✓", "32")} No interface changes.\n\n`;
  }

  const group = (title, code, items) => {
    if (!items.length) return;
    out += `\n${paint("●", code)} ${items.length} ${title}:\n`;
    for (const f of items) {
      out += `  ${paint(f.kind, code)} ${paint(f.signature, "1")}\n      ${f.message}\n`;
    }
  };

  group("breaking change(s)", "31", breaking);
  group("addition(s)", "32", additions);
  group("note(s)", "33", notes);

  const bumpColor = bump === "major" ? "31;1" : bump === "minor" ? "32" : "90";
  out += `\nsuggested semver bump: ${paint(bump.toUpperCase(), bumpColor)}`;
  out += `  (${breaking.length} breaking · ${additions.length} added)\n\n`;
  return out;
}

function help() {
  console.log(`abidiff ${VERSION}
Compare two contract ABIs and report breaking changes + a semver bump.

USAGE:
    abidiff <old-abi.json> <new-abi.json> [FLAGS]

Accepts a raw ABI array or a Hardhat/Foundry artifact ({ "abi": [...] }).

FLAGS:
    --json        Machine-readable output
    --no-color    Disable colored output
    --version     Print version
    -h, --help    Show this help

EXIT CODES:
    0  no breaking changes
    1  breaking change(s) found
    2  usage / parse error

CHANGES: removed/changed functions, events, or errors are BREAKING; new ones are
additions. Return-type, payable→nonpayable, and event indexed-layout changes are breaking.`);
}

process.exit(main(process.argv));
