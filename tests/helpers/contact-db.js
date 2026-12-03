import assert from 'node:assert/strict';

export function contactDatabase(workspace) {
  const rows = [];
  const timestamp = '2026-12-03T16:00:00.000Z';
  const db = {
    async query(sql, args) {
      if (sql === 'SELECT COUNT(*) AS count FROM contact_messages WHERE handled=FALSE')
        return [[{ count: rows.filter((row) => !row.handled).length }]];
      if (!sql.includes('FROM contact_messages')) return workspace?.query(sql, args);
      assert.match(sql, /FROM contact_messages ORDER BY created_at DESC,id DESC$/);
      return [rows.map((row) => ({ ...row }))];
    },
    async execute(sql, args) {
      if (sql.startsWith('INSERT INTO contact_messages')) {
        const [
          name,
          email,
          topic,
          message,
          user_id = null,
          page = null,
          app_build = null,
          lang = null,
        ] = args;
        const id = rows.length + 1;
        rows.unshift({
          id,
          name,
          email,
          topic,
          message,
          user_id,
          page,
          app_build,
          lang,
          created_at: timestamp,
          handled: false,
          received_at: null,
          reply: null,
          replied_at: null,
        });
        return [{ insertId: id }];
      }
      if (sql.startsWith('UPDATE contact_messages')) {
        const row = rows.find(({ id }) => id === Number(args.at(-1)));
        if (!row) return [{ affectedRows: 0 }];
        let i = 0;
        if (sql.includes('handled=?')) row.handled = args[i++];
        if (sql.includes('received_at=COALESCE')) row.received_at ??= timestamp;
        if (sql.includes('reply=?')) {
          row.reply = args[i];
          row.replied_at = timestamp;
        }
        return [{ affectedRows: 1 }];
      }
      assert.match(sql, /FROM contact_messages WHERE user_id=\? ORDER BY created_at DESC,id DESC$/);
      return [
        rows
          .filter((row) => row.user_id === args[0])
          .map(({ id, created_at, topic, message, received_at, reply, replied_at }) => ({
            id,
            created_at,
            topic,
            message,
            received_at,
            reply,
            replied_at,
          })),
      ];
    },
  };
  return { db, rows };
}
