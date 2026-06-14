# frag-to-itwin

Convert a `.frag` model into an iTwin snapshot `.bim` and open it in the local desktop viewer.

## Requirements

- Node.js 18+
- Windows PowerShell users: use `npm.cmd` and `npx.cmd` if script execution policy blocks `npm`/`npx`.

## Project files

| File | Purpose |
|---|---|
| `package.json` | Dependencies and npm scripts (`start`, `viewer`) |
| `tsconfig.json` | TypeScript config for the converter — sets CommonJS modules so `ts-node` works correctly |
| `src/index.ts` | CLI entrypoint |
| `src/fragLoader.ts` | Reads `.frag` and extracts mesh / material data |
| `src/connector.ts` | Creates the `.bim` snapshot and inserts geometry |

## Install

Install the converter dependencies (repo root):

```powershell
npm.cmd install
```

If you also want to use the viewer, install its dependencies too:

```powershell
npm.cmd --prefix desktop-viewer install
```

## Convert FRAG -> BIM

```powershell
npx.cmd ts-node src/index.ts [input.frag] [output.bim] [--force]
```

### Parameters

- `input.frag` (optional): path to input FRAG file.
  - default: `examples/school_arq.frag`
- `output.bim` (optional): path to output BIM snapshot.
  - default: `school_arq.bim`
- `--force` or `-f` (optional): overwrite existing output without prompt.

### Overwrite behavior

If the output file already exists:

- without `--force`: the converter prompts:
  - `Delete and continue? (y/N)`
- with `--force`: it deletes the existing output and related sidecar files automatically.

In non-interactive runs (CI, piped terminals), use `--force` to overwrite existing output.

Related sidecars include generated files/folders like:

- `<output>.bim-wal`
- `<output>.bim-shm`
- `<output>.bim-hierarchies*`
- `<output>.bim.Tiles`

## Axis mapping

The converter defaults to `FRAG_UP_AXIS=Y` and remaps to iTwin Z-up.

Set `FRAG_UP_AXIS=Z` to disable the Y-up conversion:

```powershell
$env:FRAG_UP_AXIS="Z"
npx.cmd ts-node src/index.ts examples/school_arq.frag school_arq.bim --force
```

## Viewer

```powershell
npm.cmd run viewer
```

The `viewer` script opens the desktop viewer configured to load `school_arq.bim`.
