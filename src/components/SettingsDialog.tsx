import { keysOf, showCombo } from "../commands";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Archive, Bot, BookMarked, Cpu, Image, Languages, Mic, Minus, Palette, PenLine, Plus, SpellCheck, Type, Keyboard, Newspaper, Tags, X } from "lucide-react";
import { postingDefault } from "../integrations/posting";
import { defaultDeviceName } from "../project/device";
import { artProviders, type ArtProvider } from "../ai/coverArt";
import { isDesktop } from "../desktop/tauriFs";
import { agents } from "../data/sample";
import { GEMINI_FALLBACK, defaultAgentModels } from "../ai/research";
import { uiLanguages } from "../i18n";
import { themePreview, themes, type NightSchedule, type Theme } from "../theme";
import type { Settings, TextSize } from "../settings";
import { FieldsEditor } from "./FieldsEditor";
import { EditorSection } from "./EditorSection";
import { ShortcutsSection } from "./ShortcutsSection";
import { HouseSection } from "./HouseSection";
import { ListEditor } from "./ListEditor";
import { defaultStatuses } from "../project/lists";
import { LocalAiSection } from "./LocalAiSection";
import { DictationSection } from "./DictationSection";
import { BackupsSection } from "./BackupsSection";

type SectionId = "appearance" | "language" | "writing" | "editor" | "shortcuts" | "house" | "lists" | "dictation" | "agents" | "images" | "links" | "local" | "proof" | "backups";

const sections: { id: SectionId; icon: typeof Palette }[] = [
  { id: "appearance", icon: Palette },
  { id: "language", icon: Languages },
  { id: "writing", icon: PenLine },
  { id: "editor", icon: Type },
  { id: "shortcuts", icon: Keyboard },
  { id: "house", icon: Newspaper },
  { id: "lists", icon: Tags },
  { id: "dictation", icon: Mic },
  { id: "agents", icon: Bot },
  { id: "images", icon: Image },
  { id: "links", icon: BookMarked },
  { id: "local", icon: Cpu },
  { id: "proof", icon: SpellCheck },
  { id: "backups", icon: Archive },
];

interface Props {
  open: boolean;
  startSection?: string;
  onClose: () => void;
  theme: Theme;
  onTheme: (t: Theme) => void;
  night: NightSchedule;
  /** The timer is showing Notturno right now. */
  nightNow: boolean;
  onNight: (n: NightSchedule) => void;
  settings: Settings;
  onChange: (patch: Partial<Settings>) => void;
  /** The open project, for its backups. */
  project: { root: FileSystemDirectoryHandle | null; title: string; onOpenCopy: (handle: FileSystemDirectoryHandle) => Promise<void> };
}

/** All settings in one place, like the Preferences of Mac apps (⌘,). */
export function SettingsDialog({ open, startSection, onClose, theme, onTheme, night, nightNow, onNight, settings, onChange, project }: Props) {
  const { t, i18n } = useTranslation();
  const ref = useRef<HTMLDialogElement>(null);
  const [section, setSection] = useState<SectionId>("appearance");

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && startSection) setSection(startSection as SectionId);
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open, startSection]);

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && onClose()}
      aria-labelledby="settings-title"
      className="settings m-auto h-[min(36rem,90vh)] w-[min(52rem,94vw)] overflow-hidden rounded-xl bg-paper p-0 text-ink shadow-[0_0_0_1px_var(--color-rule),0_30px_80px_-30px_rgb(0_0_0/0.6)]"
    >
      <div className="grid h-full grid-cols-[13rem_1fr] max-sm:grid-cols-[minmax(0,1fr)] max-sm:grid-rows-[auto_minmax(0,1fr)]">
        <nav className="flex flex-col gap-0.5 border-r border-rule bg-chrome p-3 max-sm:flex-row max-sm:overflow-x-auto max-sm:border-r-0 max-sm:border-b">
          <h2 id="settings-title" className="px-2 pt-1 pb-3 text-[20px] font-medium max-sm:sr-only">
            {t("settings.title")}
          </h2>
          {sections.map(({ id, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setSection(id)}
              aria-current={section === id ? "page" : undefined}
              className={`flex shrink-0 items-center gap-2.5 rounded-md px-2.5 py-1.5 text-left text-[13.5px] ${
                section === id ? "bg-paper font-medium shadow-[0_0_0_1px_var(--color-rule)]" : "hover:bg-desk-deep"
              }`}
            >
              <Icon size={15} className="text-graphite" aria-hidden />
              {t(`settings.sections.${id}`)}
            </button>
          ))}
          <p className="mt-auto px-2 text-[11.5px] text-graphite max-sm:hidden">{t("settings.shortcut", { keys: showCombo(keysOf("settings")) })}</p>
        </nav>

        <div className="relative min-h-0 overflow-y-auto p-7 max-sm:px-5">
          <button
            type="button"
            onClick={onClose}
            aria-label={t("settings.close")}
            className="absolute top-4 right-4 rounded-md p-1.5 text-graphite hover:bg-desk-deep hover:text-ink"
          >
            <X size={17} />
          </button>

          {section === "appearance" && (
            <>
              <Field label={t("settings.theme")}>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {themes.map((th) => {
                    const p = themePreview[th];
                    const on = th === theme;
                    return (
                      <button key={th} type="button" aria-pressed={on} onClick={() => onTheme(th)} className="text-left">
                        <span
                          aria-hidden
                          className={`flex h-20 overflow-hidden rounded-md ${
                            on ? "shadow-[0_0_0_2px_var(--color-pencil-blue)]" : "shadow-[0_0_0_1px_var(--color-rule)]"
                          }`}
                          style={{ background: p.desk }}
                        >
                          <span className="w-6" style={{ background: p.chrome, borderRight: `1px solid ${p.ink}22` }} />
                          <span
                            className="m-2.5 flex-1 px-2 pt-1.5 text-[17px] leading-none"
                            style={{ background: p.paper, color: p.ink, fontFamily: p.font }}
                          >
                            Aa
                          </span>
                        </span>
                        <span className={`mt-1.5 block text-[13.5px] ${on ? "font-medium" : ""}`}>{t(`theme.${th}`)}</span>
                      </button>
                    );
                  })}
                </div>
              </Field>
              <Field label={t("settings.night.title")} hint={t("settings.night.hint")}>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-[13.5px]">
                  <Switch checked={night.on} label={t("settings.night.title")} onChange={(on) => onNight({ ...night, on })} />
                  <span className={night.on ? "" : "text-graphite"}>{t("settings.night.from")}</span>
                  <input
                    type="time"
                    value={night.from}
                    disabled={!night.on}
                    aria-label={t("settings.night.fromLabel")}
                    onChange={(e) => e.target.value && onNight({ ...night, from: e.target.value })}
                    className="rounded-md bg-desk-deep px-2 py-1 text-[13.5px] tabular-nums disabled:opacity-40"
                  />
                  <span className={night.on ? "" : "text-graphite"}>{t("settings.night.to")}</span>
                  <input
                    type="time"
                    value={night.to}
                    disabled={!night.on}
                    aria-label={t("settings.night.toLabel")}
                    onChange={(e) => e.target.value && onNight({ ...night, to: e.target.value })}
                    className="rounded-md bg-desk-deep px-2 py-1 text-[13.5px] tabular-nums disabled:opacity-40"
                  />
                </div>
                {night.on && theme !== "notturno" && (
                  <p className="mt-2 text-[12.5px] text-graphite" aria-live="polite">
                    {nightNow
                      ? t("settings.night.activeNow", { time: night.to, theme: t(`theme.${theme}`) })
                      : t("settings.night.later", { time: night.from })}
                  </p>
                )}
                {theme === "notturno" && <p className="mt-2 text-[12.5px] text-graphite">{t("settings.night.always")}</p>}
              </Field>
              <Field label={t("settings.textSize")} hint={t("settings.textSizeHint")}>
                <Segmented<TextSize>
                  value={settings.textSize}
                  onChange={(textSize) => onChange({ textSize })}
                  options={[
                    { value: "s", label: t("settings.sizes.s") },
                    { value: "m", label: t("settings.sizes.m") },
                    { value: "l", label: t("settings.sizes.l") },
                  ]}
                />
              </Field>
            </>
          )}

          {section === "language" && (
            <>
              <Field label={t("app.language")} hint={t("settings.uiLanguageHint")}>
                <Segmented
                  value={i18n.language.slice(0, 2)}
                  onChange={(code) => void i18n.changeLanguage(code)}
                  options={uiLanguages.map((l) => ({ value: l.code, label: l.label }))}
                />
              </Field>
              <Field label={t("settings.manuscriptLanguage")} hint={t("settings.manuscriptLanguageHint")}>
                <Segmented
                  value={settings.manuscriptLanguage}
                  onChange={(manuscriptLanguage) => onChange({ manuscriptLanguage })}
                  options={uiLanguages.map((l) => ({ value: l.code, label: l.label }))}
                />
              </Field>
            </>
          )}

          {section === "writing" && (
            <>
              <Field label={t("settings.dailyGoal")} hint={t("settings.dailyGoalHint")}>
                <Stepper
                  value={settings.dailyGoal}
                  step={250}
                  min={0}
                  label={t("settings.dailyGoal")}
                  unit={t("settings.words")}
                  onChange={(dailyGoal) => onChange({ dailyGoal })}
                />
              </Field>
              <Field label={t("settings.storyYear")} hint={t("settings.storyYearHint")}>
                <Stepper
                  value={settings.storyYear}
                  step={1}
                  min={1}
                  label={t("settings.storyYear")}
                  onChange={(storyYear) => onChange({ storyYear })}
                />
              </Field>
            </>
          )}

          {open && section === "backups" && <BackupsSection {...project} />}

          {section === "editor" && <EditorSection />}
          {open && section === "shortcuts" && <ShortcutsSection />}
          {section === "house" && <HouseSection house={settings.house} italian={settings.manuscriptLanguage === "it"} onChange={(house) => onChange({ house })} />}

          {section === "lists" && (
            <>
              <p className="mb-5 max-w-[60ch] text-[13.5px] text-graphite">{t("lists.intro")}</p>
              <ListEditor
                title={t("lists.statuses")}
                hint={t("lists.statusesHint")}
                prefix="status"
                items={(settings.statuses ?? defaultStatuses).map((s) => ({ ...s, name: s.name || t(`status.${s.id}`) }))}
                onChange={(statuses) => onChange({ statuses })}
              />
              <ListEditor title={t("lists.labels")} hint={t("lists.labelsHint")} prefix="label" items={settings.labels ?? []} onChange={(labels) => onChange({ labels })} />
              <ListEditor title={t("lists.keywords")} hint={t("lists.keywordsHint")} prefix="keyword" items={settings.keywords ?? []} onChange={(keywords) => onChange({ keywords })} />
              <FieldsEditor fields={settings.fields ?? []} onChange={(fields) => onChange({ fields })} />
            </>
          )}

          {section === "dictation" && <DictationSection settings={settings} onChange={onChange} />}

          {section === "agents" && (
            <>
              <p className="mb-5 max-w-[60ch] text-[13.5px] text-graphite">{t("settings.agentsIntro")}</p>
              <ul className="divide-y divide-rule border-y border-rule">
                {agents.map((a) => {
                  const on = settings.enabledAgents.includes(a.id);
                  const name = a.id === "manuscript" ? t("research.manuscript") : a.id === "custom" ? t("research.custom") : a.name;
                  const keyId = a.id === "custom" ? "custom" : a.id;
                  return (
                    <li key={a.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3">
                      <Switch
                        checked={on}
                        label={name}
                        onChange={(v) =>
                          onChange({
                            enabledAgents: v
                              ? [...settings.enabledAgents, a.id]
                              : settings.enabledAgents.filter((x) => x !== a.id),
                          })
                        }
                      />
                      <span className="w-24 text-[14px] font-medium">{name}</span>
                      {a.id === "custom" || a.id === "openrouter" ? (
                        <span className="flex min-w-0 flex-1 flex-wrap gap-2">
                          {a.id === "custom" ? (
                            <input
                              aria-label={t("settings.customUrl")}
                              title={t("settings.customUrl")}
                              value={settings.customAgentUrl}
                              onChange={(e) => onChange({ customAgentUrl: e.target.value })}
                              className="min-w-0 flex-1 rounded-md border border-rule bg-transparent px-2.5 py-1 font-mono text-[12.5px] focus:border-pencil-blue focus:outline-none"
                            />
                          ) : (
                            <span className="flex min-w-0 flex-1 items-center px-2.5 text-[12px] text-graphite">openrouter.ai/api/v1</span>
                          )}
                          <input
                            type="password"
                            autoComplete="off"
                            aria-label={t("settings.apiKey", { agent: name })}
                            placeholder={t(a.id === "custom" ? "settings.customKey" : "settings.apiKeyPlaceholder")}
                            value={settings.apiKeys[keyId] ?? ""}
                            onChange={(e) => onChange({ apiKeys: { ...settings.apiKeys, [keyId]: e.target.value } })}
                            className="w-32 rounded-md border border-rule bg-transparent px-2.5 py-1 font-mono text-[12.5px] focus:border-pencil-blue focus:outline-none"
                          />
                        </span>
                      ) : a.id === "manuscript" ? (
                        <span className="min-w-0 flex-1 text-[12.5px] text-graphite">{t("settings.manuscriptAgent")}</span>
                      ) : a.local ? (
                        <input
                          aria-label={t("settings.ollamaUrl")}
                          value={settings.ollamaUrl}
                          onChange={(e) => onChange({ ollamaUrl: e.target.value })}
                          className="min-w-0 flex-1 rounded-md border border-rule bg-transparent px-2.5 py-1 font-mono text-[12.5px] focus:border-pencil-blue focus:outline-none"
                        />
                      ) : (
                        <input
                          type="password"
                          autoComplete="off"
                          aria-label={t("settings.apiKey", { agent: a.name })}
                          placeholder={t(a.id === "github" ? "settings.github.token" : "settings.apiKeyPlaceholder")}
                          value={settings.apiKeys[a.id] ?? ""}
                          onChange={(e) => onChange({ apiKeys: { ...settings.apiKeys, [a.id]: e.target.value } })}
                          className="min-w-0 flex-1 rounded-md border border-rule bg-transparent px-2.5 py-1 font-mono text-[12.5px] focus:border-pencil-blue focus:outline-none"
                        />
                      )}
                      {!a.local && (
                        <input
                          aria-label={t("settings.agentModel", { agent: name })}
                          title={t("settings.agentModel", { agent: name })}
                          placeholder={a.id === "custom" ? t("settings.customModel") : defaultAgentModels[a.id]}
                          value={settings.agentModels[a.id] ?? ""}
                          onChange={(e) => onChange({ agentModels: { ...settings.agentModels, [a.id]: e.target.value } })}
                          className="w-36 rounded-md border border-rule bg-transparent px-2.5 py-1 font-mono text-[12px] focus:border-pencil-blue focus:outline-none"
                        />
                      )}
                    </li>
                  );
                })}
              </ul>
              <div className="mt-4 rounded-md border border-rule px-3 py-2.5">
                <p className="text-[13px] font-medium">{t("settings.openrouter.title")}</p>
                <p className="mt-1 max-w-[62ch] text-[12.5px] text-graphite">{t("settings.openrouter.hint")}</p>
              </div>
              <div className="mt-4 rounded-md border border-rule px-3 py-2.5">
                <p className="text-[13px] font-medium">{t("settings.github.title")}</p>
                <p className="mt-1 max-w-[62ch] text-[12.5px] text-graphite">{t("settings.github.hint")}</p>
                {!isDesktop() && <p className="mt-1 text-[12.5px] text-pencil-red">{t("settings.github.desktopOnly")}</p>}
              </div>
              <div className="mt-4 rounded-md border border-rule px-3 py-2.5">
                <p className="text-[13px] font-medium">{t("settings.gemini.title")}</p>
                <p className="mt-1 max-w-[62ch] text-[12.5px] text-graphite">{t("settings.gemini.privacy")}</p>
                <label className="mt-2 flex items-start gap-2 text-[13px]">
                  <input
                    type="checkbox"
                    className="mt-0.5"
                    checked={settings.geminiFallback}
                    onChange={(e) => onChange({ geminiFallback: e.target.checked })}
                  />
                  <span>
                    {t("settings.gemini.fallback")}
                    <span className="block text-[12.5px] text-graphite">{t("settings.gemini.fallbackHint", { model: GEMINI_FALLBACK })}</span>
                  </span>
                </label>
              </div>
              <p className="mt-3 text-[12.5px] text-graphite">{t("settings.keysNotice")}</p>
            </>
          )}

          {section === "images" && <ImagesSection settings={settings} onChange={onChange} />}

          {section === "links" && <LinksSection settings={settings} onChange={onChange} />}

          {section === "local" && (
            <>
              <p className="mb-5 max-w-[60ch] text-[13.5px] text-graphite">{t("localAi.intro")}</p>
              <LocalAiSection
                url={settings.ollamaUrl}
                assigned={settings.localModels}
                onAssign={(localModels) => onChange({ localModels })}
              />
            </>
          )}

          {section === "proof" && (
            <>
            <Field label={t("settings.dictionary")} hint={t("settings.dictionaryHint")}>
              <textarea
                value={settings.dictionary}
                onChange={(e) => onChange({ dictionary: e.target.value })}
                rows={8}
                aria-label={t("settings.dictionary")}
                className="notebook w-full max-w-md resize-none rounded-md border border-rule bg-transparent px-3 text-[15px] leading-[26px] focus:border-pencil-blue focus:outline-none"
              />
            </Field>
            <Field label={t("settings.tics")} hint={t("settings.ticsHint")}>
              <textarea
                value={settings.tics}
                onChange={(e) => onChange({ tics: e.target.value })}
                rows={5}
                aria-label={t("settings.tics")}
                className="notebook w-full max-w-md resize-none rounded-md border border-rule bg-transparent px-3 text-[15px] leading-[26px] focus:border-pencil-blue focus:outline-none"
              />
            </Field>
            </>
          )}
        </div>
      </div>
    </dialog>
  );
}

function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <section className="mb-7">
      <h3 className="text-[14px] font-semibold">{label}</h3>
      {hint && <p className="mt-0.5 mb-2.5 max-w-[60ch] text-[13px] text-graphite">{hint}</p>}
      <div className={hint ? "" : "mt-2.5"}>{children}</div>
    </section>
  );
}

export function Segmented<T extends string>({
  value,
  onChange,
  options,
}: {
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: string }[];
}) {
  return (
    <div role="radiogroup" className="inline-flex rounded-lg bg-desk-deep p-0.5">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          className={`rounded-md px-3 py-1 text-[13.5px] ${
            value === o.value ? "bg-paper font-medium shadow-[0_1px_2px_rgb(0_0_0/0.15)]" : "text-graphite hover:text-ink"
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

function Stepper({
  value,
  step,
  min,
  label,
  unit,
  onChange,
}: {
  value: number;
  step: number;
  min: number;
  label: string;
  unit?: string;
  onChange: (v: number) => void;
}) {
  return (
    <div className="inline-flex items-center gap-1 rounded-lg bg-desk-deep p-0.5">
      <button
        type="button"
        aria-label={`${label} −${step}`}
        onClick={() => onChange(Math.max(min, value - step))}
        className="rounded-md p-1.5 hover:bg-paper"
      >
        <Minus size={14} />
      </button>
      <input
        inputMode="numeric"
        aria-label={label}
        value={value}
        onChange={(e) => {
          const n = Number(e.target.value.replace(/\D/g, ""));
          if (Number.isFinite(n)) onChange(Math.max(min, n));
        }}
        className="w-20 bg-transparent text-center text-[14px] tabular-nums focus:outline-none"
      />
      {unit && <span className="pr-1 text-[13px] text-graphite">{unit}</span>}
      <button
        type="button"
        aria-label={`${label} +${step}`}
        onClick={() => onChange(value + step)}
        className="rounded-md p-1.5 hover:bg-paper"
      >
        <Plus size={14} />
      </button>
    </div>
  );
}

function Switch({ checked, label, onChange }: { checked: boolean; label: string; onChange: (v: boolean) => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={`relative h-5 w-9 shrink-0 rounded-full transition-colors ${checked ? "bg-pencil-blue" : "bg-rule"}`}
    >
      <span
        className={`absolute top-0.5 left-0.5 size-4 rounded-full bg-paper shadow transition-transform ${
          checked ? "translate-x-4" : ""
        }`}
      />
    </button>
  );
}

/** Which image model draws cover pictures. Keys for OpenAI and Gemini are the research ones. */
function ImagesSection({ settings, onChange }: { settings: Settings; onChange: (patch: Partial<Settings>) => void }) {
  const { t } = useTranslation();
  const c = settings.coverArt;
  const set = (patch: Partial<Settings["coverArt"]>) => onChange({ coverArt: { ...c, ...patch } });
  const info = artProviders.find((p) => p.id === c.provider)!;
  const input = "min-w-0 flex-1 rounded-md border border-rule bg-transparent px-2.5 py-1 font-mono text-[12.5px] focus:border-pencil-blue focus:outline-none";
  return (
    <>
      <p className="mb-5 max-w-[60ch] text-[13.5px] text-graphite">{t("settings.images.intro")}</p>
      <Field label={t("settings.images.provider")}>
        <Segmented<ArtProvider>
          value={c.provider}
          onChange={(provider) => set({ provider })}
          options={artProviders.map((p) => ({ value: p.id, label: t(`cover.providers.${p.id}`) }))}
        />
        <p className="mt-2 max-w-[60ch] text-[12.5px] text-graphite">{t(`settings.images.about.${c.provider}`)}</p>
        {info.desktopOnly && !isDesktop() && <p className="mt-1 text-[12.5px] text-pencil-red">{t("cover.desktopOnly")}</p>}
      </Field>
      {c.provider === "local" ? (
        <Field label={t("settings.images.localUrl")} hint={t("settings.images.localHint")}>
          <input value={c.localUrl} onChange={(e) => set({ localUrl: e.target.value })} aria-label={t("settings.images.localUrl")} className={input} />
        </Field>
      ) : (
        <>
          {c.provider === "bfl" ? (
            <Field label={t("settings.apiKey", { agent: "FLUX" })}>
              <input
                type="password"
                autoComplete="off"
                placeholder={t("settings.apiKeyPlaceholder")}
                value={settings.apiKeys.bfl ?? ""}
                onChange={(e) => onChange({ apiKeys: { ...settings.apiKeys, bfl: e.target.value } })}
                aria-label={t("settings.apiKey", { agent: "FLUX" })}
                className={input}
              />
            </Field>
          ) : (
            <p className="mb-7 text-[13px] text-graphite">
              {settings.apiKeys[info.keyOf!]?.trim() ? t("settings.images.sharedKey", { agent: info.keyOf === "gpt" ? "GPT" : "Gemini" }) : t("settings.images.noKey", { agent: info.keyOf === "gpt" ? "GPT" : "Gemini" })}
            </p>
          )}
          <Field label={t("settings.images.model")} hint={t("settings.images.modelHint")}>
            <input
              value={c.models[c.provider] ?? ""}
              placeholder={info.model}
              onChange={(e) => set({ models: { ...c.models, [c.provider]: e.target.value } })}
              aria-label={t("settings.images.model")}
              className={input}
            />
          </Field>
        </>
      )}
    </>
  );
}

/** Programs and accounts Nonpaper talks to: Zotero for references, blogs and social for excerpts. */
function LinksSection({ settings, onChange }: { settings: Settings; onChange: (patch: Partial<Settings>) => void }) {
  const { t } = useTranslation();
  const z = settings.zotero;
  const set = (patch: Partial<Settings["zotero"]>) => onChange({ zotero: { ...z, ...patch } });
  const input = "min-w-0 flex-1 rounded-md border border-rule bg-transparent px-2.5 py-1 font-mono text-[12.5px] focus:border-pencil-blue focus:outline-none";
  return (
    <>
      <p className="mb-5 max-w-[60ch] text-[13.5px] text-graphite">{t("settings.links.intro")}</p>
      <Field label="Zotero" hint={t(z.source === "local" ? "settings.links.localHint" : "settings.links.webHint")}>
        <Segmented
          value={z.source}
          onChange={(source) => set({ source })}
          options={[
            { value: "local", label: t("settings.links.local") },
            { value: "web", label: t("settings.links.web") },
          ]}
        />
      </Field>
      {z.source === "web" && (
        <>
          <Field label={t("settings.links.userId")}>
            <input value={z.userId} onChange={(e) => set({ userId: e.target.value })} inputMode="numeric" aria-label={t("settings.links.userId")} className={input} />
          </Field>
          <Field label={t("settings.apiKey", { agent: "Zotero" })}>
            <input
              type="password"
              autoComplete="off"
              value={settings.apiKeys.zotero ?? ""}
              onChange={(e) => onChange({ apiKeys: { ...settings.apiKeys, zotero: e.target.value } })}
              aria-label={t("settings.apiKey", { agent: "Zotero" })}
              className={input}
            />
          </Field>
        </>
      )}
      <Field label={t("settings.links.style")} hint={t("settings.links.styleHint")}>
        <input value={z.style} onChange={(e) => set({ style: e.target.value })} aria-label={t("settings.links.style")} className={input} />
      </Field>
      <PostingFields settings={settings} onChange={onChange} input={input} />
      <p className="mt-7 mb-4 max-w-[60ch] text-[13.5px] text-graphite">{t("settings.sync.intro")}</p>
      <Field label={t("settings.sync.device")} hint={t("settings.sync.deviceHint")}>
        <input
          value={settings.deviceName ?? ""}
          onChange={(e) => onChange({ deviceName: e.target.value })}
          placeholder={defaultDeviceName()}
          aria-label={t("settings.sync.device")}
          className={input}
        />
      </Field>
    </>
  );
}

/** Blog and social accounts, for sharing excerpts from Book › Publish. */
function PostingFields({ settings, onChange, input }: { settings: Settings; onChange: (patch: Partial<Settings>) => void; input: string }) {
  const { t } = useTranslation();
  const p = { ...postingDefault, ...settings.posting };
  const set = (patch: Partial<typeof p>) => onChange({ posting: { ...p, ...patch } });
  const secret = (id: string, label: string) => (
    <input
      type="password"
      autoComplete="off"
      value={settings.apiKeys[id] ?? ""}
      onChange={(e) => onChange({ apiKeys: { ...settings.apiKeys, [id]: e.target.value } })}
      aria-label={label}
      placeholder={label}
      className={input}
    />
  );
  const text = (value: string, onValue: (v: string) => void, label: string, placeholder: string) => (
    <input value={value} onChange={(e) => onValue(e.target.value)} aria-label={label} placeholder={placeholder} className={input} />
  );
  return (
    <>
      <p className="mt-7 mb-4 max-w-[60ch] text-[13.5px] text-graphite">{t("settings.posting.intro")}</p>
      <Field label="WordPress" hint={t("settings.posting.wordpressHint")}>
        <div className="flex flex-1 flex-col gap-1.5">
          {text(p.wordpressSite, (wordpressSite) => set({ wordpressSite }), t("settings.posting.site", { name: "WordPress" }), "https://")}
          {text(p.wordpressUser, (wordpressUser) => set({ wordpressUser }), t("settings.posting.user"), t("settings.posting.user"))}
          {secret("wordpress", t("settings.posting.appPassword"))}
        </div>
      </Field>
      <Field label="Ghost" hint={t("settings.posting.ghostHint")}>
        <div className="flex flex-1 flex-col gap-1.5">
          {text(p.ghostSite, (ghostSite) => set({ ghostSite }), t("settings.posting.site", { name: "Ghost" }), "https://")}
          {secret("ghost", t("settings.posting.adminKey"))}
        </div>
      </Field>
      <Field label="Mastodon" hint={t("settings.posting.mastodonHint")}>
        <div className="flex flex-1 flex-col gap-1.5">
          {text(p.mastodonInstance, (mastodonInstance) => set({ mastodonInstance }), t("settings.posting.instance"), "https://mastodon.social")}
          {secret("mastodon", t("settings.posting.token"))}
        </div>
      </Field>
      <Field label="Bluesky" hint={t("settings.posting.blueskyHint")}>
        <div className="flex flex-1 flex-col gap-1.5">
          {text(p.blueskyHandle, (blueskyHandle) => set({ blueskyHandle }), t("settings.posting.handle"), "nome.bsky.social")}
          {secret("bluesky", t("settings.posting.appPassword"))}
        </div>
      </Field>
      <p className="mt-3 max-w-[60ch] text-[12.5px] text-graphite">{t("settings.posting.manualHint")}</p>
    </>
  );
}
