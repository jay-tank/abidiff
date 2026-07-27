# Using abidiff

Compare two ABIs and get a breaking-change report plus a semver recommendation.

```bash
abidiff old.json new.json          # human report
abidiff old.json new.json --json   # machine-readable
```

Inputs may be a **raw ABI array** or a **Hardhat/Foundry artifact** (an object with an
`abi` array), so you can point it straight at compiled output.

## What it classifies

| Change | Result |
| :--- | :--- |
| function / event / error removed | **breaking** |
| function return type changed | **breaking** |
| function `payable` → `nonpayable` | **breaking** |
| event `indexed` layout changed | **breaking** (log decoding) |
| function / event / error added | addition (minor) |
| other `stateMutability` change | note |

The suggested bump is `major` if there's any breaking change, `minor` if only additions,
`none` otherwise.

## Flags

- `--json` — emit `{ breaking, additions, notes, bump }`
- `--no-color`, `--version`, `-h/--help`

## Exit codes

- `0` — no breaking changes
- `1` — breaking change(s) found
- `2` — usage / parse error

## In CI (gate a release)

```yaml
- run: npx abidiff artifacts/prev/Token.json artifacts/Token.json
```

Fetch the previous ABI however you like (a git ref, a published package, a saved
artifact), then diff against the freshly built one. A `major` bump failing CI is your
signal to bump the version and warn consumers.
