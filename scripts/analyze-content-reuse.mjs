import fs from 'fs';
import path from 'path';
import crypto from 'crypto';

const QURANBOOK = path.resolve('C:\\httpsquranbook.org\\data\\quranbook\\raw\\wp\\posts.json');
const QURANVOICE = path.resolve('C:\\quranvoice\\repo\\data\\posts.json');

const quranbookPosts = JSON.parse(fs.readFileSync(QURANBOOK, 'utf8'));
const quranvoicePosts = JSON.parse(fs.readFileSync(QURANVOICE, 'utf8'));

const normalizePath = (value) => {
  try {
    const url = new URL(value);
    return (url.pathname || '/').replace(/\/+$/, '') || '/';
  } catch {
    return value;
  }
};

const normalizeText = (value = '') => {
  const raw = typeof value === 'string' ? value : JSON.stringify(value ?? '');
  const withoutTags = raw
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#8217;/g, "'")
    .replace(/&#8211;/g, '-')
    .replace(/&#8216;/g, "'")
    .replace(/&#8212;/g, '-')
    .replace(/&#8216;/g, "'")
    .replace(/&#39;/g, "'")
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)));
  return withoutTags.replace(/\s+/g, ' ').trim();
};

const contentText = (post) => {
  const content = post?.content;
  if (Array.isArray(content)) return content.map((block) => JSON.stringify(block)).join('\n');
  if (content && typeof content === 'object') return content.rendered ?? '';
  return typeof content === 'string' ? content : '';
};

const contentFingerprint = (post) => {
  const normalized = normalizeText(contentText(post));
  return crypto.createHash('sha1').update(normalized).digest('hex');
};

const titleText = (post) => normalizeText(post?.title?.rendered ?? post?.title ?? '');

const quranbookByPath = new Map(quranbookPosts.map((p) => [normalizePath(p.link), p]));
const quranvoiceByPath = new Map(quranvoicePosts.map((p) => [normalizePath(p.link || p.path), p]));

const overlaps = [];
const quranbookOnly = [];
const quranvoiceOnly = [];

for (const [path, qbPost] of quranbookByPath) {
  const qvPost = quranvoiceByPath.get(path);
  if (qvPost) {
    const qvPublished = qvPost.status === 'publish';
    const qbContentText = normalizeText(contentText(qbPost));
    const qvContentText = normalizeText(contentText(qvPost));
    overlaps.push({
      quranbook_path: path,
      quranbook_post_id: qbPost.id,
      quranbook_status: qbPost.status,
      quranbook_title: titleText(qbPost),
      quranbook_content_length: qbContentText.length,
      quranvoice_post_id: qvPost.id,
      quranvoice_status: qvPost.status,
      quranvoice_published: qvPublished,
      quranvoice_title: normalizeText(qvPost.title?.rendered ?? qvPost.title ?? ''),
      quranvoice_content_length: qvContentText.length,
      shared_path: true,
      content_fingerprint_match: contentFingerprint(qbPost) === contentFingerprint(qvPost),
      quranbook_categories: qbPost.categories ?? [],
      quranvoice_categories: qvPost.categories ?? [],
      quranbook_tags: qbPost.tags ?? [],
      quranvoice_tags: qvPost.tags ?? [],
    });
  } else {
    quranbookOnly.push({ path, post_id: qbPost.id, title: titleText(qbPost), content_length: normalizeText(qbPost.content?.rendered ?? '').length });
  }
}

for (const [path, qvPost] of quranvoiceByPath) {
  if (!quranbookByPath.has(path)) {
    quranvoiceOnly.push({ path, post_id: qvPost.id, status: qvPost.status, title: normalizeText(qvPost.title?.rendered ?? qvPost.title ?? '') });
  }
}

const summary = {
  generated_at: new Date().toISOString(),
  quranbook_source: 'https://quranbook.org',
  quranvoice_source_repo: 'C:\\quranvoice\\repo',
  quranbook_posts: quranbookPosts.length,
  quranbook_published: quranbookPosts.filter((p) => p.status === 'publish').length,
  quranvoice_posts: quranvoicePosts.length,
  quranvoice_published: quranvoicePosts.filter((p) => p.status === 'publish').length,
  content_reuse: {
    overlapping_paths: overlaps.length,
    quranbook_only_paths: quranbookOnly.length,
    quranvoice_only_paths: quranvoiceOnly.length,
    full_content_fingerprint_matches: overlaps.filter((x) => x.content_fingerprint_match).length,
    partial_or_no_content_matches: overlaps.filter((x) => !x.content_fingerprint_match).length,
  },
  overlaps_sample: overlaps.slice(0, 50),
  quranbook_only_sample: quranbookOnly.slice(0, 50),
  quranvoice_only_sample: quranvoiceOnly.slice(0, 50),
};

fs.mkdirSync(path.resolve('C:\\httpsquranbook.org\\data\\quranbook\\inventory'), { recursive: true });
fs.writeFileSync(path.resolve('C:\\httpsquranbook.org\\data\\quranbook\\inventory\\content-reuse.json'), JSON.stringify(summary, null, 2));

console.log(JSON.stringify({
  ...summary.content_reuse,
  fingerprint_matches: summary.content_reuse.full_content_fingerprint_matches,
  non_matches: summary.content_reuse.partial_or_no_content_matches,
  sample_overlap: summary.overlaps_sample,
}, null, 2));
