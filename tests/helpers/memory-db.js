import { entriesWithSplitsSQL } from '../../server/src/database/receipt-splits.js';

// SQL-shaped test double. No live MySQL service is required for HTTP authorization tests.
export function memoryDatabase(records, users, queries = []) {
  for (const table of [
    'tasks',
    'entries',
    'entry_splits',
    'items',
    'budgets',
    'subscriptions',
    'subtasks',
    'goals',
    'goal_moves',
    'day_plans',
    'inbox',
  ])
    records[table] ??= [];
  let tail = Promise.resolve();
  async function query(sql, args = []) {
    queries.push({ sql, args });
    if (sql.includes('FROM mail_usage')) return [[]];
    if (sql.startsWith('SELECT COUNT(*) AS pending FROM users WHERE email_verified=0')) {
      return [
        [
          {
            pending: users.filter(
              (user) =>
                !user.email_verified && (user.verification_pending || !user.verification_sent_at)
            ).length,
          },
        ],
      ];
    }
    if (sql.startsWith('INSERT INTO companion_report_feedback ')) {
      const [reportId, userId, vote] = args;
      records.reportFeedback ??= new Map();
      records.reportFeedback.set(userId + ':' + reportId, vote);
      return [{ affectedRows: 1 }];
    }
    if (sql === 'DELETE FROM tasks WHERE id=? AND user_id=?') {
      const [id, userId] = args;
      const index = records.tasks.findIndex((row) => row.id === id && row.user_id === userId);
      if (index < 0) return [{ affectedRows: 0 }];
      records.tasks.splice(index, 1);
      records.subtasks = records.subtasks.filter((row) => row.task_id !== id);
      return [{ affectedRows: 1 }];
    }
    if (sql === 'DELETE FROM reminder_log WHERE reminder_key LIKE ?') {
      const prefix = args[0].slice(0, -1);
      records.reminder_log = (records.reminder_log || []).filter(
        (row) => !row.reminder_key.startsWith(prefix)
      );
      return [{ affectedRows: 1 }];
    }
    if (sql === 'UPDATE tasks SET previous_task_id=NULL WHERE previous_task_id=? AND user_id=?') {
      for (const row of records.tasks)
        if (row.previous_task_id === args[0] && row.user_id === args[1])
          row.previous_task_id = null;
      return [{ affectedRows: 1 }];
    }
    if (sql === 'UPDATE inbox SET task_id=NULL WHERE task_id=? AND user_id=?') {
      for (const row of records.inbox)
        if (row.task_id === args[0] && row.user_id === args[1]) row.task_id = null;
      return [{ affectedRows: 1 }];
    }
    if (sql === 'UPDATE day_plans SET top_ids=? WHERE id=? AND user_id=?') {
      const row = records.day_plans.find((item) => item.id === args[1] && item.user_id === args[2]);
      if (row) row.top_ids = args[0];
      return [{ affectedRows: row ? 1 : 0 }];
    }
    if (sql === entriesWithSplitsSQL)
      return [
        records.entries
          .filter((entry) => entry.user_id === args[0])
          .map((entry) => ({
            ...entry,
            receipt_lines: records.entry_splits.filter((split) => split.entry_id === entry.id),
          }))
          .reverse(),
      ];
    if (sql === 'INSERT INTO entry_splits (entry_id,line_number,title,amount,category) VALUES ?') {
      for (const [entry_id, line_number, title, amount, category] of args[0])
        records.entry_splits.push({ entry_id, line_number, title, amount, category });
      return [{ affectedRows: args[0].length }];
    }
    if (sql === 'SELECT line_number FROM entry_splits WHERE entry_id=? AND line_number IN (?)') {
      return [
        records.entry_splits.filter(
          (row) => row.entry_id === args[0] && args[1].includes(row.line_number)
        ),
      ];
    }
    if (sql === 'UPDATE entry_splits SET title=?,category=? WHERE entry_id=? AND line_number=?') {
      const row = records.entry_splits.find(
        (item) => item.entry_id === args[2] && item.line_number === args[3]
      );
      if (row) Object.assign(row, { title: args[0], category: args[1] });
      return [{ affectedRows: row ? 1 : 0 }];
    }
    let match = sql.match(/^SELECT \* FROM (\w+) WHERE user_id=\?(?: ORDER BY id DESC)?$/);
    if (match) return [records[match[1]].filter((r) => r.user_id === args[0])];
    if (
      sql ===
      'SELECT name,reminder_email AS email,quiet_start,quiet_end,current_rate,last_currency,custom_currencies,home_currency,report_emails FROM users WHERE id=?'
    ) {
      const user = users.find((u) => u.id === args[0]);
      return [[{ ...user, email: user?.reminder_email || '' }]];
    }
    if (
      sql ===
      'SELECT current_rate,last_currency,custom_currencies,home_currency FROM users WHERE id=?'
    )
      return [
        users
          .filter((u) => u.id === args[0])
          .map((u) => ({
            current_rate: u.current_rate,
            last_currency: u.last_currency || 'USD',
            custom_currencies: u.custom_currencies,
            home_currency: u.home_currency || 'USD',
          })),
      ];
    if (
      /^UPDATE users SET (last_currency|current_rate|custom_currencies|home_currency)=\? WHERE id=\?$/.test(
        sql
      )
    ) {
      const u = users.find((u) => u.id === args[1]);
      u[sql.match(/SET (\w+)=/)[1]] = args[0];
      return [{ affectedRows: 1 }];
    }
    if (sql === 'SELECT id FROM users WHERE id=? FOR UPDATE')
      return [users.filter((u) => u.id === args[0]).map((u) => ({ id: u.id }))];
    const offline = sql.match(
      /^SELECT id FROM (entries|tasks|inbox) WHERE user_id=\? AND offline_sync_id=\?$/
    );
    if (offline)
      return [
        records[offline[1]]
          .filter((record) => record.user_id === args[0] && record.offline_sync_id === args[1])
          .map(({ id }) => ({ id })),
      ];
    match = sql.match(
      /^SELECT \* FROM (tasks|goals|inbox|subscriptions) WHERE id=\? AND user_id=\? FOR UPDATE$/
    );
    if (match)
      return [records[match[1]].filter((r) => r.id === Number(args[0]) && r.user_id === args[1])];
    if (sql === 'SELECT * FROM subtasks WHERE task_id=? AND user_id=?')
      return [records.subtasks.filter((r) => r.task_id === args[0] && r.user_id === args[1])];
    if (sql === 'SELECT id FROM tasks WHERE previous_task_id=? AND user_id=?')
      return [
        records.tasks
          .filter((r) => r.previous_task_id === args[0] && r.user_id === args[1])
          .map((r) => ({ id: r.id })),
      ];
    match = sql.match(
      /^INSERT INTO (tasks|subtasks|goals|goal_moves|entries|day_plans|inbox|items) SET \?$/
    );
    if (match) {
      const table = records[match[1]],
        id = Math.max(0, ...table.map((r) => r.id)) + 1;
      table.push({ ...args, id });
      return [{ insertId: id }];
    }
    if (sql === 'UPDATE subscriptions SET renewal=? WHERE id=? AND user_id=?') {
      const row = records.subscriptions.find(
        (r) => r.id === Number(args[1]) && r.user_id === args[2]
      );
      if (row) row.renewal = args[0];
      return [{ affectedRows: row ? 1 : 0 }];
    }
    if (sql === 'UPDATE tasks SET completed=?,completed_on=? WHERE id=? AND user_id=?') {
      const task = records.tasks.find((r) => r.id === Number(args[2]) && r.user_id === args[3]);
      if (task) Object.assign(task, { completed: args[0], completed_on: args[1] });
      return [{ affectedRows: task ? 1 : 0 }];
    }
    match = sql.match(
      /^UPDATE tasks SET (category|recurrence|cancelled)=\? WHERE id=\? AND user_id=\?$/
    );
    if (match) {
      const task = records.tasks.find((r) => r.id === Number(args[1]) && r.user_id === args[2]);
      if (task) task[match[1]] = args[0];
      return [{ affectedRows: task ? 1 : 0 }];
    }
    if (sql === 'UPDATE subtasks SET completed=? WHERE id=? AND task_id=? AND user_id=?') {
      const part = records.subtasks.find(
        (r) => r.id === Number(args[1]) && r.task_id === args[2] && r.user_id === args[3]
      );
      if (part) part.completed = args[0];
      return [{ affectedRows: part ? 1 : 0 }];
    }
    match = sql.match(
      /^UPDATE (tasks|goals|subscriptions) SET (estimate_minutes|monthly_amount|rarely_used)=\? WHERE id=\? AND user_id=\?$/
    );
    if (match) {
      const row = records[match[1]].find((r) => r.id === Number(args[1]) && r.user_id === args[2]);
      if (row) row[match[2]] = args[0];
      return [{ affectedRows: row ? 1 : 0 }];
    }
    match = sql.match(
      /^UPDATE (tasks|entries|subscriptions|budgets|goals|items) SET title=\? WHERE id=\? AND user_id=\?( AND voided_on IS NULL| AND cancelled=0)?$/
    );
    if (match) {
      const row = records[match[1]].find(
        (r) =>
          r.id === Number(args[1]) &&
          r.user_id === args[2] &&
          (match[2] !== ' AND voided_on IS NULL' || !r.voided_on) &&
          (match[2] !== ' AND cancelled=0' || !r.cancelled)
      );
      if (row) row.title = args[0];
      return [{ affectedRows: row ? 1 : 0 }];
    }
    if (
      sql ===
      'UPDATE entries SET title=?,category=?,note=?,date=COALESCE(?,date),reviewed=IF(?,TRUE,reviewed),category_review_requested=IF(?,FALSE,category_review_requested) WHERE id=? AND user_id=? AND voided_on IS NULL'
    ) {
      const [title, category, note, date, reviewed, clearReview, id, userId] = args;
      const row = records.entries.find(
        (record) => record.id === Number(id) && record.user_id === userId && !record.voided_on
      );
      if (row) {
        Object.assign(row, {
          title,
          category,
          note,
          ...(date != null ? { date } : {}),
          ...(reviewed ? { reviewed: true } : {}),
        });
        if (clearReview && row.category_review_requested) row.category_review_requested = false;
      }
      return [{ affectedRows: row ? 1 : 0 }];
    }
    if (sql === 'UPDATE entries SET voided_on=?,void_reason=? WHERE id=? AND user_id=?') {
      const row = records.entries.find((r) => r.id === Number(args[2]) && r.user_id === args[3]);
      if (row) Object.assign(row, { voided_on: args[0], void_reason: args[1] });
      return [{ affectedRows: row ? 1 : 0 }];
    }

    if (
      sql ===
      'UPDATE day_plans SET energy=?,top_ids=?,went_well=?,tomorrow_help=? WHERE id=? AND user_id=?'
    ) {
      const row = records.day_plans.find((r) => r.id === Number(args[4]) && r.user_id === args[5]);
      if (row)
        Object.assign(row, {
          energy: args[0],
          top_ids: args[1],
          went_well: args[2],
          tomorrow_help: args[3],
        });
      return [{ affectedRows: row ? 1 : 0 }];
    }
    if (sql === 'UPDATE inbox SET archived=? WHERE id=? AND user_id=?') {
      const row = records.inbox.find((r) => r.id === Number(args[1]) && r.user_id === args[2]);
      if (row) row.archived = args[0];
      return [{ affectedRows: row ? 1 : 0 }];
    }
    if (sql === 'UPDATE inbox SET task_id=?,archived=? WHERE id=? AND user_id=?') {
      const row = records.inbox.find((r) => r.id === Number(args[2]) && r.user_id === args[3]);
      if (row) Object.assign(row, { task_id: args[0], archived: args[1] });
      return [{ affectedRows: row ? 1 : 0 }];
    }
    if (
      sql ===
      'UPDATE tasks SET postponements=postponements+IF(due<?,1,0),due=?,reminder=? WHERE id=? AND user_id=?'
    ) {
      const [comparison, due, reminder, id, userId] = args;
      const row = records.tasks.find((r) => r.id === Number(id) && r.user_id === userId);
      if (row)
        Object.assign(row, {
          postponements: (row.postponements || 0) + Number(row.due < comparison),
          due,
          reminder,
        });
      return [{ affectedRows: row ? 1 : 0 }];
    }
    if (
      sql ===
      'UPDATE users SET report_emails=IF(reminder_email=?,report_emails,0),name=?,reminder_email=?,quiet_start=?,quiet_end=? WHERE id=?'
    ) {
      const row = users.find((u) => u.id === args[5]);
      if (row.reminder_email !== args[0]) row.report_emails = false;
      Object.assign(row, {
        name: args[1],
        reminder_email: args[2],
        quiet_start: args[3],
        quiet_end: args[4],
      });
      return [{ affectedRows: 1 }];
    }
    if (sql === "UPDATE users SET report_emails=? WHERE id=? AND (?=0 OR reminder_email<>'')") {
      const user = users.find((row) => row.id === args[1]);
      if (!user || (args[2] && !user.reminder_email)) return [{ affectedRows: 0 }];
      user.report_emails = args[0];
      return [{ affectedRows: 1 }];
    }
    if (
      sql ===
      'UPDATE day_plans SET went_well=?,tomorrow_help=?,closed_at=? WHERE id=? AND user_id=?'
    ) {
      const row = records.day_plans.find((r) => r.id === Number(args[3]) && r.user_id === args[4]);
      if (row)
        Object.assign(row, { went_well: args[0], tomorrow_help: args[1], closed_at: args[2] });
      return [{ affectedRows: row ? 1 : 0 }];
    }
    if (sql === 'UPDATE day_plans SET closed_at=? WHERE id=? AND user_id=?') {
      const row = records.day_plans.find((r) => r.id === Number(args[1]) && r.user_id === args[2]);
      if (row) row.closed_at = args[0];
      return [{ affectedRows: row ? 1 : 0 }];
    }
    throw new Error('Unexpected database query: ' + sql);
  }
  return {
    query,
    async getConnection() {
      let unlock, backup;
      return {
        query,
        async beginTransaction() {
          const previous = tail;
          tail = new Promise((resolve) => {
            unlock = resolve;
          });
          await previous;
          backup = structuredClone(records);
        },
        async commit() {
          unlock();
        },
        async rollback() {
          for (const key of Object.keys(records)) records[key] = backup[key];
          unlock();
        },
        release() {},
      };
    },
  };
}
