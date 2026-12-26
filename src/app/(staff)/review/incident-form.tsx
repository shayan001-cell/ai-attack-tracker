"use client";

import { startTransition, useActionState, useMemo, useState, type FormEvent } from "react";
import type { ActionState } from "@/lib/action-result";
import {
  ATTACK_TYPES_BY_CATEGORY,
  ATTACK_TYPE_LABEL,
  CATEGORY_LABEL,
  CONFIDENCE_LABEL,
  GEO_SCOPE_LABEL,
  PRECISION_LABEL,
  SECTORS,
} from "@/lib/labels";
import { SAFETY_LABEL, SEVERITY_LABEL, computeSeverity, type SafetyImpactLevel } from "@/lib/severity";
import { Alert, buttonClass, inputClass } from "@/components/ui";

export type IncidentFormValues = {
  title: string;
  summary: string;
  category: keyof typeof CATEGORY_LABEL;
  attackType: keyof typeof ATTACK_TYPE_LABEL;
  sector: string | null;
  impact: string | null;
  protectionAdvice: string | null;
  peopleAffected: number | null;
  financialLossUsd: string | null;
  safetyImpact: SafetyImpactLevel;
  severity: keyof typeof SEVERITY_LABEL | null;
  severityOverrideReason: string | null;
  confidence: keyof typeof CONFIDENCE_LABEL;
  occurredAt: string | null;
  occurredAtPrecision: keyof typeof PRECISION_LABEL;
  geoScope: keyof typeof GEO_SCOPE_LABEL;
  countries: string[];
  sources: { url: string; title: string; publisher: string | null }[];
  timeline: { date: string; description: string }[];
};

export const EMPTY_INCIDENT: IncidentFormValues = {
  title: "",
  summary: "",
  category: "USING_AI",
  attackType: "DEEPFAKE_FRAUD",
  sector: null,
  impact: null,
  protectionAdvice: null,
  peopleAffected: null,
  financialLossUsd: null,
  safetyImpact: "UNKNOWN",
  severity: null,
  severityOverrideReason: null,
  confidence: "LOW",
  occurredAt: null,
  occurredAtPrecision: "UNKNOWN",
  geoScope: "UNKNOWN",
  countries: [],
  sources: [],
  timeline: [],
};

function AiMark({ show }: { show: boolean }) {
  if (!show) return null;
  return (
    <span className="ml-2 inline-block rounded border border-purple-800 bg-purple-50 px-1.5 text-xs font-semibold text-purple-900">
      AI-filled<span className="sr-only">: this value was written by AI and not yet checked by a person</span>
    </span>
  );
}

const labelClass = "mb-1 block text-sm font-semibold text-slate-900";
const hintClass = "mb-1 text-sm text-slate-700";
const legendClass = "mb-2 text-base font-semibold text-slate-950";

export function IncidentForm({
  action,
  initial,
  incidentId,
  aiFilledFields = [],
  countryOptions,
  mode,
}: {
  action: (prev: ActionState, form: FormData) => Promise<ActionState>;
  initial: IncidentFormValues;
  incidentId?: string;
  aiFilledFields?: string[];
  countryOptions: { code: string; name: string }[];
  mode: "create" | "edit";
}) {
  const [state, formAction, pending] = useActionState(action, null);

  // Submit by hand so that the browser keeps what was typed when the server
  // answers with an error. (A plain form action clears the fields afterwards.)
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    startTransition(() => formAction(data));
  }
  const ai = (field: string) => aiFilledFields.includes(field);

  const [category, setCategory] = useState(initial.category);
  const [geoScope, setGeoScope] = useState(initial.geoScope);
  const [people, setPeople] = useState(initial.peopleAffected === null ? "" : String(initial.peopleAffected));
  const [loss, setLoss] = useState(initial.financialLossUsd ?? "");
  const [safety, setSafety] = useState<SafetyImpactLevel>(initial.safetyImpact);
  const [countryFilter, setCountryFilter] = useState("");
  const [selected, setSelected] = useState<Set<string>>(new Set(initial.countries));

  const computed = useMemo(() => {
    const p = /^\d+$/.test(people.replace(/[,\s]/g, "")) ? Number(people.replace(/[,\s]/g, "")) : null;
    const cleanLoss = loss.replace(/[,\s$]/g, "");
    const l = /^\d+$/.test(cleanLoss) ? BigInt(cleanLoss) : null;
    return computeSeverity({ peopleAffected: p, financialLossUsd: l, safetyImpact: safety });
  }, [people, loss, safety]);

  const sourceRows = [...initial.sources, { url: "", title: "", publisher: "" }, { url: "", title: "", publisher: "" }];
  const timelineRows = [...initial.timeline, { date: "", description: "" }, { date: "", description: "" }];
  const visibleCountries = countryOptions.filter(
    (c) => selected.has(c.code) || c.name.toLowerCase().includes(countryFilter.trim().toLowerCase()),
  );

  return (
    <form action={formAction} onSubmit={submit} className="space-y-6">
      {incidentId ? <input type="hidden" name="incidentId" value={incidentId} /> : null}

      <fieldset className="space-y-4">
        <legend className={legendClass}>What happened</legend>
        <div>
          <label htmlFor="title" className={labelClass}>
            Title <AiMark show={ai("title")} />
          </label>
          <input id="title" name="title" className={inputClass} defaultValue={initial.title} required maxLength={200} />
        </div>
        <div>
          <label htmlFor="summary" className={labelClass}>
            Plain-language summary <AiMark show={ai("summary")} />
          </label>
          <p id="summary-hint" className={hintClass}>
            Write only what the sources support. Leave out exploit details, victims&apos; personal data and unproven
            accusations.
          </p>
          <textarea
            id="summary"
            name="summary"
            rows={5}
            className={inputClass}
            defaultValue={initial.summary}
            aria-describedby="summary-hint"
            required
            maxLength={4000}
          />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="category" className={labelClass}>
              Category <AiMark show={ai("category")} />
            </label>
            <select
              id="category"
              name="category"
              className={inputClass}
              value={category}
              onChange={(e) => setCategory(e.target.value as typeof category)}
            >
              {Object.entries(CATEGORY_LABEL).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="attackType" className={labelClass}>
              Attack type <AiMark show={ai("attackType")} />
            </label>
            <select
              id="attackType"
              name="attackType"
              className={inputClass}
              key={category}
              defaultValue={
                (ATTACK_TYPES_BY_CATEGORY[category] as readonly string[]).includes(initial.attackType)
                  ? initial.attackType
                  : ATTACK_TYPES_BY_CATEGORY[category][0]
              }
            >
              {ATTACK_TYPES_BY_CATEGORY[category].map((value) => (
                <option key={value} value={value}>
                  {ATTACK_TYPE_LABEL[value]}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="sector" className={labelClass}>
              Sector <AiMark show={ai("sector")} />
            </label>
            <select id="sector" name="sector" className={inputClass} defaultValue={initial.sector ?? ""}>
              <option value="">Unknown</option>
              {SECTORS.map((sector) => (
                <option key={sector} value={sector}>
                  {sector}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="confidence" className={labelClass}>
              Confidence in the facts <AiMark show={ai("confidence")} />
            </label>
            <select id="confidence" name="confidence" className={inputClass} defaultValue={initial.confidence}>
              {Object.entries(CONFIDENCE_LABEL).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div>
          <label htmlFor="impact" className={labelClass}>
            Impact <AiMark show={ai("impact")} />
          </label>
          <textarea id="impact" name="impact" rows={3} className={inputClass} defaultValue={initial.impact ?? ""} maxLength={4000} />
        </div>
        <div>
          <label htmlFor="protectionAdvice" className={labelClass}>
            How to protect yourself <AiMark show={ai("protectionAdvice")} />
          </label>
          <textarea
            id="protectionAdvice"
            name="protectionAdvice"
            rows={3}
            className={inputClass}
            defaultValue={initial.protectionAdvice ?? ""}
            maxLength={4000}
          />
        </div>
      </fieldset>

      <fieldset className="space-y-4">
        <legend className={legendClass}>Severity</legend>
        <p className="text-sm text-slate-700">
          Leave a box empty when the fact is unknown. Never guess. The level is worked out from these three facts.
        </p>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="peopleAffected" className={labelClass}>
              People affected <AiMark show={ai("peopleAffected")} />
            </label>
            <input
              id="peopleAffected"
              name="peopleAffected"
              inputMode="numeric"
              className={inputClass}
              value={people}
              onChange={(e) => setPeople(e.target.value)}
              placeholder="Unknown"
            />
          </div>
          <div>
            <label htmlFor="financialLossUsd" className={labelClass}>
              Financial loss in US dollars <AiMark show={ai("financialLossUsd")} />
            </label>
            <input
              id="financialLossUsd"
              name="financialLossUsd"
              inputMode="numeric"
              className={inputClass}
              value={loss}
              onChange={(e) => setLoss(e.target.value)}
              placeholder="Unknown"
            />
          </div>
        </div>
        <div>
          <label htmlFor="safetyImpact" className={labelClass}>
            Safety impact <AiMark show={ai("safetyImpact")} />
          </label>
          <select
            id="safetyImpact"
            name="safetyImpact"
            className={inputClass}
            value={safety}
            onChange={(e) => setSafety(e.target.value as SafetyImpactLevel)}
          >
            {Object.entries(SAFETY_LABEL).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </div>
        <p role="status" className="rounded-md border border-slate-300 bg-slate-50 px-4 py-3 text-sm text-slate-900">
          {computed ? (
            <>
              Severity from the rules: <strong>{SEVERITY_LABEL[computed]}</strong>
              {computed === "HIGH" || computed === "CRITICAL" ? ". Two different reviewers must approve." : "."}
            </>
          ) : (
            <>All three facts are unknown, so choose a level below and explain why.</>
          )}
        </p>
        {computed ? null : (
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="severityOverride" className={labelClass}>
                Severity chosen by reviewer <AiMark show={ai("severity")} />
              </label>
              <select
                id="severityOverride"
                name="severityOverride"
                className={inputClass}
                defaultValue={initial.severity ?? ""}
              >
                <option value="">Not set</option>
                {Object.entries(SEVERITY_LABEL).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="severityOverrideReason" className={labelClass}>
                Why this level
              </label>
              <input
                id="severityOverrideReason"
                name="severityOverrideReason"
                className={inputClass}
                defaultValue={initial.severityOverrideReason ?? ""}
                maxLength={500}
              />
            </div>
          </div>
        )}
      </fieldset>

      <fieldset className="space-y-4">
        <legend className={legendClass}>When and where</legend>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="occurredAt" className={labelClass}>
              Date of the incident
            </label>
            <input id="occurredAt" name="occurredAt" type="date" className={inputClass} defaultValue={initial.occurredAt ?? ""} />
          </div>
          <div>
            <label htmlFor="occurredAtPrecision" className={labelClass}>
              How exact is the date
            </label>
            <select
              id="occurredAtPrecision"
              name="occurredAtPrecision"
              className={inputClass}
              defaultValue={initial.occurredAtPrecision}
            >
              {Object.entries(PRECISION_LABEL).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div>
          <label htmlFor="geoScope" className={labelClass}>
            Where <AiMark show={ai("countries")} />
          </label>
          <select
            id="geoScope"
            name="geoScope"
            className={inputClass}
            value={geoScope}
            onChange={(e) => setGeoScope(e.target.value as typeof geoScope)}
          >
            {Object.entries(GEO_SCOPE_LABEL).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </div>
        {geoScope === "COUNTRY" ? (
          <div>
            <label htmlFor="countryFilter" className={labelClass}>
              Affected countries ({selected.size} chosen)
            </label>
            <input
              id="countryFilter"
              className={inputClass}
              placeholder="Type to find a country"
              value={countryFilter}
              onChange={(e) => setCountryFilter(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") e.preventDefault();
              }}
            />
            <div
              role="group"
              aria-label="Countries"
              className="mt-2 grid max-h-56 gap-x-4 overflow-y-auto rounded-md border border-slate-400 bg-white p-3 sm:grid-cols-2"
            >
              {visibleCountries.map((c) => (
                <label key={c.code} className="flex min-h-8 items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    className="h-5 w-5"
                    checked={selected.has(c.code)}
                    onChange={(e) => {
                      const next = new Set(selected);
                      if (e.target.checked) next.add(c.code);
                      else next.delete(c.code);
                      setSelected(next);
                    }}
                  />
                  {c.name}
                </label>
              ))}
              {visibleCountries.length === 0 ? <p className="text-sm text-slate-700">No country matches.</p> : null}
            </div>
            {[...selected].map((code) => (
              <input key={code} type="hidden" name="countries" value={code} />
            ))}
          </div>
        ) : null}
      </fieldset>

      <fieldset className="space-y-3">
        <legend className={legendClass}>Sources</legend>
        <p className="text-sm text-slate-700">At least one source is needed before approval. Empty rows are ignored.</p>
        {sourceRows.map((row, i) => (
          <div key={i} className="grid gap-2 rounded-md border border-slate-300 p-3 sm:grid-cols-3">
            <div className="sm:col-span-3">
              <label htmlFor={`sourceUrl-${i}`} className={labelClass}>
                Source {i + 1} web address
              </label>
              <input
                id={`sourceUrl-${i}`}
                name="sourceUrl"
                type="url"
                className={inputClass}
                defaultValue={row.url}
                placeholder="https://"
              />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor={`sourceTitle-${i}`} className={labelClass}>
                Title
              </label>
              <input id={`sourceTitle-${i}`} name="sourceTitle" className={inputClass} defaultValue={row.title} maxLength={300} />
            </div>
            <div>
              <label htmlFor={`sourcePublisher-${i}`} className={labelClass}>
                Publisher
              </label>
              <input
                id={`sourcePublisher-${i}`}
                name="sourcePublisher"
                className={inputClass}
                defaultValue={row.publisher ?? ""}
                maxLength={200}
              />
            </div>
          </div>
        ))}
      </fieldset>

      <fieldset className="space-y-3">
        <legend className={legendClass}>Timeline</legend>
        <p className="text-sm text-slate-700">Optional. Empty rows are ignored.</p>
        {timelineRows.map((row, i) => (
          <div key={i} className="grid gap-2 sm:grid-cols-[11rem_1fr]">
            <div>
              <label htmlFor={`timelineDate-${i}`} className={labelClass}>
                Date {i + 1}
              </label>
              <input id={`timelineDate-${i}`} name="timelineDate" type="date" className={inputClass} defaultValue={row.date} />
            </div>
            <div>
              <label htmlFor={`timelineDescription-${i}`} className={labelClass}>
                What happened
              </label>
              <input
                id={`timelineDescription-${i}`}
                name="timelineDescription"
                className={inputClass}
                defaultValue={row.description}
                maxLength={500}
              />
            </div>
          </div>
        ))}
      </fieldset>

      {mode === "edit" ? (
        <fieldset className="space-y-4">
          <legend className={legendClass}>About this change</legend>
          <div>
            <label htmlFor="reason" className={labelClass}>
              Reason for the change
            </label>
            <p id="reason-hint" className={hintClass}>
              Recorded in the audit log.
            </p>
            <input id="reason" name="reason" className={inputClass} aria-describedby="reason-hint" required minLength={3} maxLength={1000} />
          </div>
          <div>
            <label htmlFor="publicNote" className={labelClass}>
              Public change note (optional)
            </label>
            <p id="publicNote-hint" className={hintClass}>
              Shown in the incident&apos;s public change history once it is verified.
            </p>
            <input id="publicNote" name="publicNote" className={inputClass} aria-describedby="publicNote-hint" maxLength={500} />
          </div>
        </fieldset>
      ) : null}

      {state ? <Alert tone={state.ok ? "success" : "error"}>{state.message}</Alert> : null}
      <button type="submit" className={buttonClass} disabled={pending}>
        {pending ? "Saving…" : mode === "create" ? "Add to the review queue" : "Save changes"}
      </button>
    </form>
  );
}
