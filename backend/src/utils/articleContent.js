const sanitizeHtml = require('sanitize-html');

const ARTICLE_IMAGE_PATH = /^\/uploads\/articles\/article-\d+-\d+\.(?:jpe?g|png|webp)$/i;
const ARTICLE_CONTENT_OPTIONS = {
  allowedTags: ['p', 'div', 'br', 'strong', 'b', 'em', 'i', 'u', 'h2', 'h3', 'ul', 'ol', 'li', 'blockquote', 'img'],
  allowedAttributes: {
    img: ['src', 'alt'],
  },
  allowedSchemes: ['http', 'https'],
  allowProtocolRelative: false,
  transformTags: {
    img: (_tagName, attributes) => {
      const src = String(attributes.src || '').trim();
      const alt = String(attributes.alt || '').slice(0, 200);
      return {
        tagName: 'img',
        attribs: ARTICLE_IMAGE_PATH.test(src) ? { src, alt } : { alt },
      };
    },
  },
};

function sanitizeArticleContent(value) {
  const input = String(value ?? '').trim();
  const sanitized = sanitizeHtml(input, ARTICLE_CONTENT_OPTIONS).trim();
  if (/<(?:p|div|br|strong|b|em|i|u|h2|h3|ul|ol|li|blockquote|img)\b/i.test(sanitized)) {
    return sanitized;
  }
  return sanitized.replace(/\r\n?/g, '\n').replace(/\n/g, '<br>');
}

function hasArticleContent(value) {
  const sanitized = sanitizeArticleContent(value);
  const text = sanitizeHtml(sanitized, { allowedTags: [], allowedAttributes: {} })
    .replace(/&nbsp;/gi, ' ')
    .trim();
  return text.length > 0 || /<img\b[^>]*\bsrc=["']\/uploads\/articles\/article-\d+-\d+\.(?:jpe?g|png|webp)["']/i.test(sanitized);
}

module.exports = {
  sanitizeArticleContent,
  hasArticleContent,
};
