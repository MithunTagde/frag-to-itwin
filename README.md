# frag-to-itwin

Convert a `.frag` model into an iTwin snapshot `.bim` and open it in the local desktop viewer.

## Requirements

- Node.js 18+
- Windows PowerShell users: use `npm.cmd` and `npx.cmd` if script execution policy blocks `npm`/`npx`.

## Project files

| File | Purpose |
|---|---|
| `package.json` | Dependencies and npm scripts (`start`, `verify`, `viewer`) |
| `tsconfig.json` | TypeScript config for the converter — sets CommonJS modules so `ts-node` works correctly |
| `src/index.ts` | CLI entrypoint |
| `src/fragLoader.ts` | Reads `.frag` and extracts mesh / material / category / GUID data |
| `src/connector.ts` | Authors a dynamic ECSchema, then creates the `.bim` snapshot and inserts typed elements + aspects |
| `scripts/verify.ts` | Reads the produced `.bim` back with ECSQL to confirm the conversion |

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

## Data model (dynamic schema)

The converter authors a **dynamic ECSchema** named `FragDynamic` at runtime and imports it into the `.bim`:

- One typed `bis:PhysicalElement` subclass per FRAG/IFC category (e.g. `FragDynamic:IFCWALL`, `FragDynamic:IFCDOOR`). Each mesh is inserted as its typed class instead of a generic one.
- A `FragSourceAspect` (a `bis:ElementUniqueAspect`) attached to every element, carrying source provenance/metadata: `Category`, `SampleId`, `SourceId`, `MaterialName`.

This preserves the source object types and metadata so the result can be queried by class (see below), rather than collapsing everything into one generic class.

## Verify

Read the produced `.bim` back with ECSQL to confirm element counts per dynamic class and the attached aspects:

```powershell
npm.cmd run verify -- output/school_arq.bim
```

Or call the script directly:

```powershell
npx.cmd ts-node scripts/verify.ts output/school_arq.bim
```

The path argument is optional and defaults to `output/school_arq.bim`. Example output:

```text
Elements per dynamic class:
  FragDynamic:IFCMEMBER: 3308
  FragDynamic:IFCBEAM: 1257
  ...
FragSourceAspect rows: 8960
Sample aspects:
  {"Category":"IFCFURNISHINGELEMENT","SampleId":1524091,"MaterialName":"rgba(223,191,133,255)"}
```

## Viewer

```powershell
npm.cmd run viewer
```

The `viewer` script opens the desktop viewer configured to load `school_arq.bim`.
