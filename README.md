# tabi-cat
Survey your chess opening repertoire: explore positions, quiz yourself on them, and find where your preparation ends

Only the import library in `src/core/` exists so far. See [PLAN.md](PLAN.md).

## Develop

Requires Node.js 24.

```bash
npm install
npm run dev
npm test
npm run build
```

## Import your PGNs

Put them in these folders, which Git ignores:

```
local/repertoire-white/
local/repertoire-black/
local/games/
```

```bash
npm run import:local               # counts
npm run import:local -- --issues   # each problem
```

## License

[GPL-3.0](LICENSE) or later
