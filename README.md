# tabi-cat

Survey your chess opening repertoire: explore positions, quiz yourself on them, and find where your
preparation ends

The explorer works; quizzes are next. See [PLAN.md](PLAN.md).

## Develop

Requires Node.js 22 or 24.

```bash
npm install
npm run dev
npm test
npm run lint
npm run format
npm run build
```

## Use

Run `npm run dev` and open the address it prints. Under **Files**, create a repertoire and add its
PGN files, then add example games. Everything stays in your browser; keep the original PGNs as your
backup.

The frontier lists where preparation stops:

- **Holes:** the opponent moved and you have no reply
- **Ends:** your last prepared move
- **Missing:** opponent moves from the example games that you have not covered

## Check PGNs from the command line

Put them in these folders, which Git ignores:

```text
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
