export type Entry = string | EntryNode;

export type TableCell = Entry | number;

export interface EntryNode {
  type: string;
  name?: string;
  entries?: Entry[];
  entry?: Entry;
  items?: Entry[];

  caption?: string;
  colLabels?: string[];

  rows?: (TableCell[] | EntryNode)[];

  [key: string]: unknown;
}
