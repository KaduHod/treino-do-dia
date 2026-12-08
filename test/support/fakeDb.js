/**
 * Duplos de banco para os testes da Fase 5A.1.
 *
 * Nenhuma conexão real é aberta: os serviços recebem `withTransaction`,
 * `queryRunner` e `userId` injetados. O `resolver` recebe (sql, params) e deve
 * devolver `[rows, fields]` (mesmo formato do mysql2).
 */
export function rowsResult(...items) {
  return [items, []];
}

export function headerResult(insertId, affectedRows = 1) {
  return [{ insertId, affectedRows }, []];
}

export function createFakeDb(resolver) {
  const calls = [];
  const execute = async (sql, params = []) => {
    const statement = String(sql);
    const values = params ?? [];
    calls.push({ sql: statement, params: values });
    return resolver(statement, values);
  };

  const connection = { execute, query: execute };

  return {
    connection,
    calls,
    withTransaction: async (task) => task(connection),
    queryRunner: () => connection,
  };
}
