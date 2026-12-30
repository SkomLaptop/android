const test = require('node:test');
const assert = require('node:assert/strict');
const { hasArticleContent, sanitizeArticleContent } = require('../src/utils/articleContent');
const pool = require('../src/config/db');
const { getPublishedArticleById, getPublishedArticles } = require('../src/controllers/contentController');

test('article content keeps supported formatting and only local uploaded images', () => {
  const content = sanitizeArticleContent(
    '<p>Artikel <strong>tebal</strong></p><script>alert(1)</script>' +
      '<img src="https://example.com/image.png" onerror="alert(1)">' +
      '<img src="/uploads/articles/article-123-456.png" onerror="alert(2)">'
  );

  assert.match(content, /<strong>tebal<\/strong>/);
  assert.match(content, /src="\/uploads\/articles\/article-123-456\.png"/);
  assert.doesNotMatch(content, /script|example\.com|onerror/);
});

test('article content accepts legacy text and image-only bodies but rejects empty blocks', () => {
  assert.equal(sanitizeArticleContent('Baris satu\nBaris dua'), 'Baris satu<br>Baris dua');
  assert.equal(hasArticleContent('Isi artikel lama'), true);
  assert.equal(hasArticleContent('<img src="/uploads/articles/article-123-456.png">'), true);
  assert.equal(hasArticleContent('<p><br></p>'), false);
});

test('public article list does not run schema DDL before reading existing tables', async () => {
  const originalQuery = pool.query;
  const queries = [];
  pool.query = async (sql) => {
    queries.push(String(sql).trim());
    return [[], []];
  };
  const response = {
    json(payload) {
      this.payload = payload;
      return this;
    },
  };

  try {
    await getPublishedArticles({ query: {} }, response, (error) => {
      throw error;
    });
    assert.equal(queries.length, 1);
    assert.match(queries[0], /^SELECT/i);
    assert.deepEqual(response.payload.data, []);
  } finally {
    pool.query = originalQuery;
  }
});

test('invalid article IDs return 400 without touching the database', async () => {
  const originalQuery = pool.query;
  let queryCount = 0;
  pool.query = async () => {
    queryCount += 1;
    return [[], []];
  };
  const response = {
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.payload = payload;
      return this;
    },
  };

  try {
    await getPublishedArticleById(
      { params: { id: 'not-an-id' } },
      response,
      (error) => {
        throw error;
      }
    );
    assert.equal(response.statusCode, 400);
    assert.equal(queryCount, 0);
  } finally {
    pool.query = originalQuery;
  }
});
