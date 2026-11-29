import React, { useState, useEffect, useMemo } from 'react';
import ReactDOM from 'react-dom';
import { type ModelConfig } from '../types';
import { XIcon, RefreshCwIcon } from './Icons';

interface ModelSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  config: ModelConfig;
  onSave: (newConfig: ModelConfig) => void;
}

type PresetId = 'precise' | 'balanced' | 'creative';

const PRESETS: Array<{
  id: PresetId;
  label: string;
  temperature: number;
  topP: number;
  topK: number;
}> = [
  { id: 'precise', label: 'Precise', temperature: 0.2, topP: 0.85, topK: 20 },
  { id: 'balanced', label: 'Balanced', temperature: 0.7, topP: 0.95, topK: 40 },
  { id: 'creative', label: 'Creative', temperature: 1.0, topP: 0.98, topK: 64 },
];

const DEFAULT_SAMPLING = {
  temperature: 0.7,
  topP: 0.95,
  topK: 40,
};

interface ParameterSliderProps {
  id: string;
  label: string;
  description: string;
  value: number;
  onChange: (value: number) => void;
  min: number;
  max: number;
  step: number;
  formatValue: (v: number) => string;
  minLabel: string;
  maxLabel: string;
}

const ParameterSlider: React.FC<ParameterSliderProps> = ({
  id,
  label,
  description,
  value,
  onChange,
  min,
  max,
  step,
  formatValue,
  minLabel,
  maxLabel,
}) => {
  const clamped = Math.min(max, Math.max(min, value));
  const percent = ((clamped - min) / (max - min)) * 100;

  return (
    <div className="space-y-2">
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor={id} className="text-[13.5px] font-medium text-foreground">
          {label}
        </label>
        <span className="font-mono text-[13px] font-semibold text-foreground tabular-nums">
          {formatValue(clamped)}
        </span>
      </div>
      <p className="text-xs text-muted-foreground leading-relaxed -mt-1">{description}</p>
      <div className="relative flex items-center h-7 select-none">
        <div className="w-full h-1.5 rounded-full bg-muted overflow-hidden pointer-events-none">
          <div
            className="h-full rounded-full bg-primary transition-[width] duration-75"
            style={{ width: `${percent}%` }}
          />
        </div>
        <div
          className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-4 h-4 rounded-full bg-primary ring-[3px] ring-card shadow-sm pointer-events-none transition-[left] duration-75"
          style={{ left: `${percent}%` }}
          aria-hidden="true"
        />
        <input
          id={id}
          type="range"
          min={min}
          max={max}
          step={step}
          value={clamped}
          onChange={(e) => onChange(parseFloat(e.target.value))}
          className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
        />
      </div>
      <div className="flex items-center justify-between text-[11px] text-muted-foreground/75 tabular-nums -mt-1">
        <span>{minLabel}</span>
        <span>{maxLabel}</span>
      </div>
    </div>
  );
};

export const ModelSettingsModal: React.FC<ModelSettingsModalProps> = ({
  isOpen,
  onClose,
  config,
  onSave,
}) => {
  const [currentConfig, setCurrentConfig] = useState<ModelConfig>(config);

  useEffect(() => {
    setCurrentConfig(config);
  }, [config, isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const activePreset = useMemo<PresetId | null>(() => {
    const match = PRESETS.find(
      (p) =>
        Math.abs(p.temperature - currentConfig.temperature) < 0.005 &&
        Math.abs(p.topP - currentConfig.topP) < 0.005 &&
        p.topK === currentConfig.topK
    );
    return match ? match.id : null;
  }, [currentConfig.temperature, currentConfig.topP, currentConfig.topK]);

  const handleApplyPreset = (preset: (typeof PRESETS)[number]) => {
    setCurrentConfig((prev) => ({
      ...prev,
      temperature: preset.temperature,
      topP: preset.topP,
      topK: preset.topK,
    }));
  };

  const handleResetSampling = () => {
    setCurrentConfig((prev) => ({
      ...prev,
      ...DEFAULT_SAMPLING,
    }));
  };

  const handleSave = () => {
    onSave(currentConfig);
  };

  if (!isOpen) return null;

  const instructionLength = currentConfig.systemInstruction.length;

  return ReactDOM.createPortal(
    <div
      className="fixed inset-0 bg-black/55 z-[70] flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="model-settings-title"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-card text-card-foreground border border-border rounded-t-2xl sm:rounded-2xl shadow-2xl w-full sm:max-w-[500px] flex flex-col max-h-[88dvh] overflow-hidden"
      >
        {/* Mobile grab affordance */}
        <div className="sm:hidden flex justify-center pt-2.5 pb-0.5 flex-shrink-0" aria-hidden="true">
          <div className="w-9 h-1 rounded-full bg-border" />
        </div>

        {/* Header */}
        <header className="flex items-start justify-between gap-3 px-5 py-4 border-b border-border/80 flex-shrink-0">
          <div className="min-w-0">
            <h2 id="model-settings-title" className="text-[16px] font-semibold tracking-[-0.01em] text-foreground">
              Model Parameters
            </h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              Tune response creativity, sampling, and system behavior.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close model parameters"
            className="w-9 h-9 -mr-1 -mt-0.5 flex items-center justify-center rounded-xl text-muted-foreground hover:text-foreground hover:bg-muted transition-colors flex-shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60"
          >
            <XIcon className="w-4 h-4" />
          </button>
        </header>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-5 py-5 space-y-6">
          {/* Quick Presets */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-medium text-muted-foreground">Sampling preset</span>
              {!activePreset && (
                <span className="text-xs text-muted-foreground/80">Custom</span>
              )}
            </div>
            <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-muted/70 border border-border/60">
              {PRESETS.map((preset) => {
                const isSelected = activePreset === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => handleApplyPreset(preset)}
                    className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-medium transition-all whitespace-nowrap ${
                      isSelected
                        ? 'bg-background text-foreground shadow-xs'
                        : 'text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Sliders */}
          <div className="space-y-5">
            <ParameterSlider
              id="param-temperature"
              label="Temperature"
              description="Lower values produce focused, deterministic answers; higher values increase variety."
              value={currentConfig.temperature}
              onChange={(v) => setCurrentConfig((prev) => ({ ...prev, temperature: v }))}
              min={0}
              max={1.5}
              step={0.05}
              formatValue={(v) => v.toFixed(2)}
              minLabel="0.00 · Focused"
              maxLabel="1.50 · Exploratory"
            />

            <div className="h-px bg-border/60" aria-hidden="true" />

            <ParameterSlider
              id="param-top-p"
              label="Top P"
              description="Limits sampling to the most probable tokens whose cumulative probability reaches this threshold."
              value={currentConfig.topP}
              onChange={(v) => setCurrentConfig((prev) => ({ ...prev, topP: v }))}
              min={0.05}
              max={1}
              step={0.01}
              formatValue={(v) => v.toFixed(2)}
              minLabel="0.05"
              maxLabel="1.00"
            />

            <div className="h-px bg-border/60" aria-hidden="true" />

            <ParameterSlider
              id="param-top-k"
              label="Top K"
              description="Caps the candidate pool at the top K highest-probability tokens per step."
              value={currentConfig.topK}
              onChange={(v) => setCurrentConfig((prev) => ({ ...prev, topK: Math.round(v) }))}
              min={1}
              max={100}
              step={1}
              formatValue={(v) => String(Math.round(v))}
              minLabel="1"
              maxLabel="100"
            />
          </div>

          <div className="h-px bg-border/60" aria-hidden="true" />

          {/* System Instruction */}
          <div>
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <label htmlFor="param-system-instruction" className="text-[13.5px] font-medium text-foreground">
                System Instruction
              </label>
              <div className="flex items-center gap-2.5 text-xs text-muted-foreground tabular-nums">
                <span>{instructionLength} chars</span>
                {instructionLength > 0 && (
                  <>
                    <span aria-hidden="true">·</span>
                    <button
                      type="button"
                      onClick={() => setCurrentConfig((prev) => ({ ...prev, systemInstruction: '' }))}
                      className="text-muted-foreground hover:text-foreground transition-colors"
                    >
                      Clear
                    </button>
                  </>
                )}
              </div>
            </div>
            <textarea
              id="param-system-instruction"
              value={currentConfig.systemInstruction}
              onChange={(e) => setCurrentConfig((prev) => ({ ...prev, systemInstruction: e.target.value }))}
              placeholder="Define the assistant's role, tone, formatting rules, or constraints..."
              className="w-full bg-background border border-border/90 rounded-xl px-3.5 py-2.5 text-[13.5px] leading-relaxed text-foreground placeholder:text-muted-foreground/60 focus:border-primary/70 focus:ring-2 focus:ring-primary/15 focus:outline-none resize-none min-h-[124px] transition-colors"
              rows={5}
            />
          </div>
        </div>

        {/* Footer */}
        <footer className="flex items-center justify-between gap-3 px-5 py-3.5 bg-muted/30 border-t border-border/80 flex-shrink-0 pb-safe">
          <button
            type="button"
            onClick={handleResetSampling}
            className="min-h-[40px] px-2.5 -ml-2 inline-flex items-center gap-1.5 rounded-xl text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-muted transition-colors whitespace-nowrap"
          >
            <RefreshCwIcon className="w-3.5 h-3.5" />
            <span>Reset</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[40px] px-4 rounded-xl text-sm font-medium border border-border bg-background hover:bg-muted text-foreground transition-colors whitespace-nowrap"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSave}
              className="min-h-[40px] px-4 rounded-xl text-sm font-medium bg-primary hover:bg-primary/90 text-primary-foreground shadow-xs transition-colors active:scale-[0.98] whitespace-nowrap"
            >
              Save Changes
            </button>
          </div>
        </footer>
      </div>
    </div>,
    document.body
  );
};