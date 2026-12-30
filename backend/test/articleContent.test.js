const test = require('node:test');
const assert = require('node:assert/strict');
const { hasArticleContent, sanitizeArticleContent } = require('../src/utils/articleContent');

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
