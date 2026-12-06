/** Another language's dictionary for an area: the same keys as English, each a string. */
export type Dict<T> = { [K in keyof T]: string };
