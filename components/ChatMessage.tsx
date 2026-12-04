import React, { useState, useEffect, useRef, useMemo, useCallback, PropsWithChildren } from 'react';
import ReactDOM from 'react-dom';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Prism as SyntaxHighlighter } from 'react-syntax-highlighter';
import { oneDark } from 'react-syntax-highlighter/dist/esm/styles/prism';
import { BarChart, Bar, LineChart, Line, AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip as RechartsTooltip, Legend, ResponsiveContainer, PieChart, Pie, Cell } from 'recharts';
import { motion, AnimatePresence, type Variants } from 'framer-motion';
import { type Message, Role, type AnimationStyle, type ResponseVersion, ModelId, ModelOutput, PromptContext, AgenticTrace, AgentStep, CanvasBlockType, ToastMessage, ReasoningMode, ApiKeys, ModelDefinition } from '../types';
import { BotIcon, UserIcon, CopyIcon, RefreshCwIcon, PencilIcon, ThumbsUpIcon, ThumbsDownIcon, InfoIcon, TrashIcon, LinkIcon, CheckIcon, BrainCircuitIcon, ChevronRightIcon, PinIcon, AddToCanvasIcon, ChevronLeftIcon, GoogleIcon, OpenAIIcon, LaptopIcon, AnthropicIcon, TuneIcon, SpinnerIcon, CheckCircle2, Circle, GitBranch, EyeIcon, ServerIcon as ToolIcon, SparklesIcon as SynthesisIcon, ChevronDown, LightbulbIcon, BookText, DownloadIcon, TerminalIcon, PlayIcon, XIcon, SparklesIcon, BracesIcon, ArrowUpRight, SearchIcon, TrendingUpIcon, TrendingDownIcon, ActivityIcon, TargetIcon, AlertTriangleIcon, MoreHorizontal } from './Icons';
import { Tooltip } from './Sidebar';
import { executePythonCode, type ExecutionResult } from '../services/codeExecutionService';
import { detectArtifactKind, getArtifactTitle, type ArtifactKind } from '../services/artifacts';
import { AppWindow, Image as ImageGlyph } from 'lucide-react';
import { createModelIcon, getAllModels } from '../services/modelRegistry';
import { diffWords, type DiffResult } from '../lib/variants';
import { useToast, useSettingsContext } from '../contexts/AppContexts';
import { TextShimmer } from './ui/TextShimmer';
import { InlineAIStatus, WebSearch, WebSearchCitation, EmojiReaction, StreamingResponse, type WebSource } from './ui/rare';
import { ThinkingOrb } from 'thinking-orbs';

const FollowUpSuggestions: React.FC<{
    suggestions: string[];
    onSuggestionClick: (prompt: string) => void;
}> = ({ suggestions, onSuggestionClick }) => {
    const containerVariants: Variants = {
        hidden: { opacity: 0 },
        visible: {
            opacity: 1,
            transition: {
                delayChildren: 0.2,
                staggerChildren: 0.1,
            },
        },
    };

    const itemVariants: Variants = {
        hidden: { opacity: 0, y: 10 },
        visible: {
            opacity: 1,
            y: 0,
            transition: { type: 'spring', stiffness: 300, damping: 20 },
        },
    };

    return (
        <motion.div
            variants={containerVariants}
            initial="hidden"
            animate="visible"
            className="mt-4 pt-2"
        >
            <div className="flex items-center gap-2 text-xs font-semibold text-muted-foreground mb-3">
                <SparklesIcon className="w-3.5 h-3.5 text-primary" />
                <span>Suggested next steps</span>
            </div>
            <div className="flex flex-wrap gap-2">
                {suggestions.map((suggestion, index) => (
                    <motion.button
                        key={index}
                        variants={itemVariants}
                        onClick={() => onSuggestionClick(suggestion)}
                        className="group flex items-center gap-2 text-left px-3 py-2 bg-background border border-border rounded-xl text-sm text-foreground hover:bg-accent hover:border-primary/30 transition-all duration-200 shadow-sm"
                    >
                        <span>{suggestion}</span>
                        <ArrowUpRight className="w-3.5 h-3.5 text-muted-foreground transition-transform transform-gpu group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
                    </motion.button>
                ))}
            </div>
        </motion.div>
    );
};

const formatAxisValue = (value: any): string => {
    if (typeof value !== 'number' || !Number.isFinite(value)) return String(value ?? '');
    const abs = Math.abs(value);
    if (abs >= 1_000_000_000) return `${(value / 1_000_000_000).toFixed(1).replace(/\.0$/, '')}B`;
    if (abs >= 1_000_000) return `${(value / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
    if (abs >= 1_000) return `${(value / 1_000).toFixed(1).replace(/\.0$/, '')}k`;
    return value.toLocaleString();
};

const formatTooltipValue = (value: any): string => {
    if (typeof value === 'number' && Number.isFinite(value)) {
        return value.toLocaleString(undefined, { maximumFractionDigits: 2 });
    }
    return String(value ?? '');
};

const parseNumericValue = (value: unknown): number | null => {
    if (typeof value === 'number' && Number.isFinite(value)) return value;
    if (typeof value !== 'string') return null;
    const trimmed = value.trim();
    if (!trimmed) return null;
    // Match currency, comma-grouped numbers, decimals, percentages, or multiplier suffixes like 11.0x
    if (!/^[+-]?[$€£¥]?\s*\d{1,3}(?:,\d{3})*(?:\.\d+)?[%xX]?$|^[+-]?[$€£¥]?\s*\d+(?:\.\d+)?[%xX]?$/.test(trimmed)) {
        return null;
    }
    const cleaned = trimmed.replace(/[$€£¥,\s%xX]/g, '');
    const parsed = Number(cleaned);
    return Number.isFinite(parsed) ? parsed : null;
};

const normalizeKeyName = (key: string) => key.toLowerCase().replace(/[\s_-]+/g, '');

const matchDataKey = (candidate: string | undefined, availableKeys: string[]): string | undefined => {
    if (!candidate) return undefined;
    if (availableKeys.includes(candidate)) return candidate;
    const normalized = normalizeKeyName(candidate);
    return availableKeys.find(k => normalizeKeyName(k) === normalized);
};

// Custom Tooltip for Recharts
const CustomTooltip: React.FC<any> = ({ active, payload, label }) => {
    if (active && payload && payload.length) {
        return (
            <div className="bg-card/95 backdrop-blur-md border border-border px-3 py-2.5 rounded-xl shadow-lg text-xs">
                {label !== undefined && label !== null && String(label) !== '' && (
                    <p className="font-semibold text-foreground mb-1.5 pb-1 border-b border-border/60">{label}</p>
                )}
                <div className="space-y-1">
                    {payload.map((pld: any, index: number) => (
                        <div key={index} className="flex items-center justify-between gap-4">
                            <span className="flex items-center gap-1.5 text-muted-foreground">
                                <span
                                    className="w-2 h-2 rounded-full flex-shrink-0"
                                    style={{ backgroundColor: pld.color || pld.fill || 'hsl(var(--primary))' }}
                                />
                                <span>{pld.name}</span>
                            </span>
                            <span className="font-semibold tabular-nums text-foreground">
                                {formatTooltipValue(pld.value)}
                            </span>
                        </div>
                    ))}
                </div>
            </div>
        );
    }
    return null;
};

const ChartRenderer: React.FC<{ chartJson: string; isStreaming: boolean; }> = ({ chartJson, isStreaming }) => {
    const trimmedJson = chartJson.trim();
    // Basic heuristic to check for valid JSON structure before parsing
    if (isStreaming && !((trimmedJson.startsWith('{') && trimmedJson.endsWith('}')) || (trimmedJson.startsWith('[') && trimmedJson.endsWith(']')))) {
        return (
            <div className="code-block-wrapper not-prose rounded-xl overflow-hidden border border-zinc-800/80 my-4 bg-[#0D0E12]">
                <div className="flex justify-between items-center px-3.5 py-2 bg-[#14161C] border-b border-white/[0.07]">
                    <p className="font-mono text-[11px] font-medium text-zinc-200">chart-data.json · Streaming…</p>
                </div>
                <SyntaxHighlighter language="json" style={oneDark} customStyle={{ margin: 0, padding: '0.875rem 1rem', background: 'transparent', fontSize: '0.8125rem', lineHeight: '1.65' }} codeTagProps={{ style: { fontFamily: "var(--font-mono), 'JetBrains Mono', monospace", background: 'transparent' } }}>
                    {`${chartJson}█`}
                </SyntaxHighlighter>
            </div>
        );
    }

    try {
        // Strip accidental trailing commas before parsing
        const sanitizedJson = trimmedJson.replace(/,\s*([}\]])/g, '$1');
        const chartData = JSON.parse(sanitizedJson);
        const rawType = String(chartData?.type || 'bar').trim().toLowerCase();
        const chartType =
            rawType === 'column' ? 'bar' :
            rawType === 'donut' || rawType === 'doughnut' ? 'pie' :
            rawType === 'area' ? 'area' :
            rawType === 'pie' ? 'pie' :
            rawType === 'bar' ? 'bar' :
            'line';

        const rawRows: Record<string, any>[] = Array.isArray(chartData?.data) ? chartData.data.filter((d: any) => d && typeof d === 'object') : [];
        const config = chartData?.config || {};

        if (rawRows.length === 0) {
            return (
                <div className="not-prose my-4 p-5 bg-card border border-border rounded-xl text-center">
                    {config.title && <h3 className="text-sm font-semibold text-foreground mb-1">{config.title}</h3>}
                    <p className="text-xs text-muted-foreground">No chart data points available to plot.</p>
                </div>
            );
        }

        const availableKeys = Object.keys(rawRows[0]);
        const xAxisKey =
            matchDataKey(config.xAxisKey || config.xKey || config.categoryKey || config.nameKey, availableKeys) ||
            availableKeys.find(k => parseNumericValue(rawRows[0][k]) === null) ||
            availableKeys[0];

        const nameKey = matchDataKey(config.nameKey, availableKeys) || xAxisKey;

        // Normalize numeric strings into real numbers while keeping xAxisKey/nameKey as labels
        const data = rawRows.map((row) => {
            const next: Record<string, any> = {};
            for (const key of Object.keys(row)) {
                if (key === xAxisKey || (chartType === 'pie' && key === nameKey)) {
                    next[key] = row[key];
                } else {
                    const num = parseNumericValue(row[key]);
                    next[key] = num !== null ? num : row[key];
                }
            }
            return next;
        });

        const rawConfigKeys: string[] = Array.isArray(config.dataKeys)
            ? config.dataKeys
            : Array.isArray(config.yAxisKeys)
                ? config.yAxisKeys
                : Array.isArray(config.series)
                    ? config.series
                    : config.dataKey
                        ? [config.dataKey]
                        : [];

        const matchedConfigKeys = rawConfigKeys
            .map(k => matchDataKey(String(k), availableKeys))
            .filter((k): k is string => Boolean(k));

        const dataKeys = matchedConfigKeys.length > 0
            ? Array.from(new Set(matchedConfigKeys))
            : availableKeys.filter(k => k !== xAxisKey && data.some(row => typeof row[k] === 'number'));

        if (dataKeys.length === 0) {
            return (
                <div className="not-prose my-4 p-5 bg-card border border-border rounded-xl text-center">
                    {config.title && <h3 className="text-sm font-semibold text-foreground mb-1">{config.title}</h3>}
                    <p className="text-xs text-muted-foreground">No numeric data series found to visualize.</p>
                </div>
            );
        }

        // Detect dual-scale series (e.g., AdSpend ~5k vs Revenue ~60k) so both series remain clearly visible
        let useDualAxis = false;
        if (chartType !== 'pie' && dataKeys.length === 2) {
            const max0 = Math.max(...data.map(d => Math.abs(Number(d[dataKeys[0]]) || 0)));
            const max1 = Math.max(...data.map(d => Math.abs(Number(d[dataKeys[1]]) || 0)));
            if (max0 > 0 && max1 > 0 && Math.max(max0, max1) / Math.min(max0, max1) >= 4) {
                useDualAxis = true;
            }
        }

        const COLORS = [
            '#2563eb', // blue-600
            '#10b981', // emerald-500
            '#f59e0b', // amber-500
            '#8b5cf6', // violet-500
            '#ec4899', // pink-500
            '#06b6d4', // cyan-500
        ];

        const chartMargin = {
            top: 12,
            right: useDualAxis ? 8 : 16,
            left: 0,
            bottom: 4,
        };

        const renderChart = () => {
            switch (chartType) {
                case 'bar':
                    return (
                        <BarChart data={data} margin={chartMargin}>
                            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))" strokeOpacity={0.7} />
                            <XAxis dataKey={xAxisKey} stroke="hsl(var(--muted-foreground))" tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 11 }} tickLine={false} axisLine={false} dy={6} />
                            <YAxis
                                yAxisId="left"
                                width={48}
                                tickFormatter={formatAxisValue}
                                stroke={useDualAxis ? COLORS[0] : 'hsl(var(--muted-foreground))'}
                                tick={{ fill: useDualAxis ? COLORS[0] : 'hsl(var(--muted-foreground))', fontSize: 11 }}
                                tickLine={false}
                                axisLine={false}
                            />
                            {useDualAxis && (
                                <YAxis
                                    yAxisId="right"
                                    orientation="right"
                                    width={48}
                                    tickFormatter={formatAxisValue}
                                    stroke={COLORS[1]}
                                    tick={{ fill: COLORS[1], fontSize: 11 }}
                                    tickLine={false}
                                    axisLine={false}
                                />
                            )}
                            <RechartsTooltip content={<CustomTooltip />} cursor={{ fill: 'hsl(var(--accent) / 0.45)' }} />
                            <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '10px' }} iconType="circle" iconSize={8} />
                            {dataKeys.map((key, index) => (
                                <Bar
                                    key={key}
                                    yAxisId={useDualAxis && index === 1 ? 'right' : 'left'}
                                    dataKey={key}
                                    fill={COLORS[index % COLORS.length]}
                                    radius={[5, 5, 0, 0]}
                                    maxBarSize={42}
                                    isAnimationActive={false}
                                />
                            ))}
                        </BarChart>
                    );
                case 'area':
                    return (
                        <AreaChart data={data} margin={chartMargin}>
                            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))" strokeOpacity={0.7} />
                            <XAxis dataKey={xAxisKey} stroke="hsl(var(--muted-foreground))" tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 11 }} tickLine={false} axisLine={false} dy={6} />
                            <YAxis
                                yAxisId="left"
                                width={48}
                                tickFormatter={formatAxisValue}
                                stroke={useDualAxis ? COLORS[0] : 'hsl(var(--muted-foreground))'}
                                tick={{ fill: useDualAxis ? COLORS[0] : 'hsl(var(--muted-foreground))', fontSize: 11 }}
                                tickLine={false}
                                axisLine={false}
                            />
                            {useDualAxis && (
                                <YAxis
                                    yAxisId="right"
                                    orientation="right"
                                    width={48}
                                    tickFormatter={formatAxisValue}
                                    stroke={COLORS[1]}
                                    tick={{ fill: COLORS[1], fontSize: 11 }}
                                    tickLine={false}
                                    axisLine={false}
                                />
                            )}
                            <RechartsTooltip content={<CustomTooltip />} />
                            <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '10px' }} iconType="circle" iconSize={8} />
                            {dataKeys.map((key, index) => (
                                <Area
                                    key={key}
                                    yAxisId={useDualAxis && index === 1 ? 'right' : 'left'}
                                    type="monotone"
                                    dataKey={key}
                                    stroke={COLORS[index % COLORS.length]}
                                    fill={COLORS[index % COLORS.length]}
                                    fillOpacity={0.14}
                                    strokeWidth={2.25}
                                    dot={{ r: 3.5, strokeWidth: 1.5 }}
                                    activeDot={{ r: 6 }}
                                    isAnimationActive={false}
                                />
                            ))}
                        </AreaChart>
                    );
                case 'line':
                    return (
                        <LineChart data={data} margin={chartMargin}>
                            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))" strokeOpacity={0.7} />
                            <XAxis dataKey={xAxisKey} stroke="hsl(var(--muted-foreground))" tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 11 }} tickLine={false} axisLine={false} dy={6} />
                            <YAxis
                                yAxisId="left"
                                width={48}
                                tickFormatter={formatAxisValue}
                                stroke={useDualAxis ? COLORS[0] : 'hsl(var(--muted-foreground))'}
                                tick={{ fill: useDualAxis ? COLORS[0] : 'hsl(var(--muted-foreground))', fontSize: 11 }}
                                tickLine={false}
                                axisLine={false}
                            />
                            {useDualAxis && (
                                <YAxis
                                    yAxisId="right"
                                    orientation="right"
                                    width={48}
                                    tickFormatter={formatAxisValue}
                                    stroke={COLORS[1]}
                                    tick={{ fill: COLORS[1], fontSize: 11 }}
                                    tickLine={false}
                                    axisLine={false}
                                />
                            )}
                            <RechartsTooltip content={<CustomTooltip />} cursor={{ stroke: 'hsl(var(--border))', strokeWidth: 1, strokeDasharray: '3 3' }} />
                            <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '10px' }} iconType="circle" iconSize={8} />
                            {dataKeys.map((key, index) => (
                                <Line
                                    key={key}
                                    yAxisId={useDualAxis && index === 1 ? 'right' : 'left'}
                                    type="monotone"
                                    dataKey={key}
                                    stroke={COLORS[index % COLORS.length]}
                                    strokeWidth={2.5}
                                    dot={{ r: 3.5, strokeWidth: 2, fill: 'hsl(var(--card))' }}
                                    activeDot={{ r: 6, strokeWidth: 0 }}
                                    isAnimationActive={false}
                                />
                            ))}
                        </LineChart>
                    );
                case 'pie':
                    return (
                        <PieChart>
                            <RechartsTooltip content={<CustomTooltip />} />
                            <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '8px' }} iconType="circle" iconSize={8} />
                            <Pie
                                data={data}
                                dataKey={dataKeys[0]}
                                nameKey={nameKey}
                                cx="50%"
                                cy="48%"
                                innerRadius={rawType === 'donut' || rawType === 'doughnut' ? 48 : 0}
                                outerRadius={92}
                                paddingAngle={2}
                                isAnimationActive={false}
                            >
                                {data.map((_entry: any, index: number) => (
                                    <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} stroke="hsl(var(--card))" strokeWidth={2} />
                                ))}
                            </Pie>
                        </PieChart>
                    );
            }
        };

        return (
            <div className="not-prose my-4 p-4 sm:p-5 bg-card border border-border rounded-xl shadow-sm">
                <div className="flex items-center justify-between gap-2 mb-4">
                    <h3 className="!m-0 text-sm sm:text-base font-semibold text-foreground tracking-tight">
                        {config.title || 'Data Visualization'}
                    </h3>
                    <span className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground px-2 py-0.5 rounded-md bg-muted border border-border/70 flex-shrink-0">
                        {useDualAxis ? `${chartType} · dual axis` : chartType}
                    </span>
                </div>
                <div className="w-full h-[290px] sm:h-[310px] min-w-0">
                    <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                        {renderChart()}
                    </ResponsiveContainer>
                </div>
            </div>
        );

    } catch (e) {
        // If we're streaming and parsing fails, show code block
        if (isStreaming) {
            return (
                <div className="code-block-wrapper not-prose rounded-xl overflow-hidden border border-zinc-800/80 my-4 bg-[#0D0E12]">
                    <div className="flex justify-between items-center px-3.5 py-2 bg-[#14161C] border-b border-white/[0.07]">
                        <p className="font-mono text-[11px] font-medium text-zinc-200">chart-data.json · Streaming…</p>
                    </div>
                    <SyntaxHighlighter language="json" style={oneDark} customStyle={{ margin: 0, padding: '0.875rem 1rem', background: 'transparent', fontSize: '0.8125rem', lineHeight: '1.65' }} codeTagProps={{ style: { fontFamily: "var(--font-mono), 'JetBrains Mono', monospace", background: 'transparent' } }}>
                        {`${chartJson}█`}
                    </SyntaxHighlighter>
                </div>
            );
        }
        console.error("Failed to parse chart JSON", e);
        return (
            <div className="not-prose my-4 p-4 border border-red-500/40 bg-red-500/10 rounded-xl">
                <p className="text-red-500 font-semibold text-sm">Error rendering chart</p>
                <p className="text-xs text-red-500/80 mt-1">The chart data could not be parsed as valid JSON.</p>
                <pre className="text-xs mt-2 p-2.5 bg-background border border-border rounded-lg overflow-x-auto whitespace-pre-wrap"><code>{chartJson}</code></pre>
            </div>
        );
    }
};

const METRIC_SPLIT_REGEX = /([$€£¥]?\d+(?:,\d{3})*(?:\.\d+)?(?:%|x)?)/g;
const METRIC_TEST_REGEX = /^[$€£¥]?\d+(?:,\d{3})*(?:\.\d+)?(?:%|x)?$/;

const HighlightNumbers: React.FC<{ text: string }> = ({ text }) => {
    const parts = text.split(METRIC_SPLIT_REGEX);
    return (
        <>
            {parts.map((part, i) =>
                METRIC_TEST_REGEX.test(part)
                    ? <span key={i} className="font-semibold tabular-nums text-foreground">{part}</span>
                    : <React.Fragment key={i}>{part}</React.Fragment>
            )}
        </>
    );
};

// Renders inline bold (**...**), italic (*...*), inline code (`...`), and numeric emphasis without raw Markdown symbols
const FormattedInsightText: React.FC<{ text: string }> = ({ text }) => {
    const tokens = text.split(/(\*\*[^*]+\*\*|__[^_]+__|`[^`]+`|\*[^*\n]+\*)/g);
    return (
        <>
            {tokens.map((token, idx) => {
                if (!token) return null;
                if ((token.startsWith('**') && token.endsWith('**')) || (token.startsWith('__') && token.endsWith('__'))) {
                    return (
                        <strong key={idx} className="font-semibold text-foreground tabular-nums">
                            {token.slice(2, -2)}
                        </strong>
                    );
                }
                if (token.startsWith('`') && token.endsWith('`')) {
                    return (
                        <code key={idx} className="font-mono text-[0.84em] font-medium px-1.5 py-[0.05rem] rounded-[5px] bg-muted text-foreground border border-border/80">
                            {token.slice(1, -1)}
                        </code>
                    );
                }
                if (token.startsWith('*') && token.endsWith('*') && token.length > 2) {
                    return (
                        <em key={idx} className="italic text-foreground/95">
                            <HighlightNumbers text={token.slice(1, -1)} />
                        </em>
                    );
                }
                return <HighlightNumbers key={idx} text={token} />;
            })}
        </>
    );
};

type AnalysisBlock =
    | { type: 'markdown'; content: string }
    | { type: 'subheading'; title: string }
    | { type: 'insights'; items: string[] };

const isTableRowLine = (line: string): boolean => {
    const t = line.trim();
    if (!t) return false;
    return (t.startsWith('|') && t.includes('|', 1)) || /^\|?[\s:-]+\|[\s|:-]+$/.test(t);
};

const parseAnalysisBlocks = (raw: string): AnalysisBlock[] => {
    const lines = raw.split('\n');
    const blocks: AnalysisBlock[] = [];
    let mdBuffer: string[] = [];
    let insightBuffer: string[] = [];

    const flushMd = () => {
        const joined = mdBuffer.join('\n').trim();
        if (joined) {
            blocks.push({ type: 'markdown', content: joined });
        }
        mdBuffer = [];
    };

    const flushInsights = () => {
        if (insightBuffer.length > 0) {
            blocks.push({ type: 'insights', items: [...insightBuffer] });
            insightBuffer = [];
        }
    };

    for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        const trimmed = line.trim();

        // Keep entire Markdown tables intact as a single markdown block
        if (isTableRowLine(trimmed)) {
            flushInsights();
            if (mdBuffer.length > 0 && mdBuffer[mdBuffer.length - 1].trim() !== '') {
                mdBuffer.push('');
            }
            while (i < lines.length && isTableRowLine(lines[i].trim())) {
                mdBuffer.push(lines[i].trim());
                i++;
            }
            mdBuffer.push('');
            i--; // compensate for loop increment
            continue;
        }

        const bulletMatch = trimmed.match(/^[-*•]\s+(.+)$/);
        if (bulletMatch) {
            const bulletBody = bulletMatch[1].trim();
            // Detect heading-only bullets like "- **Performance Metrics:**"
            const headingOnlyMatch = bulletBody.match(/^(?:\*\*|__)([^*_]+?)(?:\*\*|__)\s*:?\s*$/);
            if (headingOnlyMatch) {
                flushMd();
                flushInsights();
                blocks.push({
                    type: 'subheading',
                    title: headingOnlyMatch[1].replace(/:+\s*$/, '').trim(),
                });
                continue;
            }

            flushMd();
            insightBuffer.push(bulletBody);
            continue;
        }

        if (trimmed === '') {
            if (insightBuffer.length > 0) {
                // Keep insight grouping across single blank lines only if the next non-empty line is also a substantive bullet
                let nextNonEmpty = i + 1;
                while (nextNonEmpty < lines.length && lines[nextNonEmpty].trim() === '') {
                    nextNonEmpty++;
                }
                const nextTrimmed = nextNonEmpty < lines.length ? lines[nextNonEmpty].trim() : '';
                const nextIsSubstantiveBullet =
                    /^[-*•]\s+(.+)$/.test(nextTrimmed) &&
                    !/^[-*•]\s+(?:\*\*|__)[^*_]+?(?:\*\*|__)\s*:?\s*$/.test(nextTrimmed);

                if (!nextIsSubstantiveBullet) {
                    flushInsights();
                }
            } else if (mdBuffer.length > 0) {
                mdBuffer.push('');
            }
            continue;
        }

        flushInsights();
        mdBuffer.push(line);
    }

    flushMd();
    flushInsights();
    return blocks;
};

const ANALYSIS_HEADER_REGEX = /(?:^|\n)\s*(?:#{1,4}\s*)?(?:\d+\.\s*)?(?:\*\*|__)?\s*Analysis\s*(?:&|and)\s*Key\s*Observations\s*:?\s*(?:\*\*|__)?\s*:?[ \t]*/i;

const AnalysisPanel: React.FC<{ content: string; components: any }> = ({ content, components }) => {
    // Strip the leading "Analysis & Key Observations" heading cleanly without leaving stray numbers/markdown
    const cleanContent = content.replace(ANALYSIS_HEADER_REGEX, '').trim();
    const blocks = useMemo(() => parseAnalysisBlocks(cleanContent), [cleanContent]);

    return (
        <div className="my-5 space-y-4">
            <div className="flex items-center gap-2.5">
                <div className="p-1.5 bg-muted border border-border rounded-lg">
                    <ActivityIcon className="w-4 h-4 text-foreground" />
                </div>
                <h3 className="!m-0 text-base font-semibold tracking-tight text-foreground">Analysis & Insights</h3>
            </div>

            {blocks.map((block, blockIdx) => {
                if (block.type === 'subheading') {
                    return (
                        <h4
                            key={blockIdx}
                            className="!mt-4 !mb-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground"
                        >
                            {block.title}
                        </h4>
                    );
                }

                if (block.type === 'markdown') {
                    return (
                        <div key={blockIdx} className="prose-custom text-sm leading-relaxed text-foreground/90">
                            <ReactMarkdown remarkPlugins={[remarkGfm]} components={components}>
                                {block.content}
                            </ReactMarkdown>
                        </div>
                    );
                }

                return (
                    <div
                        key={blockIdx}
                        className={`not-prose grid gap-3 ${block.items.length > 1 ? 'grid-cols-1 md:grid-cols-2' : 'grid-cols-1'}`}
                    >
                        {block.items.map((rawText, idx) => {
                            const lowerText = rawText.toLowerCase();
                            let sentiment: 'positive' | 'negative' | 'warning' | 'neutral' = 'neutral';
                            if (['increase', 'growth', 'surge', 'up', 'positive', 'gain', 'high', 'strong', 'rising', 'rises'].some(w => lowerText.includes(w))) {
                                sentiment = 'positive';
                            } else if (['decrease', 'drop', 'down', 'negative', 'loss', 'decline', 'low', 'weak'].some(w => lowerText.includes(w))) {
                                sentiment = 'negative';
                            } else if (['risk', 'warning', 'alert', 'caution', 'issue', 'concern'].some(w => lowerText.includes(w))) {
                                sentiment = 'warning';
                            }

                            // Extract leading "**Title:** body" or "**Title**: body" cleanly
                            const leadMatch = rawText.match(/^(?:\*\*|__)([^*_]+?)(?:\*\*|__)\s*:?\s+([\s\S]+)$/);
                            const cardTitle = leadMatch ? leadMatch[1].replace(/:+\s*$/, '').trim() : null;
                            const cardBody = leadMatch ? leadMatch[2].trim() : rawText;

                            return (
                                <div
                                    key={idx}
                                    className={`p-3.5 rounded-xl border bg-card transition-colors ${
                                        sentiment === 'positive' ? 'border-emerald-500/30' :
                                        sentiment === 'negative' ? 'border-red-500/30' :
                                        sentiment === 'warning' ? 'border-amber-500/30' :
                                        'border-border'
                                    }`}
                                >
                                    <div className="flex items-start gap-3">
                                        <div className={`mt-0.5 p-1.5 rounded-lg border flex-shrink-0 ${
                                            sentiment === 'positive' ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-600 dark:text-emerald-400' :
                                            sentiment === 'negative' ? 'bg-red-500/10 border-red-500/20 text-red-600 dark:text-red-400' :
                                            sentiment === 'warning' ? 'bg-amber-500/10 border-amber-500/20 text-amber-600 dark:text-amber-400' :
                                            'bg-muted border-border text-foreground'
                                        }`}>
                                            {sentiment === 'positive' ? <TrendingUpIcon className="w-3.5 h-3.5" /> :
                                             sentiment === 'negative' ? <TrendingDownIcon className="w-3.5 h-3.5" /> :
                                             sentiment === 'warning' ? <AlertTriangleIcon className="w-3.5 h-3.5" /> :
                                             <TargetIcon className="w-3.5 h-3.5" />}
                                        </div>
                                        <div className="min-w-0 flex-1 text-sm text-foreground/85 leading-relaxed">
                                            {cardTitle && (
                                                <p className="!mt-0 !mb-1 font-semibold text-foreground text-[13px] leading-snug">
                                                    {cardTitle}
                                                </p>
                                            )}
                                            <p className="!m-0 text-[13.5px] leading-relaxed">
                                                <FormattedInsightText text={cardBody} />
                                            </p>
                                        </div>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                );
            })}
        </div>
    );
};

interface ChatMessageProps {
  message: Message;
  messages?: Message[]; // Optional context
  index: number;
  isGenerating: boolean;
  isLastMessage: boolean;
  onSendMessage: (prompt: string) => void;
  onStopGeneration?: () => void;
  onRegenerate: (messageId: string, modelId: ModelId) => void;
  onEditMessage: (messageId: string, newContent: string) => void;
  onDeleteMessage: (messageId: string) => void;
  onPinMessage: (content: string) => void;
  onAddToCanvas: (content: string, type: CanvasBlockType) => void;
  onAiMemorize: (content: string) => void;
  onResponseChange: (messageId: string, modelId: ModelId, newIndex: number) => void;
  onOpenSearchResults: (sources: ResponseVersion['sources']) => void;
  onOpenContextViewer: (context: PromptContext, sources?: ResponseVersion['sources']) => void;
  onOpenHtmlPreview: (content: string) => void;
  activeModels: ModelId[];
  allModels?: ModelDefinition[];
  reasoningMode: ReasoningMode;
  userName: string;
  useRAG: boolean;
  // New prop to handle user message version switching
  onUserVersionChange?: (messageId: string, newVersionIndex: number) => void;
}

const getHostname = (url: string) => {
    try {
        if (url.startsWith('doc://')) return 'Document';
        const hostname = new URL(url).hostname;
        return hostname.replace(/^www\./, '');
    } catch (e) {
        return url.split('/')[0] || url;
    }
}

const InlineCitation: React.FC<{ source: NonNullable<ResponseVersion['sources']>[0]; index?: number }> = ({ source, index }) => {
    const hostname = getHostname(source.url);
    const isDoc = source.url.startsWith('doc://');
    const webSource: WebSource = {
        id: `${source.url}-${index ?? 0}`,
        title: source.title || hostname,
        url: source.url,
        favicon: isDoc ? undefined : `https://www.google.com/s2/favicons?sz=32&domain_url=${hostname}`,
    };

    return (
        <WebSearchCitation
            source={webSource}
            index={index}
            linked={!isDoc}
            className="mx-0.5"
        />
    );
};

const VisualDiff: React.FC<{ oldText: string, newText: string }> = ({ oldText, newText }) => {
    const diffResult = useMemo(() => diffWords(oldText, newText), [oldText, newText]);
    
    return (
        <p className="prose-custom">
            {diffResult.map((part, index) => (
                <span key={index} className={part.added ? 'diff-added' : part.removed ? 'diff-removed' : ''}>
                    {part.value}
                </span>
            ))}
        </p>
    );
};

// Compact card shown in place of a long HTML/SVG code block; the content opens in the artifact panel.
const ArtifactCard: React.FC<{
    kind: ArtifactKind;
    code: string;
    isStreaming: boolean;
    onOpen: () => void;
    onShowCode: () => void;
}> = ({ kind, code, isStreaming, onOpen, onShowCode }) => {
    const title = useMemo(() => getArtifactTitle(code, kind), [code, kind]);
    const lines = code.split('\n').length;
    return (
        <div className="not-prose my-4 flex items-center gap-3 rounded-xl border border-border bg-card p-3 pr-2 shadow-sm" data-testid="artifact-card">
            <div className="flex size-11 flex-shrink-0 items-center justify-center rounded-lg border border-border bg-muted">
                {isStreaming
                    ? <SpinnerIcon className="w-4 h-4 animate-spin text-muted-foreground" />
                    : kind === 'svg' ? <ImageGlyph className="w-5 h-5 text-muted-foreground" /> : <AppWindow className="w-5 h-5 text-muted-foreground" />}
            </div>
            <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-foreground">{isStreaming ? `Writing ${title}...` : title}</p>
                <p className="text-xs text-muted-foreground">
                    {kind === 'svg' ? 'SVG image' : 'Interactive page'} · {lines} line{lines === 1 ? '' : 's'}
                    {!isStreaming && (
                        <>
                            {' · '}
                            <button type="button" onClick={onShowCode} className="underline underline-offset-2 hover:text-foreground">View code</button>
                        </>
                    )}
                </p>
            </div>
            <button
                type="button"
                onClick={onOpen}
                disabled={isStreaming}
                className="min-h-[36px] rounded-lg bg-primary px-3.5 text-xs font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
            >
                Open
            </button>
        </div>
    );
};

const StreamingCodeBlock: React.FC<{
    language: string;
    filename: string | null;
    code: string;
    isStreaming: boolean;
    onOpenHtmlPreview: (content: string) => void;
}> = ({ language, filename, code, isStreaming, onOpenHtmlPreview }) => {
    const { showToast } = useToast();
    const { apiKeys } = useSettingsContext();
    const [copied, setCopied] = useState(false);
    const [isCollapsed, setIsCollapsed] = useState(false);
    const [isRunning, setIsRunning] = useState(false);
    const [execResult, setExecResult] = useState<ExecutionResult | null>(null);
    const scrollRef = useRef<HTMLDivElement>(null);
    const isHtml = language.toLowerCase() === 'html' || language.toLowerCase() === 'svg';
    const isPython = language.toLowerCase() === 'python';

    useEffect(() => {
        if (isStreaming && scrollRef.current && !isCollapsed) {
            scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
        }
    }, [code, isStreaming, isCollapsed]);

    const handleCopy = () => {
        navigator.clipboard.writeText(code);
        setCopied(true);
        showToast({ message: 'Copied to clipboard', type: 'success', icon: <CopyIcon className="w-5 h-5 text-green-500"/> });
        setTimeout(() => setCopied(false), 2000);
    };
    
    const handleRunCode = async () => {
        setIsRunning(true);
        setExecResult(null);
        try {
            const result = await executePythonCode(code);
            setExecResult(result);
        } catch(error) {
            setExecResult({ stdout: '', stderr: error instanceof Error ? error.message : 'An unknown error occurred.' });
        } finally {
            setIsRunning(false);
        }
    };

    const lineCount = useMemo(() => (code ? code.split('\n').length : 0), [code]);
    const displayLabel = filename || (language && language !== 'text' ? language : 'plain text');
    const artifactKind = useMemo(() => detectArtifactKind(language, code), [language, code]);
    const [showArtifactCode, setShowArtifactCode] = useState(false);

    if (artifactKind && !showArtifactCode) {
        return (
            <ArtifactCard
                kind={artifactKind}
                code={code}
                isStreaming={isStreaming}
                onOpen={() => onOpenHtmlPreview(code)}
                onShowCode={() => setShowArtifactCode(true)}
            />
        );
    }

    return (
        <div className="code-block-wrapper not-prose my-4 rounded-xl overflow-hidden border border-zinc-800/80 dark:border-zinc-800 bg-[#0D0E12] shadow-sm">
            <div className="flex items-center justify-between gap-2 px-3.5 py-2 bg-[#14161C] border-b border-white/[0.07]">
                <button
                    type="button"
                    onClick={() => setIsCollapsed(!isCollapsed)}
                    className="flex items-center gap-2 min-w-0 text-left group/hdr"
                    aria-expanded={!isCollapsed}
                >
                    <ChevronDown
                        className={`w-3.5 h-3.5 text-zinc-400 group-hover/hdr:text-zinc-200 transition-transform duration-200 flex-shrink-0 ${
                            isCollapsed ? '-rotate-90' : ''
                        }`}
                    />
                    <span className="font-mono text-[11px] font-medium tracking-wide text-zinc-200 truncate">
                        {displayLabel}
                    </span>
                    {lineCount > 1 && (
                        <span className="hidden sm:inline font-mono text-[10px] text-zinc-500 tabular-nums flex-shrink-0">
                            {lineCount} lines
                        </span>
                    )}
                </button>
                <div className="flex items-center gap-1 flex-shrink-0">
                    {isHtml && (
                        <button
                            type="button"
                            onClick={(e) => {
                                e.stopPropagation();
                                onOpenHtmlPreview(code);
                            }}
                            className="inline-flex items-center gap-1.5 px-2 py-1 text-[11px] font-medium rounded-md text-zinc-300 hover:text-white hover:bg-white/[0.08] transition-colors whitespace-nowrap"
                        >
                            Preview
                        </button>
                    )}
                    {isPython && (
                        <button
                            type="button"
                            onClick={(e) => {
                                e.stopPropagation();
                                handleRunCode();
                            }}
                            disabled={isRunning}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium rounded-md bg-emerald-500/15 text-emerald-300 border border-emerald-500/25 hover:bg-emerald-500/25 transition-colors disabled:opacity-50 whitespace-nowrap"
                        >
                            {isRunning ? (
                                <SpinnerIcon className="w-3 h-3 animate-spin" />
                            ) : (
                                <PlayIcon className="w-3 h-3" />
                            )}
                            <span>{isRunning ? 'Running' : 'Run'}</span>
                        </button>
                    )}
                    <button
                        type="button"
                        onClick={(e) => {
                            e.stopPropagation();
                            handleCopy();
                        }}
                        className={`inline-flex items-center gap-1.5 px-2 py-1 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap ${
                            copied
                                ? 'text-emerald-400 bg-emerald-500/10'
                                : 'text-zinc-300 hover:text-white hover:bg-white/[0.08]'
                        }`}
                    >
                        {copied ? <CheckIcon className="w-3.5 h-3.5" /> : <CopyIcon className="w-3.5 h-3.5" />}
                        <span>{copied ? 'Copied' : 'Copy'}</span>
                    </button>
                </div>
            </div>
            <AnimatePresence initial={false}>
                {!isCollapsed && (
                    <motion.div
                        key="content"
                        initial="collapsed"
                        animate="open"
                        exit="collapsed"
                        variants={{
                            open: { opacity: 1, height: 'auto' },
                            collapsed: { opacity: 0, height: 0 },
                        }}
                        transition={{ duration: 0.22, ease: [0.04, 0.62, 0.23, 0.98] }}
                        className="overflow-hidden"
                    >
                        <div ref={scrollRef} className="overflow-x-auto overflow-y-auto max-h-[440px]">
                            <SyntaxHighlighter
                                language={language === 'text' ? 'plaintext' : language}
                                style={oneDark}
                                customStyle={{
                                    margin: 0,
                                    padding: '0.875rem 1rem',
                                    background: 'transparent',
                                    fontSize: '0.8125rem',
                                    lineHeight: '1.65',
                                }}
                                codeTagProps={{
                                    style: {
                                        fontFamily: "var(--font-mono), 'JetBrains Mono', 'Fira Code', monospace",
                                        background: 'transparent',
                                    },
                                }}
                            >
                                {isStreaming ? `${code}█` : code}
                            </SyntaxHighlighter>
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>
            {execResult && !isCollapsed && (
                <div className="border-t border-white/[0.07] bg-[#090A0D] px-4 py-3">
                    <h4
                        className={`flex items-center gap-1.5 text-[11px] font-mono font-semibold uppercase tracking-wider ${
                            execResult.stderr ? 'text-red-400' : 'text-emerald-400'
                        }`}
                    >
                        <TerminalIcon className="w-3.5 h-3.5" />
                        {execResult.stderr ? 'stderr' : 'stdout'}
                    </h4>
                    <pre className="mt-1.5 text-xs text-zinc-200 font-mono whitespace-pre-wrap max-h-44 overflow-y-auto !p-0 !m-0 !bg-transparent">
                        <code>{execResult.stderr || execResult.stdout || '(No output)'}</code>
                    </pre>
                </div>
            )}
        </div>
    );
};

const MarkdownTable: React.FC<PropsWithChildren<{ showToast: (options: Omit<ToastMessage, 'id'>) => void }>> = ({ children, showToast }) => {
    const tableRef = useRef<HTMLTableElement>(null);
    const [copied, setCopied] = useState(false);

    const getTableAsCSV = useCallback(() => {
        const table = tableRef.current;
        if (!table) return '';
        const rows = Array.from((table as HTMLTableElement).querySelectorAll('tr'));
        return rows.map(row => {
            const cols = Array.from(row.querySelectorAll('th, td'));
            return cols.map(col => {
                let text = (col as HTMLElement).innerText;
                if (text.includes(',') || text.includes('\n') || text.includes('"')) {
                    text = `"${text.replace(/"/g, '""')}"`;
                }
                return text;
            }).join(',');
        }).join('\n');
    }, []);

    const handleCopy = useCallback(() => {
        const csv = getTableAsCSV();
        if (csv) {
            navigator.clipboard.writeText(csv);
            setCopied(true);
            showToast({ message: 'Table copied as CSV', type: 'success', icon: <CopyIcon className="w-5 h-5 text-green-500"/> });
            setTimeout(() => setCopied(false), 2000);
        }
    }, [getTableAsCSV, showToast]);

    const handleExport = useCallback(() => {
        const csv = getTableAsCSV();
        if (csv) {
            const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
            const link = document.createElement('a');
            const url = URL.createObjectURL(blob);
            link.setAttribute('href', url);
            link.setAttribute('download', `table-export-${Date.now()}.csv`);
            link.style.visibility = 'hidden';
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            URL.revokeObjectURL(url);
        }
    }, [getTableAsCSV]);

    return (
        <div className="table-wrapper group relative my-4 overflow-hidden rounded-lg border border-border bg-background">
            <div className="absolute right-2 top-2 z-10 flex items-center gap-1 rounded-full border border-border bg-background/80 p-1 opacity-100 sm:opacity-0 backdrop-blur-sm transition-opacity duration-200 sm:group-hover:opacity-100">
                <Tooltip content="Copy as CSV" side="top">
                    <button onClick={handleCopy} className="p-1.5 sm:p-1 text-muted-foreground hover:text-foreground" aria-label="Copy table as CSV">
                        {copied ? <CheckIcon className="w-4 h-4 text-green-500" /> : <CopyIcon className="w-4 h-4" />}
                    </button>
                </Tooltip>
                 <Tooltip content="Export as CSV" side="top">
                    <button onClick={handleExport} className="p-1.5 sm:p-1 text-muted-foreground hover:text-foreground" aria-label="Export table as CSV">
                        <DownloadIcon className="w-4 h-4" />
                    </button>
                </Tooltip>
            </div>
            <div className="overflow-x-auto">
                <table ref={tableRef}>
                    {children}
                </table>
            </div>
        </div>
    );
};

const CollapsibleCodeGroup: React.FC<{
    title?: string;
    codeBlocks: string[];
    isStreaming: boolean;
    onOpenHtmlPreview: (content: string) => void;
}> = ({ title = "Code Snippets", codeBlocks, isStreaming, onOpenHtmlPreview }) => {
    const [isOpen, setIsOpen] = useState(true);

    return (
        <div className="my-4 rounded-lg border border-border bg-muted/30 overflow-hidden">
            <button
                onClick={() => setIsOpen(!isOpen)}
                className="w-full flex items-center justify-between px-4 py-2 text-sm font-medium text-foreground hover:bg-muted/50 transition-colors"
            >
                <div className="flex items-center gap-2">
                    <BracesIcon className="w-4 h-4 text-primary" />
                    <span>{title} ({codeBlocks.length})</span>
                </div>
                <ChevronDown className={`w-5 h-5 transition-transform duration-300 ${isOpen ? 'rotate-180' : ''}`} />
            </button>
            <AnimatePresence initial={false}>
                {isOpen && (
                    <motion.div
                        initial="collapsed" animate="open" exit="collapsed"
                        variants={{ open: { opacity: 1, height: "auto" }, collapsed: { opacity: 0, height: 0 } }}
                        transition={{ duration: 0.3, ease: [0.04, 0.62, 0.23, 0.98] }}
                        className="overflow-hidden"
                    >
                        <div className="p-2 sm:p-4 border-t border-border/50">
                            {codeBlocks.map((block, index) => {
                                const match = /```(\S*)\n([\s\S]*?)```/.exec(block);
                                if (!match) return null;
                                const langInfo = match[1] || '';
                                const code = match[2] || '';
                                const infoParts = langInfo.split(':');
                                const language = infoParts[0] || 'text';
                                const filename = infoParts.length > 1 ? infoParts.slice(1).join(':') : null;

                                return (
                                    <div key={index} className={index > 0 ? "mt-4" : ""}>
                                        <StreamingCodeBlock
                                            language={language}
                                            filename={filename}
                                            code={code}
                                            isStreaming={isStreaming && index === codeBlocks.length - 1}
                                            onOpenHtmlPreview={onOpenHtmlPreview}
                                        />
                                    </div>
                                );
                            })}
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>
        </div>
    );
};

const ContentRenderer: React.FC<{
    content: string;
    isStreaming: boolean;
    sources?: ResponseVersion['sources'];
    onOpenHtmlPreview: (content: string) => void;
}> = ({ content, isStreaming, sources, onOpenHtmlPreview }) => {
    const { showToast } = useToast();

    const components = useMemo(() => ({
        a: ({ node, ...props }: any) => {
            const href = props.href || '';
            if (href.startsWith('#citation-')) {
                const index = parseInt(href.substring(10), 10) - 1;
                if (sources && !isNaN(index) && sources[index]) {
                    return <InlineCitation source={sources[index]} index={index + 1} />;
                }
            }
            return <a {...props} target="_blank" rel="noopener noreferrer" />;
        },
        table: (props: any) => <MarkdownTable {...props} showToast={showToast} />,
        pre: ({ children }: any) => {
            const childArray = React.Children.toArray(children);
            const firstChild = childArray[0] as React.ReactElement<{ className?: string; children?: React.ReactNode }> | undefined;
            if (React.isValidElement(firstChild)) {
                const className = firstChild.props?.className || '';
                const rawCode = firstChild.props?.children;
                const codeString = (Array.isArray(rawCode) ? rawCode.join('') : String(rawCode ?? '')).replace(/\n$/, '');
                const match = /language-(\S+)/.exec(className);
                const langInfo = match ? match[1] : '';
                const infoParts = langInfo.split(':');
                const language = infoParts[0] || 'text';
                const filename = infoParts.length > 1 ? infoParts.slice(1).join(':') : null;
                return (
                    <StreamingCodeBlock
                        language={language}
                        filename={filename}
                        code={codeString}
                        isStreaming={isStreaming}
                        onOpenHtmlPreview={onOpenHtmlPreview}
                    />
                );
            }
            return <pre className="overflow-x-auto rounded-xl border border-border bg-muted/60 p-4 text-xs font-mono">{children}</pre>;
        },
        code: ({ node, className, children, ...props }: any) => (
            <code
                className="font-mono text-[0.84em] font-medium px-1.5 py-[0.1rem] rounded-[5px] bg-muted/90 text-foreground border border-border/80 break-words"
                {...props}
            >
                {children}
            </code>
        ),
    }), [sources, showToast, isStreaming, onOpenHtmlPreview]);
    
    const renderedParts = useMemo(() => {
        const parts = content.split(/(```[\s\S]*?```)/g);
        const processed = [];
        let i = 0;
        while (i < parts.length) {
            let currentPart = parts[i];
            
            // 1. Handle Charts explicitly (json:chart OR json with chart structure)
            if (currentPart.startsWith('```')) {
                const jsonMatch = currentPart.match(/^```(json:chart|json)\s*([\s\S]*?)\s*```$/i);
                if (jsonMatch) {
                    const jsonContent = jsonMatch[2];
                    const looksLikeChart = /"type"\s*:\s*"(bar|line|pie|area|column|donut|doughnut)"/i.test(jsonContent) && /"data"\s*:\s*\[/.test(jsonContent);
                    
                    if (jsonMatch[1].toLowerCase() === 'json:chart' || looksLikeChart) {
                        processed.push({ type: 'chart', block: currentPart, content: jsonContent });
                        i++;
                        continue;
                    }
                }
                
                // 2. Handle Code Blocks (grouping logic)
                const codeGroup = [];
                codeGroup.push(currentPart);
                
                let nextIndex = i + 1;
                let groupEndIndex = i;

                while (nextIndex < parts.length) {
                    const nextPart = parts[nextIndex];
                    // Skip pure whitespace between code blocks
                    if (nextPart.trim() === '') {
                        nextIndex++;
                        continue;
                    }
                    
                    // If next is a code block (and NOT a chart), group it
                    if (nextPart.startsWith('```')) {
                         const nextJsonMatch = nextPart.match(/^```(json:chart|json)\s*([\s\S]*?)\s*```$/i);
                         const nextLooksLikeChart = nextJsonMatch && (/json:chart/i.test(nextJsonMatch[1]) || (/"type"\s*:\s*"(bar|line|pie|area|column|donut|doughnut)"/i.test(nextJsonMatch[2]) && /"data"\s*:\s*\[/.test(nextJsonMatch[2])));
                         
                         if (!nextLooksLikeChart) {
                            codeGroup.push(nextPart);
                            groupEndIndex = nextIndex;
                            nextIndex++;
                         } else {
                             break;
                         }
                    } else {
                        break;
                    }
                }
                
                if (codeGroup.length > 1) {
                    processed.push({ type: 'group', blocks: codeGroup });
                    i = groupEndIndex + 1;
                } else {
                    processed.push({ type: 'code', block: currentPart });
                    i++;
                }
            } else {
                // 3. Handle Text
                if(currentPart.trim()) {
                    processed.push({ type: 'text', text: currentPart });
                }
                i++;
            }
        }
        return processed;
    }, [content]);

    return (
        <div className="prose-custom text-[13.5px] leading-[1.6] sm:text-[15px] sm:leading-7">
            {renderedParts.map((part, index) => {
                if (part.type === 'text') {
                    const processedText = part.text.replace(/\[(\d+)\]/g, `[source](#citation-${'$1'})`);
                    
                    // Detect Analysis Section Header
                    const headerMatch = processedText.match(ANALYSIS_HEADER_REGEX);
                    if (headerMatch && headerMatch.index !== undefined) {
                        const splitPoint = headerMatch.index;
                        if (splitPoint > 0) {
                            const before = processedText.substring(0, splitPoint);
                            const analysis = processedText.substring(splitPoint);
                            return (
                                <React.Fragment key={index}>
                                    <ReactMarkdown remarkPlugins={[remarkGfm]} components={components}>{before}</ReactMarkdown>
                                    <AnalysisPanel content={analysis} components={components} />
                                </React.Fragment>
                            );
                        }
                        return <AnalysisPanel key={index} content={processedText} components={components} />;
                    }

                    const hasCitations = Boolean(sources && sources.length > 0 && /\[(\d+)\]/.test(part.text));
                    const hasMarkdownTable = part.text.split('\n').some(line => isTableRowLine(line));
                    const hasExtendedMarkdown = /(?:^|\n)(?:----|___|\*\*\*|####\s|-\s\[[ xX]\])|~~.+~~/.test(part.text);

                    // Use RareUI StreamingResponse for smooth blur-to-sharp word streaming on prose blocks
                    if (!hasCitations && !hasMarkdownTable && !hasExtendedMarkdown) {
                        const isLastTextSegment = index === renderedParts.length - 1;
                        return (
                            <StreamingResponse
                                key={index}
                                text={part.text}
                                status={isStreaming && isLastTextSegment ? 'streaming' : 'done'}
                                actions={false}
                                speed={22}
                                className="not-prose text-[13.5px] leading-[1.6] sm:text-[15px] sm:leading-[1.75] text-foreground my-2 first:mt-0 last:mb-0"
                            />
                        );
                    }

                    return (
                        <React.Fragment key={index}>
                            <ReactMarkdown remarkPlugins={[remarkGfm]} components={components}>{processedText}</ReactMarkdown>
                        </React.Fragment>
                    );
                }
                if (part.type === 'chart') {
                    return <ChartRenderer key={index} chartJson={part.content} isStreaming={isStreaming} />;
                }
                if (part.type === 'code') {
                    return <ReactMarkdown key={index} components={components}>{part.block}</ReactMarkdown>;
                }
                if (part.type === 'group') {
                    return (
                        <CollapsibleCodeGroup
                            key={index}
                            codeBlocks={part.blocks}
                            isStreaming={isStreaming}
                            onOpenHtmlPreview={onOpenHtmlPreview}
                        />
                    );
                }
                return null;
            })}
        </div>
    );
};

const ModelDisplay: React.FC<{ modelId: ModelId; allModels?: ModelDefinition[] }> = ({ modelId, allModels: providedModels }) => {
    const { openRouterModels } = useSettingsContext();
    const allModels = useMemo(() => (providedModels && providedModels.length > 0 ? providedModels : getAllModels([], openRouterModels)), [providedModels, openRouterModels]);
    const modelInfo = useMemo(() => allModels.find(m => m.id === modelId), [allModels, modelId]);
  
    if (!modelInfo) {
      const shortLabel = modelId.replace(/^openrouter\//i, '').split('/').pop() || modelId;
      return (
        <div className="flex items-center gap-2 whitespace-nowrap min-w-0">
          {createModelIcon('', modelId, 'w-4 h-4 flex-shrink-0')}
          <span className="truncate">{shortLabel}</span>
        </div>
      );
    }
  
    return (
      <div className="flex items-center gap-2 whitespace-nowrap min-w-0">
        {React.cloneElement(modelInfo.icon, { className: "w-4 h-4 flex-shrink-0" })}
        <span className="truncate">{modelInfo.name}</span>
      </div>
    );
};

const parseToolDisplayName = (toolName?: string): { server: string | null; command: string } => {
    const raw = (toolName || '').trim();
    if (!raw) return { server: null, command: 'Tool call' };
    const slashIdx = raw.indexOf('/');
    if (slashIdx !== -1) {
        const server = raw.slice(0, slashIdx).trim();
        const command = raw.slice(slashIdx + 1).trim();
        return { server: server || null, command: command || raw };
    }
    return { server: null, command: raw };
};

const summarizeToolInput = (raw?: string): string | null => {
    const trimmed = (raw || '').trim();
    if (!trimmed || trimmed === '{}' || trimmed === 'null') return null;
    try {
        const parsed = JSON.parse(trimmed);
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
            const entries = Object.entries(parsed).filter(([, v]) => v !== undefined && v !== null && v !== '');
            if (entries.length === 0) return null;
            return entries
                .slice(0, 3)
                .map(([k, v]) => {
                    const formatted = typeof v === 'string'
                        ? `"${v.length > 36 ? `${v.slice(0, 36)}…` : v}"`
                        : typeof v === 'object'
                            ? JSON.stringify(v).slice(0, 32)
                            : String(v);
                    return `${k}: ${formatted}`;
                })
                .join(' · ');
        }
    } catch {
        // Fallback to trimmed snippet
    }
    const oneLine = trimmed.replace(/\s+/g, ' ');
    return oneLine.length > 64 ? `${oneLine.slice(0, 64)}…` : oneLine;
};

const formatPayloadSize = (text?: string): string | null => {
    if (!text) return null;
    const bytes = new Blob([text]).size;
    if (bytes < 1024) return `${bytes} B`;
    return `${(bytes / 1024).toFixed(1)} KB`;
};

const formatJsonOrText = (raw?: string): string => {
    if (!raw) return '';
    const trimmed = raw.trim();
    if (!trimmed) return '';
    try {
        const parsed = JSON.parse(trimmed);
        return JSON.stringify(parsed, null, 2);
    } catch {
        return trimmed;
    }
};

const isObservationError = (step?: AgentStep): boolean => {
    if (!step) return false;
    const thought = (step.thought || '').toLowerCase();
    const obs = (step.observation || '').trim();
    return thought.includes('returned an error') || /^error:/i.test(obs);
};

interface PairedTraceRow {
    id: string;
    kind: 'tool' | 'step';
    step: AgentStep;
    observationStep?: AgentStep;
    status: 'running' | 'done' | 'error';
    mergedStep: AgentStep;
}

const pairTraceSteps = (steps: AgentStep[], isGenerating: boolean): PairedTraceRow[] => {
    const rows: PairedTraceRow[] = [];
    const consumed = new Set<number>();

    for (let i = 0; i < steps.length; i++) {
        if (consumed.has(i)) continue;
        const step = steps[i];

        if (step.type === 'tool') {
            let matchIdx = -1;
            for (let j = i + 1; j < steps.length; j++) {
                if (consumed.has(j)) continue;
                const candidate = steps[j];
                if (candidate.type === 'observation' && (!candidate.toolName || !step.toolName || candidate.toolName === step.toolName)) {
                    matchIdx = j;
                    break;
                }
                if (candidate.type === 'tool' && candidate.toolName === step.toolName) {
                    break;
                }
            }

            if (matchIdx !== -1) {
                consumed.add(matchIdx);
                const obsStep = steps[matchIdx];
                const errored = isObservationError(obsStep);
                rows.push({
                    id: `tool-${i}-${matchIdx}`,
                    kind: 'tool',
                    step,
                    observationStep: obsStep,
                    status: errored ? 'error' : 'done',
                    mergedStep: {
                        ...step,
                        observation: obsStep.observation ?? step.observation,
                        thought: errored ? obsStep.thought : step.thought,
                    },
                });
            } else {
                rows.push({
                    id: `tool-${i}`,
                    kind: 'tool',
                    step,
                    status: isGenerating ? 'running' : 'done',
                    mergedStep: step,
                });
            }
        } else {
            const errored = step.type === 'observation' && isObservationError(step);
            rows.push({
                id: `step-${i}`,
                kind: 'step',
                step,
                status: errored ? 'error' : 'done',
                mergedStep: step,
            });
        }
    }

    return rows;
};

const TraceStepDetailModal: React.FC<{ step: AgentStep | null; onClose: () => void }> = ({ step, onClose }) => {
    const hasInput = Boolean(step?.toolInput && step.toolInput.trim() && step.toolInput.trim() !== '{}');
    const hasOutput = Boolean(step?.observation && step.observation.trim());
    const [activeTab, setActiveTab] = useState<'output' | 'input'>('output');
    const [copiedField, setCopiedField] = useState<'output' | 'input' | null>(null);

    useEffect(() => {
        if (!step) return;
        setActiveTab(hasOutput ? 'output' : 'input');
        setCopiedField(null);
    }, [step, hasOutput]);

    useEffect(() => {
        if (!step) return;
        const onKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') onClose();
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [step, onClose]);

    if (!step) return null;

    const { server, command } = parseToolDisplayName(step.toolName);
    const errored = isObservationError(step);
    const formattedInput = formatJsonOrText(step.toolInput);
    const formattedOutput = formatJsonOrText(step.observation);
    const outputSize = formatPayloadSize(step.observation);

    const handleCopyPayload = async (field: 'output' | 'input', value: string) => {
        try {
            await navigator.clipboard.writeText(value);
            setCopiedField(field);
            setTimeout(() => setCopiedField(null), 1600);
        } catch {
            // Clipboard unavailable
        }
    };

    const showTabs = hasInput && hasOutput;
    const isGenericBoilerplate =
        Boolean(step.thought) &&
        (/^(Executing MCP tool|Received result from)\s+"/i.test(step.thought || ''));

    return ReactDOM.createPortal(
        <div
            className="fixed inset-0 bg-black/60 backdrop-blur-[2px] z-[80] flex items-end sm:items-center justify-center p-0 sm:p-4"
            onClick={onClose}
            role="dialog"
            aria-modal="true"
            aria-label="Tool execution inspector"
        >
            <div
                onClick={(e) => e.stopPropagation()}
                className="bg-card w-full sm:max-w-xl rounded-t-2xl sm:rounded-2xl border border-border shadow-2xl flex flex-col max-h-[82dvh] overflow-hidden"
            >
                <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-border flex-shrink-0">
                    <div className="min-w-0">
                        <h3 className="font-mono text-sm sm:text-[15px] font-semibold text-foreground truncate">
                            {step.toolName ? command : step.type.replace(/_/g, ' ').replace(/\b\w/g, (l) => l.toUpperCase())}
                        </h3>
                        <div className="flex items-center flex-wrap gap-1.5 text-xs text-muted-foreground mt-1 tabular-nums">
                            {server && (
                                <>
                                    <span>{server}</span>
                                    <span aria-hidden="true">·</span>
                                </>
                            )}
                            <span className={errored ? 'text-red-600 dark:text-red-400 font-medium' : hasOutput ? 'text-emerald-600 dark:text-emerald-400 font-medium' : ''}>
                                {errored ? 'Failed' : hasOutput ? 'Succeeded' : 'Executed'}
                            </span>
                            {outputSize && (
                                <>
                                    <span aria-hidden="true">·</span>
                                    <span>{outputSize}</span>
                                </>
                            )}
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        aria-label="Close inspector"
                        className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-muted-foreground hover:text-foreground hover:bg-accent transition-colors shrink-0"
                    >
                        <XIcon className="w-4 h-4" />
                    </button>
                </div>

                {showTabs && (
                    <div className="flex items-center justify-between gap-2 px-5 py-2.5 border-b border-border/70 bg-muted/30 flex-shrink-0">
                        <div className="inline-flex items-center gap-1 p-0.5 rounded-lg bg-muted border border-border/60">
                            <button
                                type="button"
                                onClick={() => setActiveTab('output')}
                                className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                                    activeTab === 'output'
                                        ? 'bg-background text-foreground shadow-xs'
                                        : 'text-muted-foreground hover:text-foreground'
                                }`}
                            >
                                Output
                            </button>
                            <button
                                type="button"
                                onClick={() => setActiveTab('input')}
                                className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                                    activeTab === 'input'
                                        ? 'bg-background text-foreground shadow-xs'
                                        : 'text-muted-foreground hover:text-foreground'
                                }`}
                            >
                                Arguments
                            </button>
                        </div>
                        <button
                            type="button"
                            onClick={() => handleCopyPayload(activeTab, activeTab === 'output' ? formattedOutput : formattedInput)}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-accent transition-colors whitespace-nowrap"
                        >
                            {copiedField === activeTab ? (
                                <>
                                    <CheckIcon className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                                    <span>Copied</span>
                                </>
                            ) : (
                                <>
                                    <CopyIcon className="w-3.5 h-3.5" />
                                    <span>Copy</span>
                                </>
                            )}
                        </button>
                    </div>
                )}

                <div className="p-4 sm:p-5 space-y-4 overflow-y-auto flex-1 min-h-0">
                    {step.thought && !isGenericBoilerplate && (
                        <div>
                            <p className="text-xs font-medium text-muted-foreground mb-1.5">Summary</p>
                            <p className="text-sm text-foreground/90 leading-relaxed">{step.thought}</p>
                        </div>
                    )}

                    {showTabs ? (
                        <pre className="text-xs font-mono leading-relaxed bg-muted/60 border border-border/70 p-3.5 rounded-xl overflow-x-auto whitespace-pre-wrap break-words text-foreground/90">
                            <code>{activeTab === 'output' ? formattedOutput : formattedInput}</code>
                        </pre>
                    ) : (
                        <>
                            {hasInput && (
                                <div>
                                    <div className="flex items-center justify-between mb-1.5">
                                        <p className="text-xs font-medium text-muted-foreground">Arguments</p>
                                        <button
                                            type="button"
                                            onClick={() => handleCopyPayload('input', formattedInput)}
                                            className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground transition-colors"
                                        >
                                            {copiedField === 'input' ? <CheckIcon className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" /> : <CopyIcon className="w-3.5 h-3.5" />}
                                            <span>{copiedField === 'input' ? 'Copied' : 'Copy'}</span>
                                        </button>
                                    </div>
                                    <pre className="text-xs font-mono leading-relaxed bg-muted/60 border border-border/70 p-3.5 rounded-xl overflow-x-auto whitespace-pre-wrap break-words text-foreground/90">
                                        <code>{formattedInput}</code>
                                    </pre>
                                </div>
                            )}
                            {hasOutput && (
                                <div>
                                    <div className="flex items-center justify-between mb-1.5">
                                        <p className="text-xs font-medium text-muted-foreground">Output</p>
                                        <button
                                            type="button"
                                            onClick={() => handleCopyPayload('output', formattedOutput)}
                                            className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground transition-colors"
                                        >
                                            {copiedField === 'output' ? <CheckIcon className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" /> : <CopyIcon className="w-3.5 h-3.5" />}
                                            <span>{copiedField === 'output' ? 'Copied' : 'Copy'}</span>
                                        </button>
                                    </div>
                                    <pre className="text-xs font-mono leading-relaxed bg-muted/60 border border-border/70 p-3.5 rounded-xl overflow-x-auto whitespace-pre-wrap break-words text-foreground/90">
                                        <code>{formattedOutput}</code>
                                    </pre>
                                </div>
                            )}
                            {!hasInput && !hasOutput && (
                                <p className="text-sm text-muted-foreground">No additional payload data was recorded for this step.</p>
                            )}
                        </>
                    )}
                </div>
            </div>
        </div>,
        document.body
    );
};

const AgenticTraceDisplay: React.FC<{ trace: AgenticTrace; onStepClick: (step: AgentStep) => void; isGenerating?: boolean }> = ({ trace, onStepClick, isGenerating = false }) => {
    const pairedRows = useMemo(() => pairTraceSteps(trace.steps, isGenerating), [trace.steps, isGenerating]);

    const getStepMeta = (step: AgentStep) => {
        switch (step.type) {
            case 'plan':
                return { title: 'Planning', icon: <GitBranch className="w-3.5 h-3.5 text-muted-foreground" /> };
            case 'observation':
                return { title: 'Observation', icon: <EyeIcon className="w-3.5 h-3.5 text-muted-foreground" /> };
            case 'synthesis':
                return { title: 'Synthesizing', icon: <SynthesisIcon className="w-3.5 h-3.5 text-muted-foreground" /> };
            case 'final':
                return { title: 'Final Answer', icon: <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" /> };
            case 'knowledge_retrieval':
                return { title: 'Knowledge Retrieval', icon: <BookText className="w-3.5 h-3.5 text-muted-foreground" /> };
            case 'brainstorming':
                return { title: 'Brainstorming', icon: <LightbulbIcon className="w-3.5 h-3.5 text-muted-foreground" /> };
            case 'goal_formulation':
                return { title: 'Goal Formulation', icon: <PencilIcon className="w-3.5 h-3.5 text-muted-foreground" /> };
            case 'selection_review':
                return { title: 'Selection & Review', icon: <CheckCircle2 className="w-3.5 h-3.5 text-muted-foreground" /> };
            default:
                return {
                    title: step.type.replace(/_/g, ' ').replace(/\b\w/g, (l) => l.toUpperCase()),
                    icon: <GitBranch className="w-3.5 h-3.5 text-muted-foreground" />,
                };
        }
    };

    if (pairedRows.length === 0) return null;

    return (
        <div className="rounded-xl border border-border/80 bg-card/60 divide-y divide-border/60 overflow-hidden">
            {pairedRows.map((row) => {
                if (row.kind === 'tool') {
                    const { server, command } = parseToolDisplayName(row.step.toolName);
                    const argPreview = summarizeToolInput(row.step.toolInput);
                    const payloadSize = formatPayloadSize(row.observationStep?.observation);
                    const statusLabel =
                        row.status === 'running'
                            ? 'Running'
                            : row.status === 'error'
                                ? 'Error'
                                : payloadSize || 'Done';

                    return (
                        <button
                            key={row.id}
                            type="button"
                            onClick={() => onStepClick(row.mergedStep)}
                            className="group w-full min-h-[44px] text-left px-3 py-2.5 flex items-center gap-2.5 hover:bg-accent/50 active:bg-accent/70 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60"
                        >
                            <span className="shrink-0 flex items-center justify-center w-5 h-5" aria-hidden="true">
                                {row.status === 'running' ? (
                                    <SpinnerIcon className="w-3.5 h-3.5 animate-spin text-muted-foreground" />
                                ) : row.status === 'error' ? (
                                    <AlertTriangleIcon className="w-3.5 h-3.5 text-red-600 dark:text-red-400" />
                                ) : (
                                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                                )}
                            </span>
                            <div className="flex-1 min-w-0">
                                <div className="flex items-baseline gap-1.5 min-w-0">
                                    <span className="font-mono text-[12.5px] sm:text-[13px] font-medium text-foreground truncate">
                                        {command}
                                    </span>
                                    {server && (
                                        <span className="text-[11.5px] text-muted-foreground shrink-0 truncate max-w-[110px]">
                                            · {server}
                                        </span>
                                    )}
                                </div>
                                {argPreview && (
                                    <p className="font-mono text-[11.5px] text-muted-foreground/85 truncate mt-0.5">
                                        {argPreview}
                                    </p>
                                )}
                            </div>
                            <div className="shrink-0 flex items-center gap-1 text-[11.5px] tabular-nums">
                                <span
                                    className={
                                        row.status === 'error'
                                            ? 'text-red-600 dark:text-red-400 font-medium'
                                            : row.status === 'running'
                                                ? 'text-muted-foreground'
                                                : 'text-muted-foreground/80'
                                    }
                                >
                                    {statusLabel}
                                </span>
                                <ChevronRightIcon className="w-3.5 h-3.5 text-muted-foreground/50 group-hover:text-foreground group-hover:translate-x-0.5 transition-all" />
                            </div>
                        </button>
                    );
                }

                const { title, icon } = getStepMeta(row.step);
                return (
                    <button
                        key={row.id}
                        type="button"
                        onClick={() => onStepClick(row.mergedStep)}
                        className="group w-full min-h-[42px] text-left px-3 py-2.5 flex items-start gap-2.5 hover:bg-accent/50 active:bg-accent/70 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60"
                    >
                        <span className="shrink-0 flex items-center justify-center w-5 h-5 mt-0.5" aria-hidden="true">
                            {icon}
                        </span>
                        <div className="flex-1 min-w-0">
                            <p className="text-[13px] font-medium text-foreground truncate">{title}</p>
                            {row.step.thought && (
                                <p className="text-xs text-muted-foreground line-clamp-2 mt-0.5 leading-relaxed">
                                    {row.step.thought}
                                </p>
                            )}
                        </div>
                        <ChevronRightIcon className="w-3.5 h-3.5 mt-1 shrink-0 text-muted-foreground/50 group-hover:text-foreground group-hover:translate-x-0.5 transition-all" />
                    </button>
                );
            })}
        </div>
    );
};

const ModernSpinner: React.FC = () => (
    <div className="w-4 h-4">
        <svg className="animate-spin-slow" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
            <path d="M12 2.5C17.2467 2.5 21.5 6.75329 21.5 12" stroke="hsl(var(--primary))" strokeWidth="2.5" strokeLinecap="round"/>
        </svg>
    </div>
);

interface GenerationStatusProps {
    liveStatus?: string;
    useRAG: boolean;
    reasoningMode?: ReasoningMode;
    agenticTrace?: AgenticTrace;
    thinkingContent?: string;
    sourcesCount?: number;
    modelName?: string;
}

const GenerationStatus: React.FC<GenerationStatusProps> = ({
    liveStatus,
    useRAG,
    reasoningMode,
    agenticTrace,
    thinkingContent,
    sourcesCount = 0,
    modelName,
}) => {
    const resolvedMessage = useMemo(() => {
        if (liveStatus && liveStatus.trim()) {
            return liveStatus.trim();
        }
        const steps = agenticTrace?.steps || [];
        if (steps.length > 0) {
            const latest = steps[steps.length - 1];
            if (latest.type === 'tool') {
                const shortTool = latest.toolName?.split('/').pop()?.trim() || latest.toolName || 'tool';
                return `Running tool: ${shortTool}...`;
            }
            if (latest.type === 'observation') {
                const shortTool = latest.toolName?.split('/').pop()?.trim() || 'tool';
                return `Synthesizing result from ${shortTool}...`;
            }
            if (latest.type === 'plan') {
                return 'Executing reasoning plan...';
            }
        }
        if (thinkingContent && thinkingContent.trim().length > 0) {
            return 'Reasoning through the problem...';
        }
        if (sourcesCount > 0) {
            return `Reviewing ${sourcesCount} source${sourcesCount === 1 ? '' : 's'}...`;
        }
        if (useRAG) {
            return 'Searching web and attached documents...';
        }
        if (reasoningMode === 'analyst') {
            return 'Analyzing data...';
        }
        if (reasoningMode === 'agentic') {
            return 'Planning multi-step reasoning...';
        }
        return modelName ? `Connecting to ${modelName}...` : 'Waiting for response...';
    }, [liveStatus, agenticTrace, thinkingContent, sourcesCount, useRAG, reasoningMode, modelName]);

    const startRef = useRef<number>(Date.now());

    return (
        <InlineAIStatus
            status={resolvedMessage}
            sourceCount={sourcesCount}
            startTime={startRef.current}
        />
    );
};

const SourceCard: React.FC<{ source: NonNullable<ResponseVersion['sources']>[0]; index: number }> = ({ source, index }) => {
    const hostname = getHostname(source.url);
    const isDoc = source.url.startsWith('doc://');
    const faviconUrl = isDoc ? null : `https://www.google.com/s2/favicons?sz=32&domain_url=${hostname}`;

    return (
        <a 
            href={source.url} 
            target="_blank" 
            rel="noopener noreferrer" 
            className="flex items-center gap-3 p-2 rounded-lg bg-background border border-border hover:border-primary/30 hover:bg-accent/50 transition-all duration-200 group max-w-xs min-w-0"
        >
            <div className="flex-shrink-0 w-8 h-8 rounded-full bg-muted flex items-center justify-center text-xs font-medium text-muted-foreground border border-border/50">
                {isDoc ? <BookText className="w-4 h-4" /> : faviconUrl ? <img src={faviconUrl} alt="" className="w-4 h-4 rounded-sm" /> : <LinkIcon className="w-4 h-4" />}
            </div>
            <div className="flex-1 min-w-0">
                <p className="text-xs font-medium text-foreground truncate group-hover:text-primary transition-colors">{source.title || hostname}</p>
                <p className="text-[10px] text-muted-foreground truncate">{hostname}</p>
            </div>
        </a>
    );
};

const SourcesDisplay: React.FC<{ sources: NonNullable<ResponseVersion['sources']> }> = ({ sources }) => {
    const [isOpen, setIsOpen] = useState(true);
    
    if (!sources || sources.length === 0) return null;
    
    return (
        <div className="mb-4 mt-1">
            <button 
                onClick={() => setIsOpen(!isOpen)}
                className="flex items-center gap-2 text-xs font-semibold text-muted-foreground hover:text-primary transition-colors uppercase tracking-wider mb-2"
            >
                <SearchIcon className="w-3 h-3" /> 
                {sources.length} Sources Found
                <ChevronDown className={`w-3 h-3 transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`} />
            </button>
            <AnimatePresence initial={false}>
                {isOpen && (
                    <motion.div 
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: 'auto', opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.2, ease: 'easeInOut' }}
                        className="overflow-hidden"
                    >
                        <div className="flex flex-wrap gap-2 pb-1">
                            {sources.map((source, i) => (
                                <SourceCard key={i} source={source} index={i} />
                            ))}
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>
        </div>
    );
};

const ThinkingDisplay: React.FC<{ title: string; children: React.ReactNode; isGenerating: boolean; isLastMessage: boolean; hasStartedFinalAnswer: boolean; flush?: boolean; }> = ({ title, children, isGenerating, isLastMessage, hasStartedFinalAnswer, flush = false }) => {
    const { theme } = useSettingsContext();
    const isActivelyThinking = isGenerating && isLastMessage && !hasStartedFinalAnswer;
    const isToolActivity = /mcp|tool/i.test(title);

    const [isOpen, setIsOpen] = useState(isActivelyThinking);
    const [elapsedTime, setElapsedTime] = useState(0);
    const [finalTime, setFinalTime] = useState<number | null>(null);

    const startTimeRef = useRef<number | null>(null);
    const frameRef = useRef<number | null>(null);
    const wasActivelyThinkingRef = useRef(isActivelyThinking);
    const wasGeneratingRef = useRef(isGenerating && isLastMessage);
    const scrollBodyRef = useRef<HTMLDivElement>(null);

    const isDarkMode = useMemo(() => {
        if (theme === 'auto') {
            return typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: dark)').matches;
        }
        return theme === 'nexus' || theme.endsWith('-dark');
    }, [theme]);

    useEffect(() => {
        const tick = () => {
            if (startTimeRef.current) {
                setElapsedTime(Math.floor((Date.now() - startTimeRef.current) / 1000));
                frameRef.current = requestAnimationFrame(tick);
            }
        };

        const stopTimer = () => {
            if (frameRef.current) {
                cancelAnimationFrame(frameRef.current);
                frameRef.current = null;
            }
            if (startTimeRef.current !== null) {
                const secs = Math.max(1, Math.round((Date.now() - startTimeRef.current) / 1000));
                setFinalTime(secs);
                startTimeRef.current = null;
            }
        };

        if (isActivelyThinking) {
            if (!wasActivelyThinkingRef.current) {
                setIsOpen(true);
                setFinalTime(null);
                setElapsedTime(0);
                startTimeRef.current = Date.now();
            } else if (startTimeRef.current === null) {
                startTimeRef.current = Date.now();
            }
            if (!frameRef.current && startTimeRef.current !== null) {
                frameRef.current = requestAnimationFrame(tick);
            }
        } else {
            // Auto-collapse immediately when thinking stops (either final answer started streaming or generation ended)
            if (wasActivelyThinkingRef.current) {
                stopTimer();
                setIsOpen(false);
            } else if (!isGenerating && wasGeneratingRef.current) {
                setIsOpen(false);
            }
        }

        wasActivelyThinkingRef.current = isActivelyThinking;
        wasGeneratingRef.current = isGenerating && isLastMessage;

        return () => {
            if (frameRef.current) {
                cancelAnimationFrame(frameRef.current);
                frameRef.current = null;
            }
        };
    }, [isActivelyThinking, isGenerating, isLastMessage]);

    // Keep the latest thought lines visible while actively thinking
    useEffect(() => {
        if (isActivelyThinking && isOpen && scrollBodyRef.current) {
            scrollBodyRef.current.scrollTop = scrollBodyRef.current.scrollHeight;
        }
    }, [children, isActivelyThinking, isOpen]);

    const getTitleText = () => {
        if (isActivelyThinking) {
            if (isToolActivity) return `${title}...`;
            return elapsedTime > 0 ? `Thinking... (${elapsedTime}s)` : 'Thinking...';
        }
        if (isToolActivity) {
            return title;
        }
        if (finalTime !== null) {
            return `Thought for ${finalTime}s`;
        }
        const cleaned = title.replace(/\.\.\.$/, '').trim();
        return !cleaned || /^thinking$/i.test(cleaned) ? 'Thought process' : cleaned;
    };

    return (
        <div className="w-full" data-slot="thinking-display" data-state={isActivelyThinking ? 'thinking' : 'done'}>
            <button
                type="button"
                onClick={() => setIsOpen((prev) => !prev)}
                className="group inline-flex max-w-full items-center gap-2 py-1 pr-2 rounded-md text-[13px] sm:text-[13.5px] font-medium text-muted-foreground hover:text-foreground transition-colors select-none tabular-nums"
                aria-expanded={isOpen}
            >
                {isActivelyThinking ? (
                    <span className="inline-flex items-center justify-center shrink-0">
                        <ThinkingOrb
                            state={isToolActivity ? 'weaving' : 'solving'}
                            size={20}
                            theme={isDarkMode ? 'dark' : 'light'}
                        />
                    </span>
                ) : isToolActivity ? (
                    <ToolIcon className="w-4 h-4 shrink-0 text-muted-foreground group-hover:text-foreground transition-colors" />
                ) : (
                    <BrainCircuitIcon className="w-4 h-4 shrink-0 text-muted-foreground group-hover:text-foreground transition-colors" />
                )}
                <span className={`truncate ${isActivelyThinking ? 'animate-shimmer text-transparent bg-clip-text bg-gradient-to-r from-muted-foreground via-foreground to-muted-foreground' : 'text-muted-foreground group-hover:text-foreground transition-colors'}`}>
                    {getTitleText()}
                </span>
                <ChevronDown className={`w-3.5 h-3.5 shrink-0 text-muted-foreground/70 group-hover:text-foreground transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`} />
            </button>
            <AnimatePresence initial={false}>
                {isOpen && (
                    <motion.div
                        key="content"
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        exit={{ opacity: 0, height: 0 }}
                        transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                        className="overflow-hidden"
                    >
                        <div
                            ref={scrollBodyRef}
                            className={`${
                                flush
                                    ? 'mt-2'
                                    : 'mt-1.5 ml-[7px] pl-3.5 border-l border-border/60 py-0.5'
                            } ${isActivelyThinking ? 'max-h-72 overflow-y-auto' : ''}`}
                        >
                            {children}
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>
        </div>
    );
};

const ResponseNavigation: React.FC<{
    currentIndex: number;
    total: number;
    onPrev: () => void;
    onNext: () => void;
}> = ({ currentIndex, total, onPrev, onNext }) => (
    <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground select-none bg-background/50 backdrop-blur-sm rounded-full px-2 py-0.5 border border-border/50 shadow-sm">
        <button 
            onClick={onPrev} 
            disabled={currentIndex === 0}
            className="p-1 hover:text-foreground disabled:opacity-30 transition-colors"
        >
            <ChevronLeftIcon className="w-3.5 h-3.5" />
        </button>
        <span className="min-w-[2.5rem] text-center">{currentIndex + 1} / {total}</span>
        <button 
            onClick={onNext} 
            disabled={currentIndex === total - 1}
            className="p-1 hover:text-foreground disabled:opacity-30 transition-colors"
        >
            <ChevronRightIcon className="w-3.5 h-3.5" />
        </button>
    </div>
);

// Module scope so its identity is stable across the per-chunk re-renders of a streaming message.
const ActionButton = React.forwardRef<HTMLButtonElement, { onClick?: () => void; 'aria-label': string; children: React.ReactNode; disabled?: boolean; className?: string }>(
  ({ onClick, children, disabled, className = '', 'aria-label': ariaLabel }, ref) => (
    <button ref={ref} type="button" aria-label={ariaLabel} onClick={onClick} className={`min-w-[36px] min-h-[36px] sm:min-w-0 sm:min-h-0 flex items-center justify-center p-1.5 text-muted-foreground hover:bg-muted rounded-md disabled:opacity-50 disabled:cursor-not-allowed transition-all duration-150 active:scale-90 ${className}`} disabled={disabled}>
      {children}
    </button>
  )
);
ActionButton.displayName = 'ActionButton';

const ChatMessageComponent: React.FC<ChatMessageProps> = ({ message, isGenerating, isLastMessage, onRegenerate, onEditMessage, onDeleteMessage, onPinMessage, onAddToCanvas, onAiMemorize, onResponseChange, onOpenSearchResults, onOpenContextViewer, onOpenHtmlPreview, activeModels, allModels: providedModels, reasoningMode, onSendMessage, onStopGeneration, useRAG, onUserVersionChange }) => {
  const { showToast } = useToast();
  const { animationStyle, showThinkingAnimation, openRouterModels } = useSettingsContext();
  const isModel = message.role === Role.Model;
  const [isEditing, setIsEditing] = useState(false);
  const [activeTraceStep, setActiveTraceStep] = useState<AgentStep | null>(null);
  
  const activeVersionIndex = message.activeVersionIndex ?? 0;
  const userContent = !isModel && message.content && message.content.length > 0
      ? message.content[Math.min(activeVersionIndex, message.content.length - 1)]
      : '';
  const [editedContent, setEditedContent] = useState(userContent);

  useEffect(() => {
      if (!isModel) {
          setEditedContent(userContent);
      }
  }, [userContent, isModel]);

  const allModels = useMemo(() => (providedModels && providedModels.length > 0 ? providedModels : getAllModels([], openRouterModels)), [providedModels, openRouterModels]);
  const modelInfoMap = useMemo(() => new Map(allModels.map(m => [m.id, m])), [allModels]);

  const modelOutputs = useMemo(() => message.modelOutputs ? Object.entries(message.modelOutputs) as [ModelId, ModelOutput][] : [], [message.modelOutputs]);

  const [activeModelTab, setActiveModelTab] = useState<ModelId | null>(modelOutputs.length > 0 ? modelOutputs[0][0] : null);
  const [feedback, setFeedback] = useState<'up' | 'down' | null>(null);
  const [isMobileMoreOpen, setIsMobileMoreOpen] = useState(false);
  const mobileMoreRef = useRef<HTMLDivElement>(null);

  const handleFeedback = (rating: 'up' | 'down') => {
    setFeedback((prev) => (prev === rating ? null : rating));
  };

  useEffect(() => {
    if (!isMobileMoreOpen) return;
    const handleOutsideClick = (e: MouseEvent | TouchEvent) => {
      if (mobileMoreRef.current && !mobileMoreRef.current.contains(e.target as Node)) {
        setIsMobileMoreOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('touchstart', handleOutsideClick);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('touchstart', handleOutsideClick);
    };
  }, [isMobileMoreOpen]);
  
  useEffect(() => {
    if (!activeModelTab && modelOutputs.length > 0) {
        setActiveModelTab(modelOutputs[0][0]);
    }
  }, [modelOutputs, activeModelTab]);

  const activeModelOutput = activeModelTab ? message.modelOutputs?.[activeModelTab] : null;
  const activeResponseIndex = activeModelOutput?.activeResponseIndex ?? 0;
  const responses = activeModelOutput?.responses || [];
  const activeResponse = responses[activeResponseIndex];

  const isEffectivelyGenerating = isModel && (isGenerating || activeResponse?.status === 'generating');
  
  const rawContent = (activeResponse?.content ?? []).join('');
  
  const { finalContent, agenticTrace, thinkingContent } = useMemo(() => {
    let currentContent = rawContent;
    let trace: AgenticTrace | null = null;
    let thinking: string | null = null;

    const allThoughts: string[] = [];

    // Extract ALL complete [OLLAMA_THINKING]...[/OLLAMA_THINKING] blocks (multi-round tool calls emit multiple blocks)
    currentContent = currentContent.replace(/\[OLLAMA_THINKING\]([\s\S]*?)\[\/OLLAMA_THINKING\]\s*\n*/g, (_match, thoughtBlock: string) => {
        const cleaned = thoughtBlock.trim();
        if (cleaned) allThoughts.push(cleaned);
        return '';
    });

    // Handle an in-progress unclosed [OLLAMA_THINKING]... block while still streaming
    const incompleteOllamaMatch = currentContent.match(/\[OLLAMA_THINKING\]([\s\S]*)$/);
    if (incompleteOllamaMatch && incompleteOllamaMatch.index !== undefined) {
        if (incompleteOllamaMatch[1]) {
            allThoughts.push(incompleteOllamaMatch[1]);
        }
        currentContent = currentContent.substring(0, incompleteOllamaMatch.index);
    }

    // Extract ALL complete <think>...</think> blocks
    const completeThinkRegex = /<think>([\s\S]*?)<\/think>\s*\n*/gi;
    currentContent = currentContent.replace(completeThinkRegex, (_match, thoughtContent: string) => {
        const cleaned = thoughtContent.trim();
        if (cleaned) allThoughts.push(cleaned);
        return '';
    });

    // Handle an in-progress unclosed <think>... block while still streaming
    const incompleteThinkMatch = currentContent.match(/<think>([\s\S]*)$/i);
    if (incompleteThinkMatch && incompleteThinkMatch.index !== undefined) {
        if (incompleteThinkMatch[1]) {
            allThoughts.push(incompleteThinkMatch[1]);
        }
        currentContent = currentContent.substring(0, incompleteThinkMatch.index);
    }

    // Defensively strip any stray/orphaned thinking tags so markers can never leak into rendered prose
    currentContent = currentContent
        .replace(/\[\/?OLLAMA_THINKING\]/g, '')
        .replace(/<\/?think>/gi, '');

    if (allThoughts.length > 0) {
        thinking = allThoughts.join('\n\n');
    }

    if (reasoningMode === 'agentic') {
        const traceRegex = /\[AGENT_TRACE\]([\s\S]*?)(?:\[\/AGENT_TRACE\]\s*\n*|$)/s;
        const traceMatch = currentContent.match(traceRegex);
        if (traceMatch) {
            currentContent = currentContent.replace(traceRegex, '');
            const traceJsonString = traceMatch[1];
            if (traceJsonString) {
                try {
                    const parsed = JSON.parse(traceJsonString);
                    if (parsed && Array.isArray(parsed.steps)) {
                        trace = parsed;
                    }
                } catch (e) {
                    const partialJson = traceJsonString.substring(0, traceJsonString.lastIndexOf('}') + 1);
                    if (partialJson) {
                        try {
                            const parsed = JSON.parse(partialJson);
                            if (parsed && Array.isArray(parsed.steps)) {
                                trace = parsed;
                            }
                        } catch (e2) { /* Ignore final parse error */ }
                    }
                }
            }
        }
    }
    
    if (!trace && activeResponse?.agenticTrace) {
        trace = activeResponse.agenticTrace;
    }

    return { finalContent: currentContent, agenticTrace: trace, thinkingContent: thinking };
  }, [rawContent, activeResponse?.agenticTrace, reasoningMode]);

  
  const wasWebSearchUsed = isModel && !isEffectivelyGenerating && activeResponse?.generationMetadata?.useWebSearch && activeResponse.sources && activeResponse.sources.length > 0;
  const sources = activeResponse?.sources || [];
  
  const handleCopy = () => {
    const contentToCopy = isModel ? finalContent || '' : userContent;
    navigator.clipboard.writeText(contentToCopy);
    showToast({ message: 'Copied to clipboard', type: 'success', icon: <CopyIcon className="w-5 h-5 text-green-500"/> });
  };

  const handleRegenerate = () => {
    if (activeModelTab) {
        onRegenerate(message.id, activeModelTab);
    }
  };
  
  const handlePin = () => {
    const contentToPin = isModel ? finalContent || '' : userContent;
    onPinMessage(contentToPin);
  };
  
  const handleAddToCanvas = () => {
    const content = finalContent || '';
    const type: CanvasBlockType = content.includes('``') ? 'code' : 'paragraph';
    onAddToCanvas(content, type);
  };

  const handleAiMemorize = () => {
    const contentToMemorize = isModel ? finalContent || '' : userContent;
    onAiMemorize(contentToMemorize);
  };

  const handleStartEdit = () => {
    setEditedContent(userContent);
    setIsEditing(true);
  };
  
  const handleCancelEdit = () => {
    setIsEditing(false);
  };

  const handleSaveEdit = () => {
    // Always allow saving if content is different, to create a new branch
    if (editedContent.trim() !== userContent.trim() || message.attachment) {
        onEditMessage(message.id, editedContent.trim());
    }
    setIsEditing(false);
  };

  
  // Only show skeleton if completely empty and not thinking
  const showSkeleton = showThinkingAnimation && isEffectivelyGenerating && rawContent.length === 0 && !agenticTrace && !thinkingContent;
  
  const getGlowClass = (provider: string | undefined) => {
    switch(provider?.toLowerCase()) {
        case 'google': return 'model-icon-glow-google';
        case 'openai': return 'model-icon-glow-openai';
        case 'anthropic': return 'model-icon-glow-anthropic';
        case 'meta': return 'model-icon-glow-meta';
        case 'mistral': return 'model-icon-glow-mistral';
        case 'ollama': return 'model-icon-glow-ollama';
        default: return 'model-icon-glow-default';
    }
  };
  
  let modelIdToDisplay: ModelId | null = null;
  if (isModel) {
      if (activeModelTab) {
          modelIdToDisplay = activeModelTab;
      } else if (modelOutputs.length > 0) {
          modelIdToDisplay = modelOutputs[0][0];
      }
  }
  const modelInfo = modelIdToDisplay ? modelInfoMap.get(modelIdToDisplay) : null;
  const iconGlowClass = isModel ? getGlowClass(modelInfo?.provider) : 'user-icon-glow';
  const iconContainerClass = `relative flex-shrink-0 w-8 h-8 rounded-full flex items-center justify-center transition-all ${isModel ? 'bg-background' : 'bg-accent'} ${iconGlowClass}`;
  
  const iconElement = (
      <div className={iconContainerClass}>
        {isEffectivelyGenerating && isLastMessage && (
            <div className="absolute inset-[-3px] rounded-full border-2 border-t-transparent border-primary animate-spin" />
        )}
        {isModel ? (
           modelInfo
             ? React.cloneElement(modelInfo.icon, { className: "w-5 h-5" })
             : modelIdToDisplay
               ? createModelIcon('', modelIdToDisplay, 'w-5 h-5')
               : <BotIcon className="w-5 h-5 text-primary-foreground" />
       ) : <UserIcon className="w-5 h-5 text-accent-foreground" />}
     </div>
  );

  const tooltipContent = useMemo(() => {
    if (!isModel || !modelInfo) return null;
    
    return (
      <div className="text-left font-normal text-xs p-2 space-y-1.5 w-52">
        <div className="flex items-center gap-2">
            {React.cloneElement(modelInfo.icon, { className: "w-5 h-5" })}
            <div>
                <p className="font-bold text-foreground">{modelInfo.name}</p>
                <p className="text-muted-foreground -mt-0.5">{modelInfo.provider}</p>
            </div>
        </div>
        <div className="pt-1.5 mt-1.5 border-t border-border/50">
          {isEffectivelyGenerating && isLastMessage ? (
            <>
              <p><strong>Status:</strong> <span className="text-amber-400">Generating...</span></p>
            </>
          ) : activeResponse?.metadata ? (
            <>
               <p><strong>Status:</strong> <span className="text-green-400">Complete</span></p>
               <p><strong>Time:</strong> {(activeResponse.metadata.timeTakenMs / 1000).toFixed(2)}s</p>
            </>
          ) : <p><strong>Status:</strong> <span className="text-green-400">Complete</span></p>}
        </div>
      </div>
    );
}, [isModel, modelInfo, isEffectivelyGenerating, isLastMessage, activeResponse]);

  const previousResponse = activeModelTab ? message.previousModelOutputs?.[activeModelTab]?.responses?.[0] : undefined;
  const showDiff = previousResponse && activeResponse && !isEffectivelyGenerating;
  
  const renderActions = () => (
      <div className="flex flex-wrap items-center gap-1 opacity-100">
        {!isModel && !isEditing && (
            <Tooltip content="Edit">
                <ActionButton onClick={handleStartEdit} aria-label="Edit message" className="hover:text-blue-400">
                    <PencilIcon className="w-4 h-4" />
                </ActionButton>
            </Tooltip>
        )}

        <Tooltip content="Copy">
            <ActionButton onClick={handleCopy} aria-label="Copy message" className="hover:text-primary">
                <CopyIcon className="w-4 h-4" />
            </ActionButton>
        </Tooltip>

        {isModel && activeModelOutput && (
            <Tooltip content="Regenerate">
                <ActionButton onClick={handleRegenerate} aria-label="Regenerate response" className="hover:text-primary">
                    <RefreshCwIcon className="w-4 h-4" />
                </ActionButton>
            </Tooltip>
        )}
        
        <div className="h-4 w-px bg-border/50 mx-1"></div>

        <Tooltip content="Pin to Memory">
            <ActionButton onClick={handlePin} aria-label="Pin message to memory" className="hover:text-amber-500">
                <PinIcon className="w-4 h-4" />
            </ActionButton>
        </Tooltip>
        <Tooltip content="Memorize with AI">
            <ActionButton onClick={handleAiMemorize} aria-label="Let AI process and add this to memory" className="hover:text-purple-400">
                <BrainCircuitIcon className="w-4 h-4" />
            </ActionButton>
        </Tooltip>
        {isModel && (
            <Tooltip content="Add to Canvas">
                <ActionButton onClick={handleAddToCanvas} aria-label="Add to Canvas" className="hover:text-primary">
                    <AddToCanvasIcon className="w-4 h-4" />
                </ActionButton>
            </Tooltip>
        )}
        
        <div className="h-4 w-px bg-border/50 mx-1"></div>
        
        {isModel && (
            <>
                <Tooltip content="Good response">
                    <ActionButton
                        onClick={() => handleFeedback('up')}
                        aria-label="Good response"
                        className={feedback === 'up' ? 'text-emerald-500 bg-emerald-500/10' : 'hover:text-emerald-500'}
                    >
                        <ThumbsUpIcon className="w-4 h-4" />
                    </ActionButton>
                </Tooltip>
                <Tooltip content="Bad response">
                    <ActionButton
                        onClick={() => handleFeedback('down')}
                        aria-label="Bad response"
                        className={feedback === 'down' ? 'text-red-500 bg-red-500/10' : 'hover:text-red-500'}
                    >
                        <ThumbsDownIcon className="w-4 h-4" />
                    </ActionButton>
                </Tooltip>
                <div className="h-4 w-px bg-border/50 mx-1"></div>
            </>
        )}
        {isEffectivelyGenerating ? (
             <Tooltip content="Stop Generation">
                <ActionButton onClick={() => onStopGeneration?.()} aria-label="Stop generation" className="hover:text-red-500 text-red-500">
                    <div className="w-3 h-3 bg-current rounded-sm" />
                </ActionButton>
            </Tooltip>
        ) : (
            <Tooltip content="Delete">
                <ActionButton onClick={() => onDeleteMessage(message.id)} aria-label="Delete message" disabled={isEffectivelyGenerating} className="hover:text-red-500">
                    <TrashIcon className="w-4 h-4" />
                </ActionButton>
            </Tooltip>
        )}
      </div>
  );

  return (
    <div className={`group flex flex-col sm:flex-row items-stretch sm:items-start gap-2 sm:gap-4 max-w-4xl mx-auto`}>
        {/* Desktop left avatar column (hidden on mobile so prose spans full viewport width) */}
        <div className="hidden sm:flex flex-col items-center sticky top-2 z-10">
           {isModel && tooltipContent ? (
                <Tooltip content={tooltipContent} side="right" sideOffset={8}>
                    {iconElement}
                </Tooltip>
            ) : iconElement}
        </div>

      <div className={`relative w-full min-w-0 ${!isModel ? 'flex flex-col items-end sm:block' : ''}`}>
        <TraceStepDetailModal step={activeTraceStep} onClose={() => setActiveTraceStep(null)} />
        
        {!isModel && message.content && message.content.length > 1 && (
            <div className="flex items-center justify-end mb-1">
                <ResponseNavigation 
                    currentIndex={activeVersionIndex}
                    total={message.content.length}
                    onPrev={() => onUserVersionChange && onUserVersionChange(message.id, Math.max(0, activeVersionIndex - 1))}
                    onNext={() => onUserVersionChange && onUserVersionChange(message.id, Math.min(message.content.length - 1, activeVersionIndex + 1))}
                />
            </div>
        )}

        {isModel && (
            <div className="flex items-center justify-between gap-2 border-b border-border/70 mb-3 text-sm font-medium">
                <div className="flex items-center gap-1 overflow-x-auto hide-scrollbar min-w-0">
                    {modelOutputs.map(([modelId, _]) => (
                        <button
                            key={modelId}
                            onClick={() => setActiveModelTab(modelId)}
                            className={`px-1.5 sm:px-3 py-2 border-b-2 -mb-px transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 ${activeModelTab === modelId ? 'border-primary text-foreground sm:text-primary' : 'border-transparent text-muted-foreground hover:text-foreground'}`}
                        >
                            <ModelDisplay modelId={modelId} allModels={allModels} />
                            {isEffectivelyGenerating && isLastMessage && activeModelTab === modelId && (
                                <span className="sm:hidden w-3 h-3 rounded-full border-2 border-primary border-t-transparent animate-spin shrink-0" />
                            )}
                        </button>
                    ))}
                </div>
                
                {activeModelTab && responses.length > 1 && (
                    <div className="pr-1 flex-shrink-0">
                        <ResponseNavigation 
                            currentIndex={activeResponseIndex} 
                            total={responses.length} 
                            onPrev={() => onResponseChange(message.id, activeModelTab!, Math.max(0, activeResponseIndex - 1))}
                            onNext={() => onResponseChange(message.id, activeModelTab!, Math.min(responses.length - 1, activeResponseIndex + 1))}
                        />
                    </div>
                )}
            </div>
        )}

        <div className={!isModel ? 'w-fit max-w-[90%] sm:w-full sm:max-w-none rounded-2xl sm:rounded-none bg-muted/65 sm:bg-transparent border border-border/60 sm:border-0 px-3.5 py-2.5 sm:p-0' : 'w-full'}>
            {isEditing ? (
                <div>
                    <textarea 
                        value={editedContent}
                        onChange={(e) => setEditedContent(e.target.value)}
                        className="w-full bg-input text-foreground p-2 rounded-md resize-none border border-border focus:border-primary focus:ring-0"
                        rows={Math.max(3, editedContent.split('\n').length)}
                        autoFocus
                    />
                    <div className="flex justify-end gap-2 mt-2">
                        <button onClick={handleCancelEdit} className="px-3 py-1 text-sm rounded-md bg-muted hover:bg-accent text-foreground">Cancel</button>
                        <button onClick={handleSaveEdit} className="px-3 py-1 text-sm rounded-md bg-primary hover:bg-primary/90 text-primary-foreground">Send & Submit</button>
                    </div>
                </div>
            ) : (
              <>
                {showSkeleton ? (
                     <GenerationStatus
                         liveStatus={activeResponse?.liveStatus}
                         useRAG={useRAG}
                         reasoningMode={reasoningMode}
                         agenticTrace={agenticTrace}
                         thinkingContent={thinkingContent}
                         sourcesCount={sources.length}
                         modelName={modelInfo?.name}
                     />
                ) : (
                    <div className="space-y-2.5">
                        {message.attachment?.type === 'image' && (
                            <img src={message.attachment.url} alt="User upload" className="max-w-xs rounded-lg border border-border" />
                        )}
                        
                        {isModel ? (
                           <>
                            {(showThinkingAnimation && (thinkingContent || agenticTrace)) && (
                                <ThinkingDisplay 
                                    title={(() => {
                                        if (!agenticTrace) return 'Thought process';
                                        const toolCallCount = agenticTrace.steps.filter(s => s.type === 'tool').length;
                                        return toolCallCount > 0
                                            ? `MCP Tool Activity (${toolCallCount})`
                                            : 'Reasoning Steps';
                                    })()} 
                                    isLastMessage={isLastMessage} 
                                    isGenerating={isEffectivelyGenerating}
                                    hasStartedFinalAnswer={finalContent.trim().length > 0}
                                    flush={Boolean(agenticTrace)}
                                >
                                    <div className="space-y-3">
                                        {agenticTrace && (
                                            <AgenticTraceDisplay
                                                trace={agenticTrace}
                                                onStepClick={setActiveTraceStep}
                                                isGenerating={isEffectivelyGenerating}
                                            />
                                        )}
                                        {thinkingContent && (
                                            <div className={agenticTrace ? 'pt-1' : ''}>
                                                {agenticTrace && (
                                                    <p className="text-xs font-medium text-muted-foreground mb-1.5">
                                                        Model reasoning
                                                    </p>
                                                )}
                                                <StreamingResponse
                                                    text={thinkingContent}
                                                    status={isEffectivelyGenerating && finalContent.trim().length === 0 ? 'streaming' : 'done'}
                                                    actions={false}
                                                    speed={28}
                                                    className="not-prose text-[12.5px] sm:text-[13px] leading-relaxed text-muted-foreground"
                                                />
                                            </div>
                                        )}
                                    </div>
                                </ThinkingDisplay>
                            )}
                            
                            {showDiff ? (
                                <VisualDiff
                                    oldText={previousResponse.content.join('').replace(/\[OLLAMA_THINKING\][\s\S]*?(\[\/OLLAMA_THINKING\]|$)/g, '').replace(/<think>[\s\S]*?(<\/think>|$)/gi, '').trim()}
                                    newText={finalContent}
                                />
                            ) : (
                                <div className={`text-foreground`}>
                                    {/* RareUI WebSearch for live searching + grounded source cards */}
                                    {(sources.length > 0 || (useRAG && isEffectivelyGenerating && !finalContent)) && (
                                        <div className="mb-3.5">
                                            <WebSearch
                                                status={isEffectivelyGenerating && !finalContent ? 'searching' : 'done'}
                                                defaultOpen={sources.length > 0 && sources.length <= 4}
                                                sources={sources.map((s, idx): WebSource => {
                                                    const host = getHostname(s.url);
                                                    const isDoc = s.url.startsWith('doc://');
                                                    return {
                                                        id: `${s.url}-${idx}`,
                                                        title: s.title || host,
                                                        url: s.url,
                                                        favicon: isDoc ? undefined : `https://www.google.com/s2/favicons?sz=32&domain_url=${host}`,
                                                    };
                                                })}
                                            />
                                        </div>
                                    )}
                                    
                                    {finalContent.trim() ? (
                                        <div key={activeResponseIndex}>
                                            <ContentRenderer content={finalContent} isStreaming={isEffectivelyGenerating} sources={activeResponse?.sources} onOpenHtmlPreview={onOpenHtmlPreview}/>
                                        </div>
                                    ) : (
                                        isEffectivelyGenerating && (() => {
                                            const hasThinkingStream = Boolean(showThinkingAnimation && thinkingContent && thinkingContent.trim().length > 0);
                                            const activeStatusText = activeResponse?.liveStatus?.trim() || '';
                                            const hasActiveToolOrSearch =
                                                Boolean(agenticTrace) ||
                                                /^(Running tool|Synthesizing|Searching|Reading|Calling)/i.test(activeStatusText);
                                            if (hasThinkingStream && !hasActiveToolOrSearch) {
                                                return null;
                                            }
                                            return (
                                                <div key="loading">
                                                    <GenerationStatus
                                                        liveStatus={activeResponse?.liveStatus}
                                                        useRAG={useRAG}
                                                        reasoningMode={reasoningMode}
                                                        agenticTrace={agenticTrace}
                                                        thinkingContent={thinkingContent}
                                                        sourcesCount={sources.length}
                                                        modelName={modelInfo?.name}
                                                    />
                                                </div>
                                            );
                                        })()
                                    )}
                                </div>
                            )}
                           </>
                        ) : (
                            <div className={`text-foreground`}>
                                <div key={activeVersionIndex}>
                                    <ContentRenderer content={userContent} isStreaming={false} sources={undefined} onOpenHtmlPreview={onOpenHtmlPreview}/>
                                </div>
                            </div>
                        )}
                    </div>
                )}
              </>
            )}
        </div>
        
        {/* Actions Footer — Single-row non-sticky on mobile; full toolbar on desktop */}
        <div className={`sm:sticky sm:bottom-0 sm:bg-background/90 sm:backdrop-blur-md z-10 ${isModel ? 'mt-3.5 sm:mt-4 border-t border-border/50 pt-1.5 sm:pt-2 pb-1' : 'mt-1.5 sm:mt-2 pb-0.5 sm:pb-1 w-full'}`}>
            {/* Desktop full action bar */}
            <div className="hidden sm:flex flex-wrap justify-between items-center gap-2">
                <div className="flex items-center gap-1 flex-wrap">
                    {renderActions()}
                    {isModel && !isEffectivelyGenerating && <EmojiReaction />}
                </div>
                {isModel && (
                    <div className="flex items-center gap-3 ml-auto">
                        {activeResponse?.sources && activeResponse.sources.length > 0 && (
                            <Tooltip content="View Sources Panel">
                                <button onClick={() => onOpenSearchResults(activeResponse.sources!)} aria-label="View sources" className="min-h-[32px] text-muted-foreground hover:text-blue-400 flex items-center gap-1.5 text-xs font-medium transition-colors whitespace-nowrap">
                                    <SearchIcon className="w-3.5 h-3.5" /> Sources
                                </button>
                            </Tooltip>
                        )}
                        {activeResponse?.promptContext && (
                            <Tooltip content="View Context">
                                <button onClick={() => onOpenContextViewer(activeResponse.promptContext!, activeResponse.sources)} aria-label="View prompt context" className="min-h-[32px] text-muted-foreground hover:text-purple-400 flex items-center gap-1.5 text-xs font-medium transition-colors whitespace-nowrap">
                                    <TuneIcon className="w-3.5 h-3.5" /> Context
                                </button>
                            </Tooltip>
                        )}
                        {activeResponse?.metadata && (
                            <Tooltip content={
                                <div className="text-left font-normal text-xs p-1 space-y-1 tabular-nums">
                                    <p><strong>Time:</strong> {(activeResponse.metadata.timeTakenMs / 1000).toFixed(2)}s</p>
                                    {typeof activeResponse.metadata.promptTokenCount === 'number' && <p><strong>Prompt Tokens:</strong> {activeResponse.metadata.promptTokenCount}</p>}
                                    {typeof activeResponse.metadata.completionTokenCount === 'number' && <p><strong>Completion Tokens:</strong> {activeResponse.metadata.completionTokenCount}</p>}
                                    <p className="pt-1 border-t border-border/50"><strong>Model:</strong> {activeResponse.metadata.modelId}</p>
                                </div>
                            }>
                                <div className="flex items-center gap-1.5 text-xs text-muted-foreground font-medium cursor-help tabular-nums whitespace-nowrap">
                                    <InfoIcon className="w-3.5 h-3.5" /> {(activeResponse.metadata.timeTakenMs / 1000).toFixed(1)}s
                                </div>
                            </Tooltip>
                        )}
                    </div>
                )}
            </div>

            {/* Mobile compact single-row action bar (zero multi-line wrapping) */}
            <div className={`flex sm:hidden items-center gap-1 ${isModel ? 'justify-between' : 'justify-end'}`}>
                <div className="flex items-center gap-0.5">
                    {!isModel && !isEditing && (
                        <button
                            type="button"
                            onClick={handleStartEdit}
                            aria-label="Edit message"
                            className="w-9 h-9 flex items-center justify-center rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted active:scale-95 transition-colors"
                        >
                            <PencilIcon className="w-4 h-4" />
                        </button>
                    )}

                    <button
                        type="button"
                        onClick={handleCopy}
                        aria-label="Copy message"
                        className="w-9 h-9 flex items-center justify-center rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted active:scale-95 transition-colors"
                    >
                        <CopyIcon className="w-4 h-4" />
                    </button>

                    {isModel && activeModelOutput && (
                        <button
                            type="button"
                            onClick={handleRegenerate}
                            aria-label="Regenerate response"
                            className="w-9 h-9 flex items-center justify-center rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted active:scale-95 transition-colors"
                        >
                            <RefreshCwIcon className="w-4 h-4" />
                        </button>
                    )}

                    {isModel && !isEffectivelyGenerating && (
                        <>
                            <button
                                type="button"
                                onClick={() => handleFeedback('up')}
                                aria-label="Good response"
                                aria-pressed={feedback === 'up'}
                                className={`w-10 h-10 flex items-center justify-center rounded-lg active:scale-95 transition-colors ${
                                    feedback === 'up' ? 'text-emerald-500 bg-emerald-500/10' : 'text-muted-foreground hover:text-emerald-500 hover:bg-muted'
                                }`}
                            >
                                <ThumbsUpIcon className="w-4 h-4" />
                            </button>
                            <button
                                type="button"
                                onClick={() => handleFeedback('down')}
                                aria-label="Bad response"
                                aria-pressed={feedback === 'down'}
                                className={`w-10 h-10 flex items-center justify-center rounded-lg active:scale-95 transition-colors ${
                                    feedback === 'down' ? 'text-red-500 bg-red-500/10' : 'text-muted-foreground hover:text-red-500 hover:bg-muted'
                                }`}
                            >
                                <ThumbsDownIcon className="w-4 h-4" />
                            </button>
                        </>
                    )}

                    {isEffectivelyGenerating && (
                        <button
                            type="button"
                            onClick={() => onStopGeneration?.()}
                            aria-label="Stop generation"
                            className="w-9 h-9 flex items-center justify-center rounded-lg text-red-500 hover:bg-red-500/10 active:scale-95 transition-colors"
                        >
                            <div className="w-3 h-3 bg-current rounded-sm" />
                        </button>
                    )}

                    <div className="relative" ref={mobileMoreRef}>
                        <button
                            type="button"
                            onClick={() => setIsMobileMoreOpen((v) => !v)}
                            aria-label="More message actions"
                            aria-expanded={isMobileMoreOpen}
                            className={`w-9 h-9 flex items-center justify-center rounded-lg transition-colors active:scale-95 ${
                                isMobileMoreOpen ? 'bg-muted text-foreground' : 'text-muted-foreground hover:text-foreground hover:bg-muted'
                            }`}
                        >
                            <MoreHorizontal className="w-4 h-4" />
                        </button>

                        {isMobileMoreOpen && (
                            <div
                                className={`absolute bottom-full mb-1.5 z-30 w-48 rounded-xl border border-border bg-popover text-popover-foreground shadow-lg py-1 ${
                                    isModel ? 'left-0' : 'right-0'
                                }`}
                            >
                                <button
                                    type="button"
                                    onClick={() => { handlePin(); setIsMobileMoreOpen(false); }}
                                    className="w-full min-h-[40px] px-3 text-left text-xs font-medium flex items-center gap-2.5 hover:bg-muted transition-colors"
                                >
                                    <PinIcon className="w-3.5 h-3.5 text-muted-foreground" />
                                    <span>Pin to Memory</span>
                                </button>
                                <button
                                    type="button"
                                    onClick={() => { handleAiMemorize(); setIsMobileMoreOpen(false); }}
                                    className="w-full min-h-[40px] px-3 text-left text-xs font-medium flex items-center gap-2.5 hover:bg-muted transition-colors"
                                >
                                    <BrainCircuitIcon className="w-3.5 h-3.5 text-muted-foreground" />
                                    <span>Memorize with AI</span>
                                </button>
                                {isModel && (
                                    <button
                                        type="button"
                                        onClick={() => { handleAddToCanvas(); setIsMobileMoreOpen(false); }}
                                        className="w-full min-h-[40px] px-3 text-left text-xs font-medium flex items-center gap-2.5 hover:bg-muted transition-colors"
                                    >
                                        <AddToCanvasIcon className="w-3.5 h-3.5 text-muted-foreground" />
                                        <span>Add to Canvas</span>
                                    </button>
                                )}
                                {isModel && activeResponse?.sources && activeResponse.sources.length > 0 && (
                                    <button
                                        type="button"
                                        onClick={() => { onOpenSearchResults(activeResponse.sources!); setIsMobileMoreOpen(false); }}
                                        className="w-full min-h-[40px] px-3 text-left text-xs font-medium flex items-center gap-2.5 hover:bg-muted transition-colors"
                                    >
                                        <SearchIcon className="w-3.5 h-3.5 text-muted-foreground" />
                                        <span>View Sources ({activeResponse.sources.length})</span>
                                    </button>
                                )}
                                {isModel && activeResponse?.promptContext && (
                                    <button
                                        type="button"
                                        onClick={() => { onOpenContextViewer(activeResponse.promptContext!, activeResponse.sources); setIsMobileMoreOpen(false); }}
                                        className="w-full min-h-[40px] px-3 text-left text-xs font-medium flex items-center gap-2.5 hover:bg-muted transition-colors"
                                    >
                                        <TuneIcon className="w-3.5 h-3.5 text-muted-foreground" />
                                        <span>Inspect Context</span>
                                    </button>
                                )}
                                {!isEffectivelyGenerating && (
                                    <>
                                        <div className="my-1 border-t border-border/60" />
                                        <button
                                            type="button"
                                            onClick={() => { onDeleteMessage(message.id); setIsMobileMoreOpen(false); }}
                                            className="w-full min-h-[40px] px-3 text-left text-xs font-medium text-red-500 flex items-center gap-2.5 hover:bg-red-500/10 transition-colors"
                                        >
                                            <TrashIcon className="w-3.5 h-3.5" />
                                            <span>Delete Message</span>
                                        </button>
                                    </>
                                )}
                            </div>
                        )}
                    </div>
                </div>

                {isModel && (
                    <div className="flex items-center gap-2.5 shrink-0 text-xs text-muted-foreground tabular-nums">
                        {activeResponse?.sources && activeResponse.sources.length > 0 && (
                            <button
                                type="button"
                                onClick={() => onOpenSearchResults(activeResponse.sources!)}
                                className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground whitespace-nowrap"
                            >
                                <SearchIcon className="w-3.5 h-3.5" />
                                <span>{activeResponse.sources.length}</span>
                            </button>
                        )}
                        {activeResponse?.metadata && (
                            <span className="inline-flex items-center gap-1 whitespace-nowrap">
                                <InfoIcon className="w-3.5 h-3.5" />
                                <span>{(activeResponse.metadata.timeTakenMs / 1000).toFixed(1)}s</span>
                            </span>
                        )}
                    </div>
                )}
            </div>
        </div>
        
        {/* Follow-up Suggestions - Moved OUTSIDE the sticky footer */}
        {isModel && activeResponse?.followUpSuggestions && activeResponse.followUpSuggestions.length > 0 && (
            <FollowUpSuggestions suggestions={activeResponse.followUpSuggestions} onSuggestionClick={onSendMessage} />
        )}

      </div>
    </div>
  );
};

export const ChatMessage = React.memo(ChatMessageComponent, (prev, next) => {
    // Re-render if the message is the last one and generating
    if (next.isGenerating || next.isLastMessage) return false;
    if (prev.isGenerating !== next.isGenerating) return false;
    if (prev.isLastMessage !== next.isLastMessage) return false;
    if (prev.reasoningMode !== next.reasoningMode) return false;
    if (prev.useRAG !== next.useRAG) return false;
    if (prev.allModels !== next.allModels) return false;
    if (prev.activeModels.length !== next.activeModels.length) return false;
    // Referentially stable props check for activeModels
    if (prev.activeModels !== next.activeModels && JSON.stringify(prev.activeModels) !== JSON.stringify(next.activeModels)) return false;
    // Deep equality check for message content which might change if regenerated or edited
    return JSON.stringify(prev.message) === JSON.stringify(next.message);
});