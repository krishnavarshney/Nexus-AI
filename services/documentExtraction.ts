/// <reference types="vite/client" />
/**
 * Client-side text extraction for uploaded documents. Files never leave the browser.
 *
 * pdf.js and mammoth are imported lazily so they only download when someone uploads a
 * PDF or Word file, not on first page load.
 */

/** Characters kept per document; matches the RAG prompt budget. */
export const MAX_EXTRACTED_CHARS = 60_000;
/** Bigger files are rejected up front: parsing them in the browser is slow and the text would be cut to the cap anyway. */
export const MAX_DOCUMENT_BYTES = 25 * 1024 * 1024;

const TEXT_EXTENSIONS = /\.(txt|md|markdown|json|csv|xml|yaml|yml|js|ts|tsx|jsx|py|html|css|sql|log)$/i;

export type DocumentKind = 'text' | 'pdf' | 'docx' | 'unsupported';

export const detectDocumentKind = (name: string, mimeType: string): DocumentKind => {
    const lower = name.toLowerCase();
    if (mimeType === 'application/pdf' || lower.endsWith('.pdf')) return 'pdf';
    if (mimeType === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' || lower.endsWith('.docx')) return 'docx';
    if (mimeType.startsWith('text/') || TEXT_EXTENSIONS.test(lower)) return 'text';
    return 'unsupported';
};

export class DocumentExtractionError extends Error {}

const normalizeWhitespace = (text: string) =>
    text.replace(/\r\n?/g, '\n').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();

const extractPdfText = async (data: ArrayBuffer): Promise<string> => {
    const pdfjs = await import('pdfjs-dist');
    if (!pdfjs.GlobalWorkerOptions.workerSrc) {
        const { default: workerUrl } = await import('pdfjs-dist/build/pdf.worker.min.mjs?url');
        pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
    }

    // In pdf.js v6 cleanup lives on the loading task, not the document proxy.
    const loadingTask = pdfjs.getDocument({ data: new Uint8Array(data) });
    let doc;
    try {
        doc = await loadingTask.promise;
    } catch (err) {
        void loadingTask.destroy();
        if (err instanceof pdfjs.PasswordException) {
            throw new DocumentExtractionError('This PDF is password-protected. Remove the password and upload it again.');
        }
        if (err instanceof pdfjs.InvalidPDFException) {
            throw new DocumentExtractionError('This file is not a valid PDF or is corrupted.');
        }
        throw err;
    }

    try {
        const pages: string[] = [];
        let total = 0;
        for (let i = 1; i <= doc.numPages && total < MAX_EXTRACTED_CHARS; i++) {
            const page = await doc.getPage(i);
            const content = await page.getTextContent();
            let pageText = '';
            for (const item of content.items) {
                if ('str' in item) {
                    pageText += item.str;
                    if (item.hasEOL) pageText += '\n';
                    else if (item.str && !item.str.endsWith(' ')) pageText += ' ';
                }
            }
            page.cleanup();
            pageText = normalizeWhitespace(pageText);
            if (pageText) {
                // Page markers let knowledge-base citations point at a page (see knowledgeBase.ts).
                pages.push(`[Page ${i}]\n${pageText}`);
                total += pageText.length;
            }
        }
        const text = pages.join('\n\n');
        if (!pages.length) {
            throw new DocumentExtractionError('No selectable text found. This looks like a scanned PDF; OCR is not supported yet.');
        }
        return text;
    } finally {
        void loadingTask.destroy();
    }
};

const extractDocxText = async (data: ArrayBuffer): Promise<string> => {
    const mammothModule = await import('mammoth');
    const mammoth = (mammothModule as unknown as { default?: typeof mammothModule }).default ?? mammothModule;
    let result;
    try {
        result = await mammoth.extractRawText({ arrayBuffer: data });
    } catch {
        throw new DocumentExtractionError('Could not read this Word file. It may be corrupted, or an older .doc saved with a .docx name.');
    }
    const text = normalizeWhitespace(result.value || '');
    if (!text) throw new DocumentExtractionError('This Word document has no text.');
    return text;
};

/** Extract plain text from a file, truncated to MAX_EXTRACTED_CHARS. Throws DocumentExtractionError with a user-facing message. */
export const extractDocumentText = async (file: File): Promise<string> => {
    if (file.size > MAX_DOCUMENT_BYTES) {
        throw new DocumentExtractionError(`File is larger than ${Math.round(MAX_DOCUMENT_BYTES / 1024 / 1024)} MB.`);
    }
    const kind = detectDocumentKind(file.name, file.type);
    let text: string;
    switch (kind) {
        case 'text':
            text = await file.text();
            if (!text.trim()) throw new DocumentExtractionError('The file is empty.');
            break;
        case 'pdf':
            text = await extractPdfText(await file.arrayBuffer());
            break;
        case 'docx':
            text = await extractDocxText(await file.arrayBuffer());
            break;
        default:
            throw new DocumentExtractionError('Unsupported file type. Use PDF, DOCX or a plain-text format (txt, md, csv, json, code).');
    }
    return text.slice(0, MAX_EXTRACTED_CHARS);
};
