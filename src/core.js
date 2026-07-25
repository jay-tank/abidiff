// Core ABI diffing — pure, dependency-free, and unit-testable.
//
// Given two contract ABIs, classify every interface change as BREAKING
// (would break existing callers / log decoders) or an ADDITION (backward
// compatible), and recommend a semver bump.

/** Render a param's canonical Solidity type, expanding tuples recursively. */
export function typeString(param) {
  const t = param.type || "";
  if (t.startsWith("tuple")) {
    const inner = "(" + (param.components || []).map(typeString).join(",") + ")";
    return inner + t.slice("tuple".length); // preserve [] / [n] suffix
  }
  return t;
}

/** Canonical signature: name(type1,type2,...). */
export function signature(item) {
  return `${item.name}(${(item.inputs || []).map(typeString).join(",")})`;
}

function outputsString(item) {
  return (item.outputs || []).map(typeString).join(",");
}

/** Accept a raw ABI array or a Hardhat/Foundry artifact object with `.abi`. */
export function extractAbi(parsed) {
  if (Array.isArray(parsed)) return parsed;
  if (parsed && Array.isArray(parsed.abi)) return parsed.abi;
  throw new Error("not an ABI: expected a JSON array or an object with an `abi` array");
}

const KINDS = ["function", "event", "error"];

function indexBy(abi, kind) {
  const map = new Map();
  for (const item of abi) {
    if (item.type === kind && item.name) map.set(signature(item), item);
  }
  return map;
}

/**
 * Diff two ABIs. Returns { breaking:[], additions:[], notes:[], bump }.
 * Each entry: { kind, signature, message }.
 */
export function diffAbi(oldAbi, newAbi) {
  const breaking = [];
  const additions = [];
  const notes = [];

  for (const kind of KINDS) {
    const before = indexBy(oldAbi, kind);
    const after = indexBy(newAbi, kind);

    // removed
    for (const [sig, item] of before) {
      if (!after.has(sig)) {
        breaking.push({ kind, signature: sig, message: `${kind} removed` });
      }
    }
    // added
    for (const [sig] of after) {
      if (!before.has(sig)) {
        additions.push({ kind, signature: sig, message: `${kind} added` });
      }
    }
    // changed (same signature, different shape/behavior)
    for (const [sig, oldItem] of before) {
      const newItem = after.get(sig);
      if (!newItem) continue;

      if (kind === "function") {
        if (outputsString(oldItem) !== outputsString(newItem)) {
          breaking.push({
            kind, signature: sig,
            message: `return type changed (${outputsString(oldItem) || "void"} -> ${outputsString(newItem) || "void"})`,
          });
        }
        const om = oldItem.stateMutability, nm = newItem.stateMutability;
        if (om && nm && om !== nm) {
          const restrictive = om === "payable" && nm !== "payable";
          (restrictive ? breaking : notes).push({
            kind, signature: sig,
            message: `stateMutability changed (${om} -> ${nm})`,
          });
        }
      }

      if (kind === "event") {
        const oi = (oldItem.inputs || []).map((i) => !!i.indexed).join(",");
        const ni = (newItem.inputs || []).map((i) => !!i.indexed).join(",");
        if (oi !== ni) {
          breaking.push({
            kind, signature: sig,
            message: "event `indexed` layout changed — log decoding will break",
          });
        }
      }
    }
  }

  const bump = breaking.length ? "major" : additions.length ? "minor" : "none";
  return { breaking, additions, notes, bump };
}
