import type { RAGDocument } from '../types';

/**
 * Knowledge base retrieval: turns a conversation's attached documents into numbered
 * passages the model answers from and cites as [n].
 *
 * Ranking is BM25 over paragraph-sized chunks. It runs in the browser with no embedding
 * API, so it works with every provider and costs nothing, but it matches words, not
 * meaning: a question phrased with different vocabulary than the document can miss.
 * Small knowledge bases skip ranking entirely and are sent whole, so nothing is missed.
 */

export interface Passage {
    /** Citation number the model uses: [1], [2], ... */
    citation: number;
    docId: string;
    docName: string;
    /** 1-based PDF page, when the document carries page markers. */
    page?: number;
    text: string;
}

interface Chunk {
    docId: string;
    docName: string;
    docOrder: number;
    position: number;
    page?: number;
    text: string;
}

/** Marker documentExtraction writes at the start of each PDF page. */
export const PAGE_MARKER_RE = /^\[Page (\d+)\]$/;

const TARGET_CHUNK_CHARS = 900;
const MAX_CHUNK_CHARS = 1400;
/** Knowledge bases up to this size are sent whole, in document order. */
export const FULL_INCLUDE_CHARS = 24_000;
/** Otherwise, the best-matching passages up to this budget are sent. */
export const RETRIEVAL_CHAR_BUDGET = 16_000;
const MAX_PASSAGES = 14;

const splitLong = (text: string): string[] => {
    if (text.length <= MAX_CHUNK_CHARS) return [text];
    const sentences = text.match(/[^.!?\n]+(?:[.!?]+|\n|$)\s*/g) || [text];
    const out: string[] = [];
    let current = '';
    for (const sentence of sentences) {
        if (sentence.length > MAX_CHUNK_CHARS) {
            if (current) { out.push(current.trim()); current = ''; }
            for (let i = 0; i < sentence.length; i += MAX_CHUNK_CHARS) out.push(sentence.slice(i, i + MAX_CHUNK_CHARS).trim());
            continue;
        }
        if (current.length + sentence.length > MAX_CHUNK_CHARS) { out.push(current.trim()); current = ''; }
        current += sentence;
    }
    if (current.trim()) out.push(current.trim());
    return out.filter(Boolean);
};

/** Paragraph-aware chunks, never spanning a page boundary so each keeps one page number. */
export const chunkDocument = (doc: Pick<RAGDocument, 'id' | 'name' | 'content'>, docOrder = 0): Chunk[] => {
    const text = doc.content || '';
    const chunks: Chunk[] = [];
    let page: number | undefined;
    let current = '';

    const flush = () => {
        for (const piece of splitLong(current.trim())) {
            if (piece) chunks.push({ docId: doc.id, docName: doc.name, docOrder, position: chunks.length, page, text: piece });
        }
        current = '';
    };

    for (const block of text.split(/\n\s*\n/)) {
        const lines = block.split('\n');
        // A page marker can lead a block; start a new chunk on the new page.
        const marker = PAGE_MARKER_RE.exec(lines[0].trim());
        if (marker) {
            flush();
            page = Number(marker[1]);
            lines.shift();
        }
        const paragraph = lines.join('\n').trim();
        if (!paragraph) continue;
        if (current && current.length + paragraph.length > TARGET_CHUNK_CHARS) flush();
        current += (current ? '\n\n' : '') + paragraph;
    }
    flush();
    return chunks;
};

const STOPWORDS = new Set(
    ('a an and are as at be been but by can could did do does doing for from had has have how i if in into is it its ' +
        'me my of on or our please so tell than that the their them then there these they this those to us was we were what ' +
        'when where which who whom why will with would you your about give show explain describe according document documents ' +
        'file files attached doc docs say says said').split(' ')
);

const stem = (word: string): string => {
    if (word.length > 5 && word.endsWith('ies')) return `${word.slice(0, -3)}y`;
    if (word.length > 5 && word.endsWith('ing')) return word.slice(0, -3);
    if (word.length > 4 && word.endsWith('ed')) return word.slice(0, -2);
    if (word.length > 4 && word.endsWith('es')) return word.slice(0, -2);
    if (word.length > 3 && word.endsWith('s') && !word.endsWith('ss')) return word.slice(0, -1);
    return word;
};

export const tokenize = (text: string): string[] =>
    (text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? ([] as string[]))
        .filter((w: string) => !STOPWORDS.has(w) && (w.length > 1 || /\d/.test(w)))
        .map(stem);

/** Questions that ask about the documents as a whole, where keyword ranking is meaningless. */
const OVERVIEW_RE = /\b(summar(y|ize|ise)|overview|tl;?dr|gist|main (points|ideas|takeaways)|key (points|takeaways)|what (is|are) (this|these|it|they) about|outline)\b/i;

const K1 = 1.2;
const B = 0.75;

const rankChunks = (chunks: Chunk[], query: { text: string; weight: number }[]): number[] => {
    const docs = chunks.map((c) => tokenize(`${c.docName} ${c.text}`));
    const avgLen = docs.reduce((s, d) => s + d.length, 0) / Math.max(1, docs.length);
    const df = new Map<string, number>();
    for (const d of docs) for (const t of new Set(d)) df.set(t, (df.get(t) || 0) + 1);

    const termWeights = new Map<string, number>();
    for (const q of query) for (const t of tokenize(q.text)) termWeights.set(t, Math.max(termWeights.get(t) || 0, q.weight));

    return docs.map((d) => {
        const tf = new Map<string, number>();
        for (const t of d) tf.set(t, (tf.get(t) || 0) + 1);
        let score = 0;
        for (const [term, weight] of termWeights) {
            const f = tf.get(term);
            if (!f) continue;
            const n = df.get(term) || 0;
            const idf = Math.log(1 + (chunks.length - n + 0.5) / (n + 0.5));
            score += weight * idf * ((f * (K1 + 1)) / (f + K1 * (1 - B + (B * d.length) / avgLen)));
        }
        return score;
    });
};

/** Spread picks across each document (start, middle, end) for overview questions. */
const coverageSelection = (chunks: Chunk[], budget: number): Chunk[] => {
    const byDoc = new Map<number, Chunk[]>();
    for (const c of chunks) byDoc.set(c.docOrder, [...(byDoc.get(c.docOrder) || []), c]);
    const size = (cs: Chunk[]) => cs.reduce((s, c) => s + c.text.length, 0);
    // Smallest documents first, so a short note doesn't reserve budget it can't use.
    const docs = [...byDoc.values()].sort((a, b) => size(a) - size(b));
    const picked: Chunk[] = [];
    let remaining = budget;
    docs.forEach((docChunks, d) => {
        const docBudget = remaining / (docs.length - d);
        const avg = size(docChunks) / docChunks.length;
        // Evenly spaced picks sized to the budget, so coverage reaches the end of the document.
        const count = Math.max(1, Math.min(docChunks.length, Math.floor(docBudget / avg)));
        let used = 0;
        for (let i = 0; i < count; i++) {
            const c = docChunks[Math.round((i * (docChunks.length - 1)) / Math.max(1, count - 1))];
            if (picked.includes(c) || used + c.text.length > docBudget) continue;
            picked.push(c);
            used += c.text.length;
        }
        remaining -= used;
    });
    return picked;
};

export interface RetrievalResult {
    passages: Passage[];
    /** How passages were chosen, for the UI and the context viewer. */
    mode: 'full' | 'ranked' | 'overview' | 'none';
    totalChunks: number;
    documentCount: number;
}

/**
 * Picks the passages to send for this question. `previousQuestion` gives follow-ups
 * ("what about the second one?") the topic of the turn before, at lower weight.
 */
export const retrievePassages = (
    documents: RAGDocument[],
    question: string,
    previousQuestion = ''
): RetrievalResult => {
    const ready = documents.filter((d) => d.status === 'ready' && d.content?.trim());
    const chunks = ready.flatMap((d, i) => chunkDocument(d, i));
    if (chunks.length === 0) return { passages: [], mode: 'none', totalChunks: 0, documentCount: 0 };

    const totalChars = chunks.reduce((s, c) => s + c.text.length, 0);
    let selected: Chunk[];
    let mode: RetrievalResult['mode'];

    if (totalChars <= FULL_INCLUDE_CHARS) {
        selected = chunks;
        mode = 'full';
    } else {
        const scores = rankChunks(chunks, [
            { text: question, weight: 1 },
            { text: previousQuestion, weight: 0.4 },
        ]);
        const ranked = chunks.map((c, i) => ({ c, i, s: scores[i] })).filter((x) => x.s > 0).sort((a, b) => b.s - a.s);
        if (ranked.length === 0 || OVERVIEW_RE.test(question)) {
            selected = coverageSelection(chunks, RETRIEVAL_CHAR_BUDGET);
            mode = 'overview';
        } else {
            const picked: Chunk[] = [];
            let used = 0;
            const pick = (c: Chunk | undefined) => {
                if (!c || picked.includes(c) || picked.length >= MAX_PASSAGES || used + c.text.length > RETRIEVAL_CHAR_BUDGET) return;
                picked.push(c);
                used += c.text.length;
            };
            const neighbor = (i: number, offset: number) =>
                chunks[i + offset]?.docId === chunks[i].docId ? chunks[i + offset] : undefined;

            for (const { c } of ranked.slice(0, 8)) pick(c);
            // Answers often run past a paragraph break, and a heading-only match needs the text
            // after it, so the strongest matches bring their neighbours along.
            for (const { i } of ranked.slice(0, 3)) {
                pick(neighbor(i, 1));
                pick(neighbor(i, -1));
            }
            for (const { c } of ranked.slice(8)) pick(c);
            selected = picked;
            mode = 'ranked';
        }
    }

    // Number in reading order, so [1], [2], ... follow the documents.
    selected.sort((a, b) => a.docOrder - b.docOrder || a.position - b.position);
    return {
        passages: selected.map((c, i) => ({ citation: i + 1, docId: c.docId, docName: c.docName, page: c.page, text: c.text })),
        mode,
        totalChunks: chunks.length,
        documentCount: ready.length,
    };
};

const attr = (s: string) => s.replace(/[\r\n]+/g, ' ').replace(/"/g, "'");

/** System prompt section: grounding rules plus the numbered passages. */
export const buildKnowledgeBasePrompt = (result: RetrievalResult): string => {
    if (result.passages.length === 0) return '';
    const scope =
        result.mode === 'full'
            ? 'These passages are the complete text of the attached files.'
            : 'These are the passages from the attached files that best match the latest question; the files contain more.';
    return `

**Knowledge base:** The user has attached files and wants answers grounded in them. ${scope}
Rules:
- Answer from these passages. After every sentence or bullet that uses them, cite the passage number in square brackets, e.g. [2] or [1][4]. Use only the numbers listed below, one number per bracket.
- If the passages don't answer the question, say so plainly ("The attached files don't cover this"). Only then add general knowledge, clearly labeled as not from the files.
- Quote exact wording when precision matters (figures, definitions, terms). Never invent quotes, numbers, page numbers or file names.
- Don't add a references list at the end; sources are shown to the user automatically.
${result.passages
    .map((p) => `\n<passage n="${p.citation}" file="${attr(p.docName)}"${p.page ? ` page="${p.page}"` : ''}>\n${p.text}\n</passage>`)
    .join('\n')}`;
};

/** Collapses "[1, 3]", "[1-3]", "[1][2]" into separate [n] markers the renderer turns into chips. */
export const normalizeCitationMarkers = (text: string): string =>
    text.replace(/\[(\d+(?:\s*(?:,|–|-|and)\s*\d+)+)\]/g, (match, body: string) => {
        const nums: number[] = [];
        for (const part of body.split(/\s*(?:,|and)\s*/)) {
            const range = part.split(/\s*[–-]\s*/).map(Number);
            if (range.length === 2 && range[1] >= range[0] && range[1] - range[0] <= 20) {
                for (let n = range[0]; n <= range[1]; n++) nums.push(n);
            } else nums.push(...range);
        }
        return nums.every((n) => Number.isInteger(n) && n > 0) ? nums.map((n) => `[${n}]`).join('') : match;
    });
