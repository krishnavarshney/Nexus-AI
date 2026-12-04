import { type Message, Role } from '../types';
import { getMessageText } from './contextWindow';

/**
 * Artifacts: self-contained HTML pages and SVG images the model writes, rendered live in a
 * sandboxed iframe beside the chat.
 *
 * Security model: artifact code is untrusted (it comes from a model, and prompts can be
 * injected via documents or web results). It runs in an iframe sandboxed WITHOUT
 * allow-same-origin, so it gets an opaque origin: it cannot read the app's localStorage
 * (where API keys live), cookies or DOM, and cannot navigate the top window. That isolation
 * is what makes it safe to keep its <style> and <script>; sanitizing them away (as the old
 * preview did) only broke rendering without adding protection.
 */

export type ArtifactKind = 'html' | 'svg';

export interface Artifact {
    /** Stable id: `${messageId}:${index within the message}`. */
    id: string;
    messageId: string;
    kind: ArtifactKind;
    title: string;
    code: string;
}

/** Sandbox flags for artifact iframes. Never add allow-same-origin: with allow-scripts it would let the artifact escape the sandbox. */
export const ARTIFACT_SANDBOX = 'allow-scripts allow-popups allow-popups-to-escape-sandbox allow-forms allow-modals';

const HTML_DOC_RE = /^\s*(<!doctype html|<html[\s>])/i;
const SVG_RE = /^\s*(<\?xml[^>]*>\s*)?<svg[\s>]/i;

/** Smaller HTML than this (with no <style>/<script>) is a snippet, not an artifact. */
const MIN_FRAGMENT_LINES = 15;

/** What a fenced code block renders as: a full artifact card, or a plain code block. */
export const detectArtifactKind = (language: string, code: string): ArtifactKind | null => {
    const lang = language.toLowerCase();
    const trimmed = code.trim();
    if (!trimmed) return null;

    if (lang === 'svg' || ((lang === 'xml' || lang === 'html' || lang === '' || lang === 'text') && SVG_RE.test(trimmed))) {
        return SVG_RE.test(trimmed) ? 'svg' : null;
    }
    if (lang === 'html' || lang === 'htm' || ((lang === '' || lang === 'text' || lang === 'xml') && HTML_DOC_RE.test(trimmed))) {
        if (HTML_DOC_RE.test(trimmed)) return 'html';
        if (/<(style|script)[\s>]/i.test(trimmed)) return 'html';
        if (trimmed.split('\n').length >= MIN_FRAGMENT_LINES) return 'html';
    }
    return null;
};

const decodeEntities = (s: string) =>
    s.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'");

const stripTags = (s: string) => decodeEntities(s.replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim();

export const getArtifactTitle = (code: string, kind: ArtifactKind): string => {
    const pick = (re: RegExp) => {
        const m = re.exec(code);
        return m ? stripTags(m[1]).slice(0, 80) : '';
    };
    const title =
        pick(/<title[^>]*>([\s\S]*?)<\/title>/i) ||
        (kind === 'svg' ? pick(/<svg[^>]*>[\s\S]*?<title[^>]*>([\s\S]*?)<\/title>/i) : '') ||
        pick(/<h1[^>]*>([\s\S]*?)<\/h1>/i) ||
        pick(/<h2[^>]*>([\s\S]*?)<\/h2>/i);
    return title || (kind === 'svg' ? 'SVG image' : 'Web page');
};

/**
 * Forwards runtime errors to the parent so the panel can show them. Runs inside the
 * sandbox; the parent only accepts messages whose source is the artifact's own iframe.
 */
const ERROR_BRIDGE = `<script>(function(){
  var send = function(message){ try { parent.postMessage({ __nexusArtifact: true, type: 'error', message: String(message).slice(0, 500) }, '*'); } catch (e) {} };
  window.addEventListener('error', function(e){ send(e.message + (e.lineno ? ' (line ' + e.lineno + ')' : '')); });
  window.addEventListener('unhandledrejection', function(e){ send('Unhandled promise rejection: ' + (e.reason && e.reason.message || e.reason)); });
  var origError = console.error;
  console.error = function(){ send(Array.prototype.map.call(arguments, String).join(' ')); return origError.apply(console, arguments); };
})();</script>`;

// Links open in a new tab instead of replacing the artifact inside its frame.
const BASE_TARGET = '<base target="_blank">';

/**
 * Sandboxed (opaque-origin) frames throw SecurityError on any localStorage/sessionStorage
 * access, which crashes the many generated apps that use it. Swap in an in-memory store so
 * they work for the session; nothing persists and nothing touches the app's real storage.
 */
const STORAGE_SHIM = `<script>(function(){
  function MemoryStorage(){ var d = {}; return {
    getItem: function(k){ k = String(k); return Object.prototype.hasOwnProperty.call(d, k) ? d[k] : null; },
    setItem: function(k, v){ d[String(k)] = String(v); },
    removeItem: function(k){ delete d[String(k)]; },
    clear: function(){ d = {}; },
    key: function(i){ return Object.keys(d)[i] || null; },
    get length(){ return Object.keys(d).length; }
  }; }
  ['localStorage', 'sessionStorage'].forEach(function(name){
    var works = false;
    try { works = !!window[name]; } catch (e) {}
    if (!works) { try { Object.defineProperty(window, name, { value: MemoryStorage(), configurable: true }); } catch (e) {} }
  });
})();</script>`;

const FRAGMENT_SHELL_STYLE = `<style>
  :root { color-scheme: light; }
  html, body { margin: 0; }
  body { font-family: ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; line-height: 1.5; color: #18181b; background: #fff; padding: 16px; }
</style>`;

const SVG_SHELL_STYLE = `<style>
  html, body { margin: 0; height: 100%; }
  body { display: flex; align-items: center; justify-content: center; background: #fff; padding: 16px; box-sizing: border-box; }
  body > svg { max-width: 100%; max-height: 100%; height: auto; }
</style>`;

/**
 * The document loaded into the preview iframe. Full documents are kept as written, with
 * the error bridge and <base> injected at the top of <head>; fragments and SVG get a
 * minimal shell so they render with sensible defaults.
 */
export const buildArtifactDocument = (code: string, kind: ArtifactKind, options: { captureErrors?: boolean } = {}): string => {
    const injected = `${BASE_TARGET}${options.captureErrors ? ERROR_BRIDGE : ''}${STORAGE_SHIM}`;
    if (kind === 'svg') {
        return `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">${injected}${SVG_SHELL_STYLE}</head><body>${code.replace(/^\s*<\?xml[^>]*>/i, '')}</body></html>`;
    }
    if (HTML_DOC_RE.test(code)) {
        if (/<head[^>]*>/i.test(code)) return code.replace(/<head[^>]*>/i, (m) => `${m}${injected}`);
        if (/<html[^>]*>/i.test(code)) return code.replace(/<html[^>]*>/i, (m) => `${m}<head>${injected}</head>`);
        return `${injected}${code}`;
    }
    return `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">${injected}${FRAGMENT_SHELL_STYLE}</head><body>${code}</body></html>`;
};

/** Escape for use inside a double-quoted HTML attribute (srcdoc). */
export const escapeAttribute = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;');

/**
 * Standalone page for "open in new tab". The blob URL it is served from has the app's
 * origin, so the artifact must NOT run in it directly (it could read API keys from
 * localStorage). Instead this static wrapper embeds it in a sandboxed iframe.
 * No CSP here on purpose: srcdoc iframes inherit their parent's CSP, which would block
 * the artifact's own scripts and styles.
 */
export const buildStandaloneWrapper = (artifact: Pick<Artifact, 'code' | 'kind' | 'title'>): string => {
    const doc = buildArtifactDocument(artifact.code, artifact.kind);
    const title = artifact.title.replace(/[<>&"]/g, '');
    return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${title}</title>
<style>html,body{margin:0;height:100%}iframe{border:0;width:100%;height:100%;display:block}</style></head>
<body><iframe title="${title}" sandbox="${ARTIFACT_SANDBOX}" srcdoc="${escapeAttribute(doc)}"></iframe></body></html>`;
};

const FENCE_RE = /```([^\n`]*)\n([\s\S]*?)```/g;

/** All artifacts in a conversation's model replies, oldest first. */
export const extractArtifacts = (messages: Message[]): Artifact[] => {
    const artifacts: Artifact[] = [];
    for (const message of messages) {
        if (message.role !== Role.Model) continue;
        const text = getMessageText(message);
        let index = 0;
        FENCE_RE.lastIndex = 0;
        for (let m = FENCE_RE.exec(text); m; m = FENCE_RE.exec(text)) {
            const language = (m[1] || '').trim().split(':')[0];
            const code = m[2].replace(/\n$/, '');
            const kind = detectArtifactKind(language, code);
            if (!kind) continue;
            artifacts.push({ id: `${message.id}:${index++}`, messageId: message.id, kind, title: getArtifactTitle(code, kind), code });
        }
    }
    return artifacts;
};
