import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    chunkDocument,
    retrievePassages,
    buildKnowledgeBasePrompt,
    normalizeCitationMarkers,
    FULL_INCLUDE_CHARS,
} from '../services/knowledgeBase.ts';
import type { RAGDocument } from '../types.ts';

const doc = (id: string, name: string, content: string): RAGDocument => ({
    id, name, content, size: content.length, type: 'text/plain', status: 'ready',
});

const filler = (topic: string, n: number) =>
    Array.from({ length: n }, (_, i) => `Paragraph ${i} about ${topic}. ${'Lorem ipsum dolor sit amet consectetur. '.repeat(18)}`).join('\n\n');

test('chunks keep PDF page numbers and never span pages', () => {
    const chunks = chunkDocument({ id: 'd', name: 'r.pdf', content: '[Page 1]\nIntro text.\n\n[Page 2]\nRevenue grew 40%.\n\nMore on page two.' });
    assert.deepEqual(chunks.map((c) => c.page), [1, 2]);
    assert.match(chunks[1].text, /Revenue grew 40%/);
    assert.doesNotMatch(chunks[1].text, /\[Page/);
});

test('long paragraphs are split under the chunk cap', () => {
    const chunks = chunkDocument({ id: 'd', name: 'x.txt', content: 'Sentence number one is here. '.repeat(200) });
    assert.ok(chunks.length > 1);
    assert.ok(chunks.every((c) => c.text.length <= 1400));
});

test('small knowledge bases are sent whole, numbered in reading order', () => {
    const r = retrievePassages([doc('a', 'a.txt', 'Alpha fact.'), doc('b', 'b.txt', 'Beta fact.')], 'anything');
    assert.equal(r.mode, 'full');
    assert.deepEqual(r.passages.map((p) => [p.citation, p.docName]), [[1, 'a.txt'], [2, 'b.txt']]);
});

test('large knowledge bases return the passages that match the question', () => {
    const big = filler('gardening', 40) + '\n\nThe refund policy allows returns within 30 days of purchase with a receipt.\n\n' + filler('cooking', 40);
    assert.ok(big.length > FULL_INCLUDE_CHARS);
    const r = retrievePassages([doc('a', 'handbook.txt', big)], 'What is the refund policy for returns?');
    assert.equal(r.mode, 'ranked');
    assert.ok(r.passages.some((p) => p.text.includes('refund policy allows returns within 30 days')));
    assert.ok(r.passages.length < r.totalChunks);
});

test('follow-up questions borrow the previous question topic', () => {
    const big = filler('gardening', 40) + '\n\nThe refund policy allows returns within 30 days.\n\n' + filler('cooking', 40);
    const r = retrievePassages([doc('a', 'h.txt', big)], 'and how many days?', 'what is the refund policy');
    assert.ok(r.passages.some((p) => p.text.includes('refund policy')));
});

test('overview questions spread passages across the whole document', () => {
    const big = filler('alpha', 30) + '\n\n' + filler('omega', 30);
    const r = retrievePassages([doc('a', 'h.txt', big)], 'Summarize this document');
    assert.equal(r.mode, 'overview');
    assert.ok(r.passages.some((p) => p.text.includes('alpha')));
    assert.ok(r.passages.some((p) => p.text.includes('omega')));
});

test('documents that are not ready are ignored', () => {
    const pending = { ...doc('a', 'a.txt', 'secret'), status: 'processing' as const };
    const r = retrievePassages([pending], 'secret');
    assert.equal(r.mode, 'none');
    assert.equal(buildKnowledgeBasePrompt(r), '');
});

test('prompt lists numbered passages with file and page', () => {
    const r = retrievePassages([doc('a', 'r"1".pdf', '[Page 3]\nNet margin was 12%.')], 'margin');
    const prompt = buildKnowledgeBasePrompt(r);
    assert.match(prompt, /<passage n="1" file="r'1'.pdf" page="3">\nNet margin was 12%\.\n<\/passage>/);
    assert.match(prompt, /cite the passage number/);
});

test('citation markers are normalized to one number per bracket', () => {
    assert.equal(normalizeCitationMarkers('A [1, 3] B [2-4] C [5][6]'), 'A [1][3] B [2][3][4] C [5][6]');
    assert.equal(normalizeCitationMarkers('array[0] stays'), 'array[0] stays');
});

test('strong matches bring neighbouring passages for context', () => {
    const big = filler('gardening', 30) + '\n\nParental leave\n\nBirthing parents receive 20 weeks of paid leave.\n\n' + filler('cooking', 30);
    const r = retrievePassages([doc('a', 'h.txt', big)], 'parental leave');
    assert.equal(r.mode, 'ranked');
    assert.ok(r.passages.length >= 2, `expected neighbours, got ${r.passages.length}`);
    assert.ok(r.passages.some((p) => p.text.includes('20 weeks')));
});

test('overview coverage reaches the end of a long document even with a tiny second file', () => {
    const pages = Array.from({ length: 12 }, (_, i) => `[Page ${i + 1}]\nSection ${i + 1} heading\n\n${filler(`topic${i + 1}`, 4)}`).join('\n\n');
    const r = retrievePassages([doc('a', 'book.pdf', pages), doc('b', 'note.txt', 'A short note.')], 'Give me an overview');
    assert.equal(r.mode, 'overview');
    const covered = r.passages.filter((p) => p.docName === 'book.pdf').map((p) => p.page!);
    assert.ok(Math.max(...covered) >= 11, `last page covered: ${Math.max(...covered)}`);
    assert.ok(r.passages.some((p) => p.docName === 'note.txt'));
});
