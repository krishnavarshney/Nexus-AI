import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    detectArtifactKind, getArtifactTitle, buildArtifactDocument, buildStandaloneWrapper, extractArtifacts, ARTIFACT_SANDBOX,
} from '../services/artifacts.ts';
import { Role, type Message } from '../types.ts';

const FULL = '<!DOCTYPE html>\n<html><head><title>Sales &amp; Ops</title><style>body{color:red}</style></head><body><h1>Hi</h1></body></html>';

test('full HTML documents and styled fragments are artifacts; tiny snippets are not', () => {
    assert.equal(detectArtifactKind('html', FULL), 'html');
    assert.equal(detectArtifactKind('', FULL), 'html', 'unlabelled full document');
    assert.equal(detectArtifactKind('html', '<div class="x">hi</div>'), null);
    assert.equal(detectArtifactKind('html', '<style>p{}</style><p>hi</p>'), 'html');
    assert.equal(detectArtifactKind('html', Array(20).fill('<p>line</p>').join('\n')), 'html');
    assert.equal(detectArtifactKind('python', FULL), null, 'other languages never');
});

test('SVG is detected by language or content', () => {
    assert.equal(detectArtifactKind('svg', '<svg viewBox="0 0 10 10"></svg>'), 'svg');
    assert.equal(detectArtifactKind('xml', '<?xml version="1.0"?>\n<svg></svg>'), 'svg');
    assert.equal(detectArtifactKind('svg', 'not svg'), null);
});

test('title comes from <title>, then headings, with entities decoded', () => {
    assert.equal(getArtifactTitle(FULL, 'html'), 'Sales & Ops');
    assert.equal(getArtifactTitle('<h1>Big <b>Deal</b></h1>', 'html'), 'Big Deal');
    assert.equal(getArtifactTitle('<p>x</p>', 'html'), 'Web page');
    assert.equal(getArtifactTitle('<svg></svg>', 'svg'), 'SVG image');
});

test('full documents keep their own head and styles, with shims injected first', () => {
    const doc = buildArtifactDocument(FULL, 'html', { captureErrors: true });
    assert.ok(doc.includes('<style>body{color:red}</style>'), 'author styles kept');
    const head = doc.indexOf('<head>');
    assert.ok(doc.indexOf('<base target="_blank">') > head, 'base injected inside head');
    assert.ok(doc.indexOf('__nexusArtifact') > head && doc.indexOf('__nexusArtifact') < doc.indexOf('<title>'), 'error bridge before author scripts');
    assert.ok(doc.includes('MemoryStorage'), 'storage shim present');
    assert.ok(!buildArtifactDocument(FULL, 'html').includes('__nexusArtifact'), 'no error bridge unless asked');
});

test('fragments and SVG get a full document shell', () => {
    const frag = buildArtifactDocument('<p>hi</p>', 'html');
    assert.ok(frag.startsWith('<!DOCTYPE html>') && frag.includes('<body><p>hi</p></body>'));
    const svg = buildArtifactDocument('<?xml version="1.0"?><svg></svg>', 'svg');
    assert.ok(svg.includes('<body><svg></svg></body>'), 'xml prolog stripped, svg in body');
});

test('standalone wrapper sandboxes the artifact and escapes it safely', () => {
    const nasty = '<!DOCTYPE html><html><head><title>x"><script>alert(1)</script></title></head><body>"&</body></html>';
    const wrapper = buildStandaloneWrapper({ code: nasty, kind: 'html', title: 'x"><script>alert(1)</script>' });
    assert.ok(wrapper.includes(`sandbox="${ARTIFACT_SANDBOX}"`));
    assert.ok(!ARTIFACT_SANDBOX.includes('allow-same-origin'), 'must never grant same-origin');
    // The only raw <script> tags must be none: everything from the artifact lives inside the escaped srcdoc attribute.
    const outsideSrcdoc = wrapper.replace(/srcdoc="[^"]*"/, '');
    assert.ok(!/<script/i.test(outsideSrcdoc), 'no script outside the sandboxed srcdoc');
});

test('extractArtifacts finds artifacts in model replies only, with stable ids', () => {
    const model = (id: string, text: string): Message => ({ id, role: Role.Model, content: [], timestamp: 0,
        modelOutputs: { m: { responses: [{ content: [text], status: 'completed' }], activeResponseIndex: 0 } } } as any);
    const msgs: Message[] = [
        { id: 'u1', role: Role.User, content: ['```html\n' + FULL + '\n```'], timestamp: 0 } as any,
        model('a', 'Here:\n```html\n' + FULL + '\n```\nand a snippet\n```html\n<b>x</b>\n```'),
        model('b', '```svg\n<svg><title>Logo</title></svg>\n```'),
    ];
    const found = extractArtifacts(msgs);
    assert.deepEqual(found.map(a => [a.id, a.kind, a.title]), [['a:0', 'html', 'Sales & Ops'], ['b:0', 'svg', 'Logo']]);
});
