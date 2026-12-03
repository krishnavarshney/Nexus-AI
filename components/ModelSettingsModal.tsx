import React, { useState, useEffect, useMemo } from 'react';
import { type ModelConfig } from '../types';
import { RefreshCwIcon } from './Icons';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from './ui/dialog';
import { Button } from './ui/button';
import { Slider } from './ui/slider';
import { Textarea } from './ui/textarea';
import { Separator } from './ui/separator';
import { Badge } from './ui/badge';
import { Field, FieldDescription, FieldLabel } from './ui/field';
import { AnimatedSegmentedControl } from './ui/animate-ui';

interface ModelSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  config: ModelConfig;
  onSave: (newConfig: ModelConfig) => void;
}

type PresetId = 'precise' | 'balanced' | 'creative' | 'custom';

const PRESETS: Array<{
  id: Exclude<PresetId, 'custom'>;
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

  return (
    <Field className="gap-2">
      <div className="flex items-baseline justify-between gap-3">
        <FieldLabel htmlFor={id} className="text-[13.5px]">
          {label}
        </FieldLabel>
        <span className="font-mono text-xs font-semibold text-foreground tabular-nums">
          {formatValue(clamped)}
        </span>
      </div>
      <FieldDescription className="-mt-1">{description}</FieldDescription>
      <div className="py-1.5">
        <Slider
          id={id}
          min={min}
          max={max}
          step={step}
          value={[clamped]}
          onValueChange={(vals) => {
            if (typeof vals[0] === 'number') onChange(vals[0]);
          }}
          aria-label={label}
        />
      </div>
      <div className="flex items-center justify-between text-[11px] text-muted-foreground/80 tabular-nums -mt-1">
        <span>{minLabel}</span>
        <span>{maxLabel}</span>
      </div>
    </Field>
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

  const activePreset = useMemo<PresetId>(() => {
    const match = PRESETS.find(
      (p) =>
        Math.abs(p.temperature - currentConfig.temperature) < 0.005 &&
        Math.abs(p.topP - currentConfig.topP) < 0.005 &&
        p.topK === currentConfig.topK
    );
    return match ? match.id : 'custom';
  }, [currentConfig.temperature, currentConfig.topP, currentConfig.topK]);

  const handleApplyPreset = (presetId: Exclude<PresetId, 'custom'>) => {
    const preset = PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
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

  const instructionLength = currentConfig.systemInstruction.length;

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent className="max-w-[520px] p-0 gap-0 overflow-hidden max-h-[88dvh] flex flex-col">
        <DialogHeader className="px-5 py-4 border-b border-border/80">
          <DialogTitle>Model Parameters</DialogTitle>
          <DialogDescription>
            Tune response creativity, sampling thresholds, and system behavior.
          </DialogDescription>
        </DialogHeader>

        <div className="flex-1 overflow-y-auto px-5 py-5 space-y-5 scroll-pane">
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-muted-foreground">Sampling preset</span>
              {activePreset === 'custom' && (
                <Badge variant="outline" className="text-[11px]">
                  Custom
                </Badge>
              )}
            </div>
            <AnimatedSegmentedControl
              layoutId="model-preset-pill"
              value={activePreset === 'custom' ? ('balanced' as Exclude<PresetId, 'custom'>) : activePreset}
              onChange={(val) => handleApplyPreset(val)}
              options={PRESETS.map((p) => ({ value: p.id, label: p.label }))}
              className="w-full grid grid-cols-3"
            />
          </div>

          <div className="space-y-4">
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

            <Separator />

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

            <Separator />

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

          <Separator />

          <Field>
            <div className="flex items-center justify-between gap-2">
              <FieldLabel htmlFor="param-system-instruction" className="text-[13.5px]">
                System Instruction
              </FieldLabel>
              <div className="flex items-center gap-2 text-xs text-muted-foreground tabular-nums">
                <span>{instructionLength} chars</span>
                {instructionLength > 0 && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setCurrentConfig((prev) => ({ ...prev, systemInstruction: '' }))}
                    className="h-6 px-2 text-xs"
                  >
                    Clear
                  </Button>
                )}
              </div>
            </div>
            <Textarea
              id="param-system-instruction"
              value={currentConfig.systemInstruction}
              onChange={(e) =>
                setCurrentConfig((prev) => ({ ...prev, systemInstruction: e.target.value }))
              }
              placeholder="Define the assistant's role, tone, formatting rules, or constraints..."
              className="min-h-[120px] resize-none leading-relaxed"
              rows={5}
            />
          </Field>
        </div>

        <DialogFooter className="flex-row items-center justify-between sm:justify-between border-t border-border/80 bg-muted/25 px-5 py-3.5">
          <Button type="button" variant="ghost" size="sm" onClick={handleResetSampling}>
            <RefreshCwIcon className="w-3.5 h-3.5" />
            <span>Reset</span>
          </Button>
          <div className="flex items-center gap-2">
            <Button type="button" variant="outline" size="sm" onClick={onClose}>
              Cancel
            </Button>
            <Button type="button" size="sm" onClick={() => onSave(currentConfig)}>
              Save Changes
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};