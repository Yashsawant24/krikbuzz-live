export interface Db {
  query(sql: string, params?: unknown[]): Promise<{ rows: any[] }>;
}
