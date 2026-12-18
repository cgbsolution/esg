// Node 24 sets import.meta.main; the pinned @types/node (22) does not declare it yet.
interface ImportMeta {
  readonly main: boolean;
}
