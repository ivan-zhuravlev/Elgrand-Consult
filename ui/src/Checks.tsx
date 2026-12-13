// Guided checks from the service manual. Each check watches live data for its conditions,
// measures, and saves the result (Documents\Elgrand Consult\checks.jsonl, and a mark in the
// recording if one is running).

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";

import { asUiError, backend, type CheckRecord, type UiError } from "./api";
import { formatValue } from "./format";
import type { Dict, Lang } from "./i18n";
import type { Series } from "./Live";
import { engineState, isWarm, lastWindow, o2Swings, stateHeld } from "./norms";
import { ASSUMED_VG33E, formulaText, refreshTimingCal, setTimingCalEnabled, useTimingCal } from "./timingCal";
import { setSpeedCal, speedFactor, tyreDiameter, useSpeedCal } from "./speedCal";
import { Chart } from "./Chart";
import { Icon } from "./Icon";

interface BodyProps {
  ctx: Ctx;
  saved: CheckRecord[];
}

interface Ctx {
  t: Dict;
  lang: Lang;
  latest: Record<string, number>;
  history: Map<string, Series>;
  /// Up to 15 minutes, for slow checks such as the thermostat.
  longHistory?: Map<string, Series>;
  now: number;
  live: boolean;
  save(check: string, summary: string, data: Record<string, unknown>): Promise<void>;
}

import { l as x } from "./manual";

const T = {
  startLive: x("Для проверок нужны живые данные — нажмите «Старт» на вкладке «Живые данные».", "Checks need live data — press Start on the Live data tab."),
  conditions: x("Условия", "Conditions"),
  warm: x("Двигатель прогрет (ОЖ ≥ 80 °C)", "Engine warm (coolant ≥ 80 °C)"),
  idle: x("Холостой ход, дроссель закрыт", "Idle, throttle closed"),
  keyOn: x("Зажигание включено, двигатель стоит", "Key on, engine off"),
  rpm2000: x("≈2000 об/мин держатся 10 с", "≈2000 rpm held for 10 s"),
  noLoads: x("Кондиционер, фары, вентилятор печки выключены; руль прямо; селектор N или P", "A/C, lights, heater fan off; wheels straight; selector N or P"),
  measure: x("Измерить 10 с", "Measure 10 s"),
  measuring: x("Идёт измерение…", "Measuring…"),
  save: x("Сохранить результат", "Save result"),
  saved: x("Сохранено", "Saved"),
  ok: x("в норме", "OK"),
  bad: x("вне нормы", "out of range"),
  history: x("Сохранённые результаты", "Saved results"),
  none: x("пока нет", "none yet"),
};

function Cond({ ok, children }: { ok: boolean; children: ReactNode }) {
  return (
    <li className={ok ? "cond ok" : "cond"}>
      <Icon kind={ok ? "done" : "pending"} className="cond-icon" />
      {children}
    </li>
  );
}

function Verdict({ ok, lang }: { ok: boolean; lang: Lang }) {
  return <em className={ok ? "verdict ok" : "verdict bad"}>{(ok ? T.ok : T.bad)[lang]}</em>;
}

const avg = (v: number[]) => (v.length ? v.reduce((a, b) => a + b, 0) / v.length : NaN);

/// Collects `ms` of a param from now on, then calls back with the values.
function useMeasure(ctx: Ctx, ms: number) {
  const [start, setStart] = useState<number | null>(null);
  const [result, setResult] = useState<Record<string, number[]> | null>(null);
  const ids = useRef<string[]>([]);
  useEffect(() => {
    if (start === null || ctx.now - start < ms) return;
    const out: Record<string, number[]> = {};
    for (const id of ids.current) {
      const s = ctx.history.get(id);
      out[id] = s ? s.v.filter((_, i) => s.t[i] >= start) : [];
    }
    setResult(out);
    setStart(null);
  }, [ctx.now, start, ms, ctx.history]);
  return {
    running: start !== null,
    result,
    begin(params: string[]) {
      ids.current = params;
      setResult(null);
      setStart(ctx.now);
    },
  };
}

function SaveButton({ ctx, onSave }: { ctx: Ctx; onSave: () => Promise<void> }) {
  const [done, setDone] = useState(false);
  return (
    <button
      className="primary small"
      disabled={done}
      onClick={async () => {
        await onSave();
        setDone(true);
      }}
    >
      {done ? `✓ ${T.saved[ctx.lang]}` : T.save[ctx.lang]}
    </button>
  );
}

// 1. Idle speed (p. 138).
function IdleCheck({ ctx }: BodyProps) {
  const { lang, latest } = ctx;
  const [loads, setLoads] = useState(false);
  const m = useMeasure(ctx, 10_000);
  const ready = isWarm(latest) && engineState(latest) === "idle" && loads;
  const rpm = m.result?.rpm ?? [];
  const mean = avg(rpm);
  const ok = mean >= 700 && mean <= 800;
  return (
    <>
      <ul className="conds">
        <Cond ok={isWarm(latest)}>{T.warm[lang]}</Cond>
        <Cond ok={engineState(latest) === "idle"}>{T.idle[lang]}</Cond>
        <Cond ok={loads}>
          <label className="check">
            <input type="checkbox" checked={loads} onChange={(e) => setLoads(e.target.checked)} /> {T.noLoads[lang]}
          </label>
        </Cond>
      </ul>
      <div className="check-run">
        <button className="secondary small" disabled={!ready || m.running} onClick={() => m.begin(["rpm"])}>
          {m.running ? T.measuring[lang] : T.measure[lang]}
        </button>
        {rpm.length > 0 && (
          <>
            <span className="readout">
              {x("среднее", "mean")[lang]} <b className="num">{mean.toFixed(0)}</b> · {Math.min(...rpm).toFixed(0)}–{Math.max(...rpm).toFixed(0)}{" "}
              {x("об/мин", "rpm")[lang]} · {x("норма 750 ± 50", "spec 750 ± 50")[lang]}
            </span>
            <Verdict ok={ok} lang={lang} />
            <SaveButton
              ctx={ctx}
              onSave={() =>
                ctx.save("idle", `${x("ХХ", "Idle")[lang]}: ${mean.toFixed(0)} ${x("об/мин", "rpm")[lang]} (${(ok ? T.ok : T.bad)[lang]})`, {
                  mean,
                  min: Math.min(...rpm),
                  max: Math.max(...rpm),
                  coolant: latest.coolant,
                  ok,
                })
              }
            />
          </>
        )}
      </div>
    </>
  );
}

// 2. Mixture feedback at 2000 rpm (pp. 138–139), the Consult version of the mode-2 lamp test.
function MixtureCheck({ ctx }: BodyProps) {
  const { lang, latest, history, now } = ctx;
  const held = stateHeld(history, now, "rpm2000", 10_000);
  const banks = (["o2_b1", "o2_b2"] as const).filter((id) => latest[id] !== undefined);
  const counts = banks.map((id) => o2Swings(lastWindow(history.get(id), now, 10_000).values));
  const ready = isWarm(latest) && held;
  return (
    <>
      <ul className="conds">
        <Cond ok={isWarm(latest)}>{T.warm[lang]}</Cond>
        <Cond ok={held}>{T.rpm2000[lang]}</Cond>
      </ul>
      <div className="check-run">
        {banks.map((id, i) => (
          <span key={id} className="readout">
            {id === "o2_b1" ? x("Ряд 1", "Bank 1")[lang] : x("Ряд 2", "Bank 2")[lang]}: <b className="num">{counts[i]}</b>{" "}
            {x("переключений за 10 с", "swings in 10 s")[lang]} {ready && <Verdict ok={counts[i] >= 5} lang={lang} />}
          </span>
        ))}
        <span className="fine">{x("Норма: 5 и больше", "Spec: 5 or more")[lang]}</span>
        {ready && (
          <SaveButton
            ctx={ctx}
            onSave={() =>
              ctx.save(
                "mixture",
                `${x("Обратная связь 2000 об/мин", "Feedback 2000 rpm")[lang]}: ${banks.map((id, i) => `${id === "o2_b1" ? "0x09" : "0x0A"}=${counts[i]}`).join(", ")}`,
                Object.fromEntries(banks.map((id, i) => [id, counts[i]])),
              )
            }
          />
        )}
      </div>
    </>
  );
}

// 3. Throttle sensor sweep (p. 142).
function TpsCheck({ ctx }: BodyProps) {
  const { lang, latest } = ctx;
  const [track, setTrack] = useState<{ min: number; max: number } | null>(null);
  const v = latest.tps;
  useEffect(() => {
    if (track && v !== undefined) setTrack((tr) => (tr ? { min: Math.min(tr.min, v), max: Math.max(tr.max, v) } : tr));
  }, [v]);
  const keyOn = engineState(latest) === "keyOn";
  return (
    <>
      <ul className="conds">
        <Cond ok={keyOn}>{T.keyOn[lang]}</Cond>
      </ul>
      <p className="step">{x("Нажмите «Начать», медленно выжмите педаль до упора и отпустите.", "Press Start, slowly floor the pedal and release it.")[lang]}</p>
      <div className="check-run">
        <button className="secondary small" disabled={!keyOn || v === undefined} onClick={() => setTrack({ min: v, max: v })}>
          {x("Начать", "Start")[lang]}
        </button>
        <span className="readout">
          {x("сейчас", "now")[lang]} <b className="num">{formatValue("tps", v)}</b> {x("В", "V")[lang]}
        </span>
        {track && (
          <>
            <span className="readout">
              min <b className="num">{track.min.toFixed(2)}</b> ({x("мануал ≈0,5", "manual ≈0.5")[lang]}) · max <b className="num">{track.max.toFixed(2)}</b> (
              {x("мануал ≈4,4", "manual ≈4.4")[lang]})
            </span>
            <SaveButton ctx={ctx} onSave={() => ctx.save("tps", `${x("Дроссель", "Throttle")[lang]}: ${track.min.toFixed(2)}–${track.max.toFixed(2)} V`, track)} />
          </>
        )}
      </div>
    </>
  );
}

// 4. Base ignition timing with a timing light (pp. 138–139). Each saved point pairs the raw register
// with degrees; two or more different raw values give a formula (timingCal.ts).
function TimingCheck({ ctx, saved }: BodyProps) {
  const { lang, latest, history, now } = ctx;
  const [unplugged, setUnplugged] = useState(false);
  const [deg, setDeg] = useState("");
  const cal = useTimingCal();
  const raw = avg(lastWindow(history.get("timing"), now, 3000).values);
  const rpm = latest.rpm;
  const ready = isWarm(latest) && rpm !== undefined && rpm > 0;
  const d = parseFloat(deg.replace(",", "."));
  return (
    <>
      <ul className="conds">
        <Cond ok={isWarm(latest)}>{T.warm[lang]}</Cond>
        <Cond ok={unplugged}>
          <label className="check">
            <input type="checkbox" checked={unplugged} onChange={(e) => setUnplugged(e.target.checked)} />{" "}
            {x("Для базового УОЗ: разъём датчика дросселя отключён (обороты ≈700)", "For base timing: throttle sensor connector unplugged (rpm ≈700)")[lang]}
          </label>
        </Cond>
      </ul>
      <p className="step">
        {x(
          "Наведите стробоскоп на метки шкива. Норма 15 ± 1° до ВМТ при 700 об/мин. Введите, что показал стробоскоп. После проверки подключите разъём. На ALL-Time 4WD загорится лампа 4WD: сотрите коды двигателя на вкладке «Коды»; если лампа не погасла — процедурой самодиагностики из «Справочника».",
          "Aim the timing light at the pulley marks. Spec 15 ± 1° BTDC at 700 rpm. Enter what the light shows. Plug the connector back afterwards. On ALL-Time 4WD the 4WD lamp lights: clear the engine codes on the Codes tab; if the lamp stays on, use the self-diagnosis procedure in Reference.",
        )[lang]}
      </p>
      <p className="fine">
        {x(
          "Для формулы нужна вторая точка с другим значением: например, ≈2000 об/мин с подключённым разъёмом и стробоскопом со шкалой опережения.",
          "The formula needs a second point with a different value, e.g. ≈2000 rpm with the connector plugged in and a timing light with an advance dial.",
        )[lang]}
      </p>
      <div className="check-run">
        <span className="readout">
          {x("об/мин", "rpm")[lang]} <b className="num">{formatValue("rpm", rpm)}</b> · {x("УОЗ сырое (3 с)", "timing raw (3 s)")[lang]}{" "}
          <b className="num">{Number.isNaN(raw) ? "—" : raw.toFixed(1)}</b>
          {!Number.isNaN(raw) && (
            <>
              {" "}
              · 70 − raw = <b className="num">{(ASSUMED_VG33E.b - raw).toFixed(1)}°</b>
            </>
          )}
        </span>
        <input className="deg" value={deg} placeholder={x("градусы", "degrees")[lang]} onChange={(e) => setDeg(e.target.value)} />
        <SaveButton
          ctx={ctx}
          onSave={async () => {
            if (!ready || Number.isNaN(d) || Number.isNaN(raw)) return;
            await ctx.save("timing", `${x("УОЗ", "Timing")[lang]}: ${d}° ↔ ${raw.toFixed(1)} raw @ ${rpm?.toFixed(0)}`, {
              degrees: d,
              raw,
              rpm,
              coolant: latest.coolant,
              tpsUnplugged: unplugged,
            });
          }}
        />
      </div>
      <div className="timing-cal">
        <b>{x("Формула УОЗ", "Timing formula")[lang]}</b>{" "}
        {cal.fit ? (
          <>
            <span className="num">
              {x("градусы", "degrees")[lang]} = {formulaText(cal.fit)}
            </span>{" "}
            <small>
              ({x("точек", "points")[lang]}: {cal.fit.points.length}, {x("наибольшее отклонение", "largest deviation")[lang]} {cal.fit.maxResidual.toFixed(1)}°)
            </small>
            {cal.fit.maxResidual > 2 && (
              <p className="fine unverified">
                {x("Точки плохо ложатся на прямую — проверьте отметки или добавьте точек.", "The points do not fit a straight line well — check the readings or add points.")[lang]}
              </p>
            )}
            <label className="check">
              <input type="checkbox" checked={cal.enabled} onChange={(e) => setTimingCalEnabled(e.target.checked)} />{" "}
              {x("Показывать УОЗ в градусах по этой формуле (живые данные, записи, отчёт)", "Show timing in degrees with this formula (live data, recordings, report)")[lang]}
            </label>
          </>
        ) : cal.points.length === 1 ? (
          <span className="fine">
            {x("одна точка", "one point")[lang]}: {cal.points[0].degrees}° ↔ {cal.points[0].raw.toFixed(1)} raw.{" "}
            {x("По формуле 70 − raw было бы", "By 70 − raw it would be")[lang]} {(ASSUMED_VG33E.b - cal.points[0].raw).toFixed(1)}° —{" "}
            {Math.abs(ASSUMED_VG33E.b - cal.points[0].raw - cal.points[0].degrees) <= 2
              ? x("сходится (в пределах 2°). Вторая точка на других оборотах подтвердит формулу окончательно.", "it agrees (within 2°). A second point at another speed will confirm the formula for good.")[lang]
              : x("не сходится. Добавьте вторую точку — тогда программа построит формулу по вашим замерам.", "it does not agree. Add a second point and the app will build the formula from your readings.")[lang]}
          </span>
        ) : (
          <span className="fine">{x("пока нет точек", "no points yet")[lang]}</span>
        )}
        {!(cal.fit && cal.enabled) && (
          <p className="fine">
            {x(
              "Сейчас УОЗ двигателя VG33E показывается по формуле 70 − raw: она выведена по записям с машины и стробоскопом не проверена. Ваша формула по замерам заменит её, когда вы её включите.",
              "For now VG33E timing is shown by 70 − raw: it comes from the car's recordings and is not checked with a timing light. Your own formula from readings replaces it once you switch it on.",
            )[lang]}
          </p>
        )}
      </div>
      <SavedList saved={saved.filter((s) => s.check === "timing")} lang={lang} />
    </>
  );
}

// 5. Battery voltage against a multimeter.
function BatteryCheck({ ctx, saved }: BodyProps) {
  const { lang, history, now } = ctx;
  const [meter, setMeter] = useState("");
  const reg = avg(lastWindow(history.get("battery"), now, 3000).values);
  const m = parseFloat(meter.replace(",", "."));
  return (
    <>
      <p className="step">{x("Мультиметр на клеммы аккумулятора; введите показание.", "Multimeter on the battery terminals; enter the reading.")[lang]}</p>
      <div className="check-run">
        <span className="readout">
          {x("Consult (3 с)", "Consult (3 s)")[lang]} <b className="num">{Number.isNaN(reg) ? "—" : reg.toFixed(2)}</b> V
        </span>
        <input className="deg" value={meter} placeholder={x("мультиметр, В", "meter, V")[lang]} onChange={(e) => setMeter(e.target.value)} />
        {!Number.isNaN(m) && !Number.isNaN(reg) && (
          <>
            <span className="readout">
              Δ <b className="num">{(reg - m).toFixed(2)}</b> V
            </span>
            <SaveButton ctx={ctx} onSave={() => ctx.save("battery", `${x("Напряжение", "Battery")[lang]}: ${m} V ↔ Consult ${reg.toFixed(2)} V`, { meter: m, consult: reg })} />
          </>
        )}
      </div>
      <SavedList saved={saved.filter((s) => s.check === "battery")} lang={lang} />
    </>
  );
}

// 6. Which O2 register is which side: unplug one sensor and compare.
function O2SideCheck({ ctx }: BodyProps) {
  const { lang, history, now, latest } = ctx;
  const snap = () =>
    Object.fromEntries(
      (["o2_b1", "o2_b2"] as const).map((id) => {
        const v = lastWindow(history.get(id), now, 10_000).values;
        return [id, { mean: avg(v), range: v.length ? Math.max(...v) - Math.min(...v) : NaN }];
      }),
    );
  const [before, setBefore] = useState<ReturnType<typeof snap> | null>(null);
  const [after, setAfter] = useState<ReturnType<typeof snap> | null>(null);
  const [side, setSide] = useState<"left" | "right">("left");
  const change = (id: "o2_b1" | "o2_b2") =>
    before && after ? Math.abs(after[id].mean - before[id].mean) + Math.abs(after[id].range - before[id].range) : 0;
  const guess = before && after ? (change("o2_b1") > change("o2_b2") ? "o2_b1" : "o2_b2") : null;
  const running = engineState(latest) === "idle";
  return (
    <>
      <ul className="conds">
        <Cond ok={running}>{T.idle[lang]}</Cond>
      </ul>
      <p className="step">
        {x(
          "1) Все датчики подключены — «Снимок до». 2) Отключите разъём одного датчика O2 (выберите сторону), подождите 10 с — «Снимок после». 3) Подключите разъём обратно.",
          "1) All sensors connected — “Before”. 2) Unplug one O2 sensor connector (choose the side), wait 10 s — “After”. 3) Plug it back in.",
        )[lang]}
      </p>
      <div className="check-run">
        <button className="secondary small" disabled={!running} onClick={() => setBefore(snap())}>
          {x("Снимок до", "Before")[lang]}
        </button>
        <select value={side} onChange={(e) => setSide(e.target.value as "left" | "right")}>
          <option value="left">{x("отключён левый", "left unplugged")[lang]}</option>
          <option value="right">{x("отключён правый", "right unplugged")[lang]}</option>
        </select>
        <button className="secondary small" disabled={!running || !before} onClick={() => setAfter(snap())}>
          {x("Снимок после", "After")[lang]}
        </button>
      </div>
      {before && after && guess && (
        <div className="check-run">
          <span className="readout">
            {x("Сильнее изменился", "Changed most")[lang]}: <b>{guess === "o2_b1" ? "0x09" : "0x0A"}</b> →{" "}
            {side === "left" ? x("левая сторона", "left side")[lang] : x("правая сторона", "right side")[lang]}
          </span>
          <SaveButton
            ctx={ctx}
            onSave={() =>
              ctx.save("o2side", `O2: ${guess === "o2_b1" ? "0x09" : "0x0A"} = ${side}`, { register: guess, side, before, after })
            }
          />
        </div>
      )}
    </>
  );
}

// 7. Compression with Consult as the tachometer (p. 9).
function CompressionCheck({ ctx }: BodyProps) {
  const { lang, latest, history, now } = ctx;
  const [vals, setVals] = useState<string[]>(["", "", "", "", "", ""]);
  const crank = lastWindow(history.get("rpm"), now, 3000).values.filter((r) => r > 0);
  const nums = vals.map((v) => parseFloat(v.replace(",", ".")));
  const filled = nums.filter((n) => !Number.isNaN(n));
  const spread = filled.length > 1 ? Math.max(...filled) - Math.min(...filled) : 0;
  return (
    <>
      <p className="step">
        {x(
          "Прогрейте и заглушите двигатель, выкрутите все свечи, отключите разъёмы 1 и 2 проводки форсунок (над правой клапанной крышкой). Педаль в пол, крутите стартером. Норма 1,20 МПа при 300 об/мин, предел 0,90, разница не более 0,10.",
          "Warm up and stop the engine, remove all plugs, disconnect injector harness connectors 1 and 2 (above the right valve cover). Pedal floored, crank. Spec 1.20 MPa at 300 rpm, limit 0.90, difference at most 0.10.",
        )[lang]}
      </p>
      <div className="check-run">
        <span className="readout">
          {x("обороты прокрутки", "cranking rpm")[lang]} <b className="num big">{formatValue("rpm", latest.rpm)}</b> ·{" "}
          {x("макс. за 3 с", "max in 3 s")[lang]} <b className="num">{crank.length ? Math.max(...crank).toFixed(0) : "—"}</b>
        </span>
      </div>
      <div className="cyl">
        {vals.map((v, i) => (
          <label key={i}>
            <span>#{i + 1}</span>
            <input
              value={v}
              placeholder="МПа"
              onChange={(e) => setVals((old) => old.map((o, k) => (k === i ? e.target.value : o)))}
              className={!Number.isNaN(nums[i]) && nums[i] < 0.9 ? "low" : ""}
            />
          </label>
        ))}
      </div>
      {filled.length === 6 && (
        <div className="check-run">
          <span className="readout">
            min <b className="num">{Math.min(...filled).toFixed(2)}</b> · {x("разница", "difference")[lang]} <b className="num">{spread.toFixed(2)}</b> МПа
          </span>
          <Verdict ok={Math.min(...filled) >= 0.9 && spread <= 0.1} lang={lang} />
          <SaveButton
            ctx={ctx}
            onSave={() =>
              ctx.save("compression", `${x("Компрессия", "Compression")[lang]}: ${filled.map((n) => n.toFixed(2)).join(" / ")} МПа`, {
                cylinders: filled,
                crankRpm: crank.length ? Math.max(...crank) : null,
              })
            }
          />
        </div>
      )}
    </>
  );
}

function SavedList({ saved, lang }: { saved: CheckRecord[]; lang: Lang }) {
  return (
    <p className="fine saved-list">
      {T.history[lang]}: {saved.length === 0 ? T.none[lang] : saved.slice(0, 5).map((s) => `${s.at.slice(0, 16).replace("T", " ")} — ${s.summary}`).join(" · ")}
    </p>
  );
}

// 8. Speed: Consult against GPS, and the correction for non-stock wheels.
function SpeedCheck({ ctx, saved }: BodyProps) {
  const { lang, history, now } = ctx;
  const cal = useSpeedCal();
  const k = speedFactor(cal);
  const [gps, setGps] = useState("");
  const raw = avg(lastWindow(history.get("speed"), now, 3000).values);
  const g = parseFloat(gps.replace(",", "."));
  const points = saved
    .filter((s) => s.check === "speed")
    .map((s) => ({ gps: Number(s.data.gps), consult: Number(s.data.consult) }))
    .filter((p) => p.consult >= 10 && p.gps >= 10);
  const ratio = points.length ? avg(points.map((p) => p.gps / p.consult)) : NaN;
  const dA = tyreDiameter(cal.stock);
  const dB = tyreDiameter(cal.current);
  const pct = (f: number) => `${f >= 1 ? "+" : ""}${((f - 1) * 100).toFixed(1)} %`;
  return (
    <>
      <p className="step">
        {x(
          "Формула скорости (регистр 0B) совпала с GPS на машине. Сверка нужна, если стоят колёса не штатного размера: она даст поправку.",
          "The speed formula (register 0B) matched GPS at the car. Check against GPS if the wheels are not the stock size: it gives the correction.",
        )[lang]}
      </p>
      <h4>{x("1. Сверка с GPS", "1. Against GPS")[lang]}</h4>
      <p className="step">
        {x(
          "Едьте ровно 3–5 секунд (лучше 40, 60 и 80 км/ч), пассажир вводит скорость по GPS в телефоне и сохраняет. Спидометр для этого хуже — у него своя погрешность.",
          "Drive steadily for 3–5 seconds (40, 60 and 80 km/h are best); a passenger types the GPS speed from a phone and saves. The speedometer is worse for this — it has its own error.",
        )[lang]}
      </p>
      <div className="check-run">
        <span className="readout">
          {x("Consult (3 с, без поправки)", "Consult (3 s, uncorrected)")[lang]} <b className="num">{Number.isNaN(raw) ? "—" : raw.toFixed(0)}</b> km/h
        </span>
        <input className="deg" value={gps} placeholder={x("GPS, км/ч", "GPS, km/h")[lang]} onChange={(e) => setGps(e.target.value)} />
        {!Number.isNaN(g) && !Number.isNaN(raw) && (
          <SaveButton
            key={`${g}-${Math.round(raw)}`}
            ctx={ctx}
            onSave={() => ctx.save("speed", `${x("Скорость", "Speed")[lang]}: GPS ${g} ↔ Consult ${raw.toFixed(0)} km/h`, { gps: g, consult: raw })}
          />
        )}
      </div>
      {!Number.isNaN(ratio) && (
        <div className="check-run">
          <span className="readout">
            {x("По сохранённым точкам Consult занижает/завышает на", "From the saved points Consult is off by")[lang]} <b className="num">{pct(ratio)}</b> ({points.length})
          </span>
          <button className="secondary small" onClick={() => setSpeedCal({ ...cal, mode: "factor", factor: Number(ratio.toFixed(4)) })}>
            {x("Применить как поправку", "Use as the correction")[lang]} ×{ratio.toFixed(3)}
          </button>
        </div>
      )}
      <SavedList saved={saved.filter((s) => s.check === "speed")} lang={lang} />

      <h4>{x("2. Поправка", "2. Correction")[lang]}</h4>
      <div className="seg speed-mode">
        {(["off", "tyres", "factor"] as const).map((m) => (
          <button key={m} className={cal.mode === m ? "on" : ""} onClick={() => setSpeedCal({ ...cal, mode: m })}>
            {{ off: x("нет", "none"), tyres: x("по размеру шин", "from tyre sizes"), factor: x("коэффициент", "factor") }[m][lang]}
          </button>
        ))}
      </div>
      {cal.mode === "tyres" && (
        <div className="check-run">
          <label className="tyre">
            {x("штатные", "stock")[lang]}
            <input className="deg" value={cal.stock} placeholder="215/65R16" onChange={(e) => setSpeedCal({ ...cal, stock: e.target.value })} />
            <small>{dA ? `⌀ ${dA.toFixed(0)} mm` : ""}</small>
          </label>
          <label className="tyre">
            {x("стоят сейчас", "fitted now")[lang]}
            <input className="deg" value={cal.current} placeholder="235/60R17" onChange={(e) => setSpeedCal({ ...cal, current: e.target.value })} />
            <small>{dB ? `⌀ ${dB.toFixed(0)} mm` : ""}</small>
          </label>
        </div>
      )}
      {cal.mode === "tyres" && (
        <p className="fine">
          {x(
            "Штатный размер — на табличке в проёме водительской двери или в руководстве по эксплуатации. Пример в поле — только формат записи.",
            "The stock size is on the plate in the driver's door opening or in the owner's manual. The example in the field only shows the format.",
          )[lang]}
        </p>
      )}
      {cal.mode === "factor" && (
        <div className="check-run">
          <input
            className="deg"
            value={String(cal.factor)}
            onChange={(e) => {
              const v = parseFloat(e.target.value.replace(",", "."));
              if (!Number.isNaN(v)) setSpeedCal({ ...cal, factor: v });
            }}
          />
          <span className="fine">{x("0,5–1,5; 1 — без поправки", "0.5–1.5; 1 means no change")[lang]}</span>
        </div>
      )}
      <p className="readout">
        {x("Сейчас скорость умножается на", "Speed is now multiplied by")[lang]} <b className="num">×{k.toFixed(3)}</b> ({pct(k)}){" "}
        {x("— на плитках, графиках, в записях, отчёте и замере разгона.", "— on the tiles, charts, recordings, report and the acceleration test.")[lang]}
      </p>
    </>
  );
}

// 9. Thermostat (p. 111): read-only, from the warm-up curve.
function ThermostatCheck({ ctx }: BodyProps) {
  const { lang, now, latest } = ctx;
  const s = (ctx.longHistory ?? ctx.history).get("coolant");
  const OPEN_C = 82;
  if (!s || s.t.length < 2) return <p className="step">{T.startLive[lang]}</p>;
  const first = s.v[0];
  const last = s.v[s.v.length - 1];
  const max = Math.max(...s.v);
  const minutes = (s.t[s.t.length - 1] - s.t[0]) / 60_000;
  const back = lastWindow(s, now, 180_000).values;
  const change3 = back.length > 1 ? back[back.length - 1] - back[0] : NaN;
  const running = (latest.rpm ?? 0) > 400;
  const reached = s.t.find((_, i) => s.v[i] >= OPEN_C);
  let note: string;
  if (first >= OPEN_C - 2) {
    note = {
      ru: "Двигатель уже был прогрет, когда пошли живые данные. Чтобы увидеть работу термостата, начните с холодного двигателя.",
      en: "The engine was already warm when live data started. To see the thermostat at work, start with a cold engine.",
      ja: "データモニタ開始時にすでに暖機済みでした。サーモスタットの動きを見るには、冷えた状態から始めてください。",
    }[lang];
  } else if (max >= OPEN_C) {
    const after = reached !== undefined ? ((reached - s.t[0]) / 60_000).toFixed(0) : null;
    note = {
      ru: `Дошла до ${OPEN_C} °C${after ? ` через ${after} мин` : ""}. Дальше рост должен остановиться около температуры открытия — термостат открылся.`,
      en: `Reached ${OPEN_C} °C${after ? ` after ${after} min` : ""}. From here the rise should stop near the opening temperature — the thermostat has opened.`,
      ja: `${OPEN_C} °C に達しました${after ? `（${after} 分後）` : ""}。ここから開弁温度付近で上昇が止まるはずです（サーモスタットが開いた状態）。`,
    }[lang];
  } else if (running && minutes >= 5 && !Number.isNaN(change3) && Math.abs(change3) < 1) {
    note = {
      ru: `Температура встала на ${last.toFixed(0)} °C — ниже, чем открывается термостат (${OPEN_C} °C). Так бывает, если термостат не закрывается до конца. На морозе на холостом ходу прогрев и так медленный: проверьте ещё раз с выключенной печкой или в движении.`,
      en: `The temperature has stopped at ${last.toFixed(0)} °C — below the opening temperature (${OPEN_C} °C). This happens when the thermostat does not close fully. In frost at idle warm-up is slow anyway: check again with the heater off or while driving.`,
      ja: `水温が ${last.toFixed(0)} °C で止まっています（開弁温度 ${OPEN_C} °C より低い）。サーモスタットが完全に閉じていない場合に起こります。氷点下のアイドリングではもともと暖機が遅いので、ヒーターを切るか走行中にもう一度確認してください。`,
    }[lang];
  } else {
    note = x("Температура ещё растёт — термостат закрыт, так и должно быть до ~82 °C.", "Still rising — the thermostat is closed, as it should be until about 82 °C.")[lang];
  }
  return (
    <>
      <p className="step">
        {
          {
            ru: `По руководству термостат начинает открываться при ${OPEN_C} °C, при 95 °C ход клапана больше 8 мм (с. 111; это проверка на снятом термостате). Здесь видно только, как идёт прогрев: начните с холодного двигателя и не выключайте живые данные. Программа держит последние 15 минут.`,
            en: `The manual says the thermostat starts to open at ${OPEN_C} °C, with more than 8 mm lift at 95 °C (p. 111; that is a bench test). Here you see only how the warm-up goes: start with a cold engine and keep live data on. The app keeps the last 15 minutes.`,
            ja: `整備書によるとサーモスタットは ${OPEN_C} °C で開き始め、95 °C でリフト 8 mm 以上です（p.111、単体での点検）。ここでは暖機の進み方だけがわかります。冷えた状態から始め、データモニタを止めないでください。直近 15 分を保持します。`,
          }[lang]
        }
      </p>
      <div className="check-run">
        <span className="readout">
          {x("было", "start")[lang]} <b className="num">{first.toFixed(0)}</b> °C
        </span>
        <span className="readout">
          {x("сейчас", "now")[lang]} <b className="num">{last.toFixed(0)}</b> °C
        </span>
        <span className="readout">
          {x("за", "over")[lang]} <b className="num">{minutes.toFixed(1)}</b> {x("мин", "min")[lang]}
        </span>
        <span className="readout">
          {x("за 3 мин", "last 3 min")[lang]} <b className="num">{Number.isNaN(change3) ? "—" : `${change3 >= 0 ? "+" : ""}${change3.toFixed(1)}`}</b> °C
        </span>
      </div>
      <Chart
        lanes={[{ series: { id: "coolant", unit: "C", t: s.t, v: s.v }, name: x("Охлаждающая жидкость", "Coolant")[lang], unit: "°C" }]}
        durationMs={Math.max(now, 60_000)}
        marks={[]}
        codeTimes={[]}
        view={[s.t[0], Math.max(now, s.t[0] + 60_000)]}
        onView={() => undefined}
        laneHeight={140}
        scale
      />
      <p className="step">{note}</p>
    </>
  );
}

const CHECKS = [
  { id: "idle", title: x("Обороты холостого хода", "Idle speed"), page: 138, Body: IdleCheck },
  { id: "mixture", title: x("Обратная связь по смеси (2000 об/мин)", "Mixture feedback (2000 rpm)"), page: 139, Body: MixtureCheck },
  { id: "tps", title: x("Датчик дроссельной заслонки", "Throttle position sensor"), page: 142, Body: TpsCheck },
  { id: "timing", title: x("УОЗ стробоскопом — калибровка", "Timing light — calibration"), page: 139, Body: TimingCheck },
  { id: "battery", title: x("Напряжение — сверка с мультиметром", "Battery — against a multimeter"), page: 144, Body: BatteryCheck },
  { id: "o2side", title: x("Стороны датчиков O2", "O2 sensor sides"), page: 142, Body: O2SideCheck },
  { id: "compression", title: x("Компрессия (Consult как тахометр)", "Compression (Consult as tachometer)"), page: 9, Body: CompressionCheck },
  { id: "speed", title: x("Скорость — сверка с GPS и поправка на колёса", "Speed — against GPS, and wheel correction"), page: null, Body: SpeedCheck },
  { id: "thermostat", title: x("Термостат — как идёт прогрев", "Thermostat — how the warm-up goes"), page: 111, Body: ThermostatCheck },
] as const;

export function Checks(props: Omit<Ctx, "save"> & { onError(e: UiError): void }) {
  const [open, setOpen] = useState<string>("idle");
  const [saved, setSaved] = useState<CheckRecord[]>([]);
  const refresh = () =>
    backend.listChecks().then(
      (list) => {
        setSaved(list);
        refreshTimingCal(list);
      },
      () => setSaved([]),
    );
  useEffect(() => {
    void refresh();
  }, []);
  const ctx: Ctx = useMemo(
    () => ({
      ...props,
      save: async (check, summary, data) => {
        try {
          await backend.saveCheck(check, summary, data);
          await refresh();
        } catch (e) {
          props.onError(asUiError(e));
        }
      },
    }),
    [props],
  );
  const { lang } = props;
  return (
    <div className="checks">
      {!props.live && <p className="notice">{T.startLive[lang]}</p>}
      {CHECKS.map(({ id, title, Body }) => (
        <section key={id} className={open === id ? "check-card open" : "check-card"}>
          <button className="check-head" onClick={() => setOpen(open === id ? "" : id)}>
            <span>{title[lang]}</span>
          </button>
          {open === id && (
            <div className="check-body">
              <Body ctx={ctx} saved={saved} />
            </div>
          )}
        </section>
      ))}
    </div>
  );
}
