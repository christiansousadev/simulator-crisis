import { Trash2 } from "lucide-react";
import { useId, useState } from "react";
import { menuStrings } from "../../i18n/menuStrings";
import { screenPolishStrings } from "../../i18n/screenPolishStrings";
import { useTranslation } from "../../i18n/useTranslation";
import { useGameStore } from "../../store/useGameStore";
import { ChaosInjectionConfig, CustomScenarioConfig } from "../../types/game";
import { launchCustomScenario } from "../../utils/launchFlow";
import { useConfirmReplacement } from "./useConfirmReplacement";
import {
  CONFIG_LIMITS,
  ConfigError,
  decodeChallengeCode,
  DEFAULT_CUSTOM_CONFIG,
  encodeChallengeCode,
  SERVICE_IDS,
  STARTING_DEFAULTS,
  validateConfig,
} from "../../utils/scenarioConfig";
import { playErrorSound, playSuccessSound, playUiConfirmSound } from "../../utils/sound";
import { Bank, Fader, Rocker } from "../menu/Controls";
import Key from "../menu/Key";
import ModeScene from "../menu/scenes/ModeScene";
import Stage from "../menu/Stage";

type FaderProps = Parameters<typeof Fader>[0];

interface OptionalSliderProps extends Omit<FaderProps, "value" | "display"> {
  // undefined = "use the difficulty default"; a number = the player's own value
  value: number | undefined;
  display: (value: number) => string;
  defaultText: string;
  seed: number;
  toggleLabel: string;
  onToggle: (value: number | undefined) => void;
}

// A FADER THAT CAN BE SWITCHED OFF IN FAVOUR OF THE DIFFICULTY DEFAULT
function OptionalFader({ value, display, defaultText, seed, toggleLabel, onToggle, ...fader }: OptionalSliderProps) {
  const useDefault = value === undefined;
  return (
    <div>
      {useDefault && <p className="m-bank-name">{fader.label}: <strong className="text-white">{defaultText}</strong></p>}
      {!useDefault && <Fader {...fader} value={value} display={display(value)} />}
      <Rocker label={toggleLabel} checked={useDefault} onChange={(on) => onToggle(on ? undefined : seed)} />
    </div>
  );
}

// CUSTOM CHAOS SANDBOX BUILDER: DURATION, HAZARD, BUDGET FLOOR AND SCHEDULED CHAOS INJECTIONS
export default function ScenarioBuilderModal() {
  const t = useTranslation();
  const open = useGameStore((s) => s.scenarioBuilderOpen);
  const { guard, confirmation } = useConfirmReplacement();
  const close = useGameStore((s) => s.closeScenarioBuilder);
  const pushFloatingText = useGameStore((s) => s.pushFloatingText);
  const language = useGameStore((s) => s.language);
  const polish = screenPolishStrings(language);
  const m = menuStrings(language);
  const statusId = useId();
  const [config, setConfig] = useState<CustomScenarioConfig>(DEFAULT_CUSTOM_CONFIG);
  const [importCode, setImportCode] = useState("");
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);

  const errors = validateConfig(config);
  const has = (field: ConfigError["field"], index?: number) =>
    errors.some((e) => e.field === field && (index === undefined || ("index" in e && e.index === index)));

  const serviceName = (id: string) => t.flow.serviceNames[id] ?? id;

  const addInjection = () => {
    setConfig((c) => {
      if (c.chaos_injections.length >= CONFIG_LIMITS.maxInjections) return c;
      // default just inside the window so the new row is valid straight away
      const at_tick = Math.min(10, Math.max(0, c.duration_ticks - 1));
      return { ...c, chaos_injections: [...c.chaos_injections, { at_tick, service_id: SERVICE_IDS[0] }] };
    });
  };
  const updateInjection = (index: number, patch: Partial<ChaosInjectionConfig>) => {
    setConfig((c) => ({
      ...c,
      chaos_injections: c.chaos_injections.map((inj, i) => (i === index ? { ...inj, ...patch } : inj)),
    }));
  };
  const removeInjection = (index: number) => {
    setConfig((c) => ({ ...c, chaos_injections: c.chaos_injections.filter((_, i) => i !== index) }));
  };

  const handleExport = async () => {
    try {
      await navigator.clipboard.writeText(encodeChallengeCode(config));
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // clipboard unavailable: the code can still be copied from the import box below
      setImportCode(encodeChallengeCode(config));
    }
  };

  const handleImport = () => {
    const decoded = decodeChallengeCode(importCode);
    if (decoded) {
      setConfig(decoded);
      playSuccessSound();
      pushFloatingText(t.scenarioBuilder.importSuccess, "success");
    } else {
      playErrorSound();
      pushFloatingText(t.scenarioBuilder.importFailed, "danger");
    }
  };

  const handleTest = async () => {
    if (errors.length > 0 || busy) return;
    playUiConfirmSound();
    setBusy(true);
    const ok = await launchCustomScenario(config, t.flow.customScenario);
    setBusy(false);
    // the launch flow closes this dialog on success; on failure it already raised the error toast
    if (!ok) pushFloatingText(t.scenarioBuilder.testFailed, "danger");
  };

  return (
    <Stage
      open={open}
      onClose={close}
      labelledBy="builder-title"
      layer="system"
      className="m-builder"
      back={{ label: t.common.close, onClick: close }}
      heading={<h2 id="builder-title" className="m-stage-title">{t.scenarioBuilder.title}</h2>}
      wall={
        <div className="m-brief">
          <dl>
            <div><dt>{t.scenarioBuilder.durationTicks}</dt><dd>{t.flow.durationLabel(config.duration_ticks, Math.max(1, Math.ceil(config.duration_ticks / 24)))}</dd></div>
            <div><dt>{t.scenarioBuilder.hazardMultiplier}</dt><dd>{config.hazard_multiplier.toFixed(1)}×</dd></div>
            <div><dt>{t.scenarioBuilder.chaosInjections}</dt><dd>{config.chaos_injections.length || t.flow.noInjections}</dd></div>
          </dl>
          <p id={statusId} role="status" className="m-note mt-6" data-tone={errors.length > 0 ? "bad" : "ok"}>
            {errors.length > 0 ? t.flow.fixErrors(errors.length) : t.flow.configValid}
          </p>
          <Key tone="go" size="lg" className="mt-3" onClick={() => guard(() => void handleTest())}
            disabled={errors.length > 0 || busy}
            aria-describedby={errors.length > 0 ? statusId : undefined}
            aria-busy={busy || undefined}
            title={errors.length > 0 ? polish.fixErrorsFirst(errors.length) : undefined}>{t.scenarioBuilder.testScenario}</Key>
        </div>
      }
      view={<ModeScene modeId="classic" shift={-96} />}
      sheet={<>
        <div className="m-console">
        <Bank title={m.rules}>
          <Fader
            label={t.scenarioBuilder.durationTicks}
            value={config.duration_ticks}
            display={t.flow.durationLabel(config.duration_ticks, Math.max(1, Math.ceil(config.duration_ticks / 24)))}
            {...CONFIG_LIMITS.duration}
            onChange={(v) => setConfig((c) => ({ ...c, duration_ticks: v }))}
            error={has("duration") ? t.flow.errDuration : undefined}
          />
          <Fader
            label={t.scenarioBuilder.hazardMultiplier}
            value={config.hazard_multiplier}
            display={`${config.hazard_multiplier.toFixed(1)}x`}
            {...CONFIG_LIMITS.hazard}
            onChange={(v) => setConfig((c) => ({ ...c, hazard_multiplier: v }))}
            error={has("hazard") ? t.flow.errHazard : undefined}
            hint={t.flow.hintHazard}
          />
          <Fader
            label={t.scenarioBuilder.budgetFloor}
            value={config.budget_floor}
            display={`$${config.budget_floor.toLocaleString()}`}
            {...CONFIG_LIMITS.budgetFloor}
            onChange={(v) => setConfig((c) => ({ ...c, budget_floor: v }))}
            error={has("budgetFloor") ? t.flow.errBudgetFloor : undefined}
            hint={t.flow.hintBudgetFloor}
          />
        </Bank>
        <Bank title={m.levelDefault}>
          <OptionalFader
            label={t.uiGaps.builder.startingBudget}
            value={config.starting_budget}
            display={(v) => `$${v.toLocaleString()}`}
            defaultText={t.uiGaps.builder.defaultBudget(`$${STARTING_DEFAULTS.budget.toLocaleString()}`)}
            seed={STARTING_DEFAULTS.budget}
            toggleLabel={t.uiGaps.builder.useDefault}
            min={CONFIG_LIMITS.startingBudget.min}
            max={CONFIG_LIMITS.startingBudget.max}
            step={CONFIG_LIMITS.startingBudget.step}
            onToggle={(v) => setConfig((c) => ({ ...c, starting_budget: v }))}
            onChange={(v) => setConfig((c) => ({ ...c, starting_budget: v }))}
            error={
              has("startingBudgetRange")
                ? t.uiGaps.builder.errBudgetRange
                : has("startingBudgetFloor")
                  ? t.uiGaps.builder.errBudgetAboveFloor(`$${config.budget_floor.toLocaleString()}`)
                  : undefined
            }
          />
          <OptionalFader
            label={t.uiGaps.builder.startingTechDebt}
            value={config.starting_tech_debt}
            display={(v) => String(v)}
            defaultText={t.uiGaps.builder.defaultTechDebt(STARTING_DEFAULTS.techDebt)}
            seed={STARTING_DEFAULTS.techDebt}
            toggleLabel={t.uiGaps.builder.useDefault}
            {...CONFIG_LIMITS.startingTechDebt}
            onToggle={(v) => setConfig((c) => ({ ...c, starting_tech_debt: v }))}
            onChange={(v) => setConfig((c) => ({ ...c, starting_tech_debt: Math.round(v) }))}
            error={has("startingTechDebt") ? t.uiGaps.builder.errTechDebt : undefined}
            hint={t.uiGaps.builder.hintTechDebt}
          />

        </Bank>

        <Bank title={t.scenarioBuilder.chaosInjections} aside={`${config.chaos_injections.length}/${CONFIG_LIMITS.maxInjections}`}>
          {config.chaos_injections.length === 0 && <p className="m-bank-note">{t.flow.noInjections}</p>}
          <ul className="grid gap-2">
            {config.chaos_injections.map((inj, i) => (
              <li key={i} className="m-injection">
                <Fader label={`${t.flow.injectionTime} ${i + 1}`} display={t.flow.atTick(inj.at_tick)} value={inj.at_tick} min={0} max={Math.max(1, config.duration_ticks - 1)} step={1}
                  onChange={(v) => updateInjection(i, { at_tick: Math.round(v) })}
                  error={has("injectionTick", i) ? t.flow.errInjectionTick(config.duration_ticks) : undefined} />
                <select className="m-field" value={inj.service_id} aria-label={`${t.flow.injectionTarget} ${i + 1}`} onChange={(e) => updateInjection(i, { service_id: e.target.value })}>
                  {SERVICE_IDS.map((id) => <option key={id} value={id}>{serviceName(id)}</option>)}
                </select>
                <button type="button" className="m-switch" onClick={() => removeInjection(i)} aria-label={`${t.flow.removeInjection} ${i + 1}`}><Trash2 size={17} aria-hidden="true" /></button>
              </li>
            ))}
          </ul>
          <Key size="sm" className="mt-3" onClick={addInjection} disabled={config.chaos_injections.length >= CONFIG_LIMITS.maxInjections}
            title={config.chaos_injections.length >= CONFIG_LIMITS.maxInjections ? polish.maxInjections(CONFIG_LIMITS.maxInjections) : undefined}>{t.scenarioBuilder.addInjection}</Key>
        </Bank>

        <Bank title={m.shareCode}>
          <div className="mt-3 flex flex-wrap gap-2">
            <Key size="sm" onClick={handleExport}>{copied ? t.flow.copied : t.scenarioBuilder.exportCode}</Key>
          </div>
          <div className="mt-3 flex gap-2">
            <input className="m-field" value={importCode} onChange={(e) => setImportCode(e.target.value)} aria-label={t.scenarioBuilder.importCode} placeholder={t.scenarioBuilder.importPlaceholder} />
            <Key onClick={handleImport} disabled={importCode.trim() === ""} title={importCode.trim() === "" ? polish.pasteCodeFirst : undefined}>{t.scenarioBuilder.importCode}</Key>
          </div>
        </Bank>
        </div>
        {confirmation}
      </>}
    />
  );
}
