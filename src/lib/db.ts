import { Pool, PoolClient, types } from "pg";

// Keep COUNT(*) / INT8 as JS numbers (matching mysql2 behavior)
types.setTypeParser(20, (val: string) => parseInt(val, 10));
// Keep DATE and TIMESTAMP as strings (matching mysql2 dateStrings: true)
types.setTypeParser(1082, (val: string) => val);
types.setTypeParser(1114, (val: string) => val);
types.setTypeParser(1184, (val: string) => val);

export type RowDataPacket = Record<string, any>;
export interface ResultSetHeader {
  affectedRows: number;
  insertId: number;
  rowCount: number;
}

const poolMax = Number(process.env.PG_POOL_MAX ?? 5);

const pgPool = new Pool(
  process.env.DATABASE_URL
    ? {
        connectionString: process.env.DATABASE_URL,
        ssl:
          process.env.POSTGRES_SSL === "true"
            ? { rejectUnauthorized: false }
            : false,
        max: Number.isFinite(poolMax) && poolMax > 0 ? poolMax : 5,
        idleTimeoutMillis: 30000,
        connectionTimeoutMillis: 5000,
      }
    : {
        host:
          process.env.POSTGRES_HOST ??
          process.env.PGHOST ??
          process.env.SERVER_LAN_IP ??
          "127.0.0.1",
        port: Number(process.env.POSTGRES_PORT ?? process.env.PGPORT ?? 5432),
        user: process.env.POSTGRES_USER ?? process.env.PGUSER ?? "fadb",
        password: process.env.POSTGRES_PASSWORD ?? process.env.PGPASSWORD ?? "",
        database: process.env.POSTGRES_DB ?? process.env.PGDATABASE ?? "bro_pos",
        ssl:
          process.env.POSTGRES_SSL === "true"
            ? { rejectUnauthorized: false }
            : false,
        max: Number.isFinite(poolMax) && poolMax > 0 ? poolMax : 5,
        idleTimeoutMillis: 30000,
        connectionTimeoutMillis: 5000,
      }
);

/**
 * Converts MySQL-style `?` parameter placeholders to PostgreSQL `$1, $2, ...`
 * while ignoring `?` inside quoted strings or SQL comments.
 */
function convertPlaceholders(sql: string): string {
  let out = "";
  let paramIndex = 1;
  let inSingleQuote = false;
  let inDoubleQuote = false;
  let inLineComment = false;
  let inBlockComment = false;

  for (let i = 0; i < sql.length; i++) {
    const ch = sql[i];
    const next = sql[i + 1];

    if (inLineComment) {
      out += ch;
      if (ch === "\n") inLineComment = false;
      continue;
    }

    if (inBlockComment) {
      out += ch;
      if (ch === "*" && next === "/") {
        out += next;
        i++;
        inBlockComment = false;
      }
      continue;
    }

    if (inSingleQuote) {
      out += ch;
      if (ch === "\\" && next !== undefined) {
        out += next;
        i++;
      } else if (ch === "'" && next === "'") {
        out += next;
        i++;
      } else if (ch === "'") {
        inSingleQuote = false;
      }
      continue;
    }

    if (inDoubleQuote) {
      out += ch;
      if (ch === '"' && next === '"') {
        out += next;
        i++;
      } else if (ch === '"') {
        inDoubleQuote = false;
      }
      continue;
    }

    if (ch === "-" && next === "-") {
      out += ch + next;
      i++;
      inLineComment = true;
      continue;
    }

    if (ch === "/" && next === "*") {
      out += ch + next;
      i++;
      inBlockComment = true;
      continue;
    }

    if (ch === "'") {
      out += ch;
      inSingleQuote = true;
      continue;
    }

    if (ch === '"') {
      out += ch;
      inDoubleQuote = true;
      continue;
    }

    if (ch === "?") {
      out += `$${paramIndex++}`;
      continue;
    }

    out += ch;
  }

  return out;
}

async function runQuery<T = any>(
  executor: Pool | PoolClient,
  sql: string,
  params?: any[]
): Promise<[T, any[]]> {
  const pgSql = convertPlaceholders(sql);
  const result = await executor.query(pgSql, params);
  const trimmed = sql.trimStart().toUpperCase();
  const isRowQuery =
    result.command === "SELECT" ||
    trimmed.startsWith("SELECT") ||
    trimmed.startsWith("WITH") ||
    /\bRETURNING\b/i.test(sql);

  if (isRowQuery) {
    return [result.rows as unknown as T, result.fields];
  }

  const header: ResultSetHeader = {
    affectedRows: result.rowCount ?? 0,
    rowCount: result.rowCount ?? 0,
    insertId: result.rows?.[0]?.id ?? 0,
  };
  return [header as unknown as T, result.fields];
}

export interface DbConnection {
  query: <T = any>(sql: string, params?: any[]) => Promise<[T, any[]]>;
  execute: <T = any>(sql: string, params?: any[]) => Promise<[T, any[]]>;
  beginTransaction: () => Promise<void>;
  commit: () => Promise<void>;
  rollback: () => Promise<void>;
  release: () => void;
}

const pool = {
  query: <T = any>(sql: string, params?: any[]) =>
    runQuery<T>(pgPool, sql, params),
  execute: <T = any>(sql: string, params?: any[]) =>
    runQuery<T>(pgPool, sql, params),
  getConnection: async (): Promise<DbConnection> => {
    const client = await pgPool.connect();
    return {
      query: <T = any>(sql: string, params?: any[]) =>
        runQuery<T>(client, sql, params),
      execute: <T = any>(sql: string, params?: any[]) =>
        runQuery<T>(client, sql, params),
      beginTransaction: async () => {
        await client.query("BEGIN");
      },
      commit: async () => {
        await client.query("COMMIT");
      },
      rollback: async () => {
        await client.query("ROLLBACK");
      },
      release: () => {
        client.release();
      },
    };
  },
  end: () => pgPool.end(),
};

export default pool;
