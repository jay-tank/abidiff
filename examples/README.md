# Examples

Try abidiff on the bundled fixtures:

```bash
# a breaking upgrade (removed fn, changed return, payable->nonpayable, event indexed change)
abidiff ../test/fixtures/old.json ../test/fixtures/new.json

# identical ABIs — no changes
abidiff ../test/fixtures/old.json ../test/fixtures/old.json

# a Hardhat/Foundry artifact ({ "abi": [...] }) works too
abidiff ../test/fixtures/artifact_old.json ../test/fixtures/old.json

# machine-readable
abidiff ../test/fixtures/old.json ../test/fixtures/new.json --json
```
