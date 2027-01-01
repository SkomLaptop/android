const test = require('node:test');
const assert = require('node:assert/strict');
const pool = require('../src/config/db');
const { ensureCategoriesTable } = require('../src/controllers/categoryController');

test('ensuring the categories table does not insert default categories', async () => {
  const originalQuery = pool.query;
  const queries = [];
  pool.query = async (sql) => {
    queries.push(String(sql));
    return [{ affectedRows: 0 }, []];
  };

  try {
    await ensureCategoriesTable();
    assert.equal(queries.length, 1);
    assert.match(queries[0], /CREATE TABLE IF NOT EXISTS categories/);
    assert.doesNotMatch(queries[0], /INSERT INTO categories/);
  } finally {
    pool.query = originalQuery;
  }
});
