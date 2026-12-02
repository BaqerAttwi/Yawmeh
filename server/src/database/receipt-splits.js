export const receiptSplitsSQL = `CREATE TABLE IF NOT EXISTS entry_splits (
  entry_id INT NOT NULL,
  line_number SMALLINT UNSIGNED NOT NULL,
  title VARCHAR(160) NOT NULL,
  amount DECIMAL(12,2) NOT NULL,
  category VARCHAR(80) NOT NULL,
  PRIMARY KEY (entry_id,line_number),
  FOREIGN KEY (entry_id) REFERENCES entries(id) ON DELETE CASCADE
)`;

// Reading the parent and its lines in one statement keeps the snapshot consistent during sync.
export const entriesWithSplitsSQL = `SELECT e.*,
  (SELECT JSON_ARRAYAGG(JSON_OBJECT('line_number',s.line_number,'title',s.title,'amount',s.amount,'category',s.category))
   FROM entry_splits s WHERE s.entry_id=e.id) AS receipt_lines
  FROM entries e WHERE e.user_id=? ORDER BY e.id DESC`;

export async function insertReceiptSplits(connection, entryId, splits) {
  if (!splits?.length) return;
  await connection.query(
    'INSERT INTO entry_splits (entry_id,line_number,title,amount,category) VALUES ?',
    [splits.map((line, index) => [entryId, index + 1, line.title, line.amount, line.category])]
  );
}
