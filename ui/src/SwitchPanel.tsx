import { useMemo, useState } from "react";
import type { LoadedRecording } from "./api";
import { clock, hex } from "./format";
import type { Lang } from "./i18n";
import { signals, switchHistory, type Change, type Reading, type Samples, type Signal } from "./switchHistory";

const words = {
  ru: {
    title: "Сигналы ЭБУ", live: "Последние 60 с", saved: "Вся запись", signal: "Сигнал", pin: "Вывод ЭБУ",
    last: "Последний бит", time: "Время кадра", changes: "Смены", range: "Интервал смены", jump: "На график",
    note: "Знак ? отмечает гипотезы для E50. Сравните с метками в записи. Бит показывает данные ЭБУ и не подтверждает срабатывание устройства. Редкий опрос может пропустить короткий импульс.",
    gap: "Есть разрывы. Изменения через них не учитываются.",
    throttle: "Дроссель закрыт", start: "Сигнал START", neutral: "Селектор P/N", steering: "Давление ГУР",
    ac: "Запрос кондиционера", acRelay: "Реле кондиционера", pump: "Реле бензонасоса", egr: "Клапан отсечки EGR",
    mix1: "Бедная смесь · канал 1", mix2: "Бедная смесь · канал 2",
  },
  en: {
    title: "ECU signals", live: "Last 60 s", saved: "Whole recording", signal: "Signal", pin: "ECU pin",
    last: "Last bit", time: "Sample time", changes: "Changes", range: "Change interval", jump: "Show on chart",
    note: "? marks hypotheses for the E50. Compare with recording marks. A bit reflects ECU data and cannot confirm physical operation. Slow sampling may miss short pulses.",
    gap: "Gaps detected. Changes across gaps are excluded.",
    throttle: "Throttle closed", start: "START signal", neutral: "Park / neutral", steering: "Power steering pressure",
    ac: "A/C request", acRelay: "A/C relay", pump: "Fuel pump relay", egr: "EGR cut solenoid",
    mix1: "Lean · channel 1", mix2: "Lean · channel 2",
  },
  ja: {
    title: "ECU 信号", live: "直近60秒", saved: "記録全体", signal: "信号", pin: "ECU端子",
    last: "最新ビット", time: "取得時刻", changes: "変化回数", range: "変化の区間", jump: "グラフで見る",
    note: "「?」はE50で未確認の項目です。記録のマークと照合してください。ビットはECUのデータであり、実際の作動は確認できません。低速の取得では短い信号を見逃す場合があります。",
    gap: "データの欠落をまたぐ変化は除外しています。",
    throttle: "スロットル全閉", start: "スターター信号", neutral: "P/N位置", steering: "パワステ油圧",
    ac: "エアコン要求", acRelay: "エアコンリレー", pump: "燃料ポンプリレー", egr: "EGRカットソレノイド",
    mix1: "リーン・チャンネル1", mix2: "リーン・チャンネル2",
  },
};

const stamp = (ms: number) => clock(ms) + "." + String(Math.floor(ms % 1000)).padStart(3, "0");
type Jump = (signal: Signal, change: Change) => void;

function SwitchRow({ row, lang, jump }: { row: Reading; lang: Lang; jump?: Jump }) {
  const { signal, last, changes } = row;
  const w = words[lang];
  const [selected, setSelected] = useState<number | null>(null);
  const index = jump && selected !== null ? Math.min(selected, changes.length - 1) : changes.length - 1;
  const c = changes[index];
  const value = last ? (last.byte >> signal.bit) & 1 : undefined;
  return (
    <tr>
      <td><code>0x{signal.id.slice(5).toUpperCase()}.{signal.bit}</code></td>
      <td>{w[signal.name]}{signal.name !== "throttle" && <b className="switch-maybe"> ?</b>}</td>
      <td>{signal.pin ?? "—"}</td>
      <td><b className={value === 1 ? "switch-one" : ""}>{value ?? "—"}</b> {last && <code>0x{hex(last.byte)}</code>}</td>
      <td>{last ? stamp(last.t) : "—"}</td>
      <td>{last || changes.length ? changes.length : "—"}</td>
      <td>{c && jump ? (
        <div className="switch-nav">
          <button disabled={index <= 0} onClick={() => setSelected(index - 1)} aria-label={w.range + " −1"}>‹</button>
          <button className="link" title={w.jump} onClick={() => jump(signal, c)}>
            {index + 1}/{changes.length} · {stamp(c.from)}–{stamp(c.to)} · {1-c.value}→{c.value}
          </button>
          <button disabled={index >= changes.length - 1} onClick={() => setSelected(index + 1)} aria-label={w.range + " +1"}>›</button>
        </div>
      ) : c ? <>{stamp(c.from)}–{stamp(c.to)} · {1-c.value}→{c.value}</> : "—"}</td>
    </tr>
  );
}

type Props = { lang: Lang } & (
  | { rec: LoadedRecording; jump: Jump }
  | { history: ReadonlyMap<string, Samples>; now: number; breaks: number[] }
);

export function SwitchPanel(props: Props) {
  const [open, setOpen] = useState(false);
  const rec = "rec" in props ? props.rec : null;
  const saved = useMemo(() => {
    if (!rec || !open) return [];
    const marks = rec.marks.filter(m => m.text === "link lost" || m.text === "link restored").map(m => m.t).sort((a,b) => a-b);
    return switchHistory(new Map(rec.series.filter(s => s.unit === "bits").map(s => [s.id, s])), marks);
  }, [rec, open]);
  const w = words[props.lang];
  if (rec && !rec.series.some(s => s.unit === "bits" && signals.some(x => x.id === s.id))) return null;
  const rows = "history" in props && open ? switchHistory(props.history, props.breaks, Math.max(0, props.now - 60000)) : saved;
  return (
    <details className="switch-panel" onToggle={e => setOpen(e.currentTarget.open)}>
      <summary>{w.title} · VG33E <span>{rec ? w.saved : w.live}</span></summary>
      {open && <>
        <p className="fine">{w.note} {rows.some(r => r.gaps > 0) && w.gap}</p>
        <div className="switch-scroll">
          <table>
            <thead><tr><th>CONSULT</th><th>{w.signal}</th><th>{w.pin}</th><th>{w.last}</th>
              <th>{w.time}</th><th>{w.changes}</th><th>{w.range}</th></tr></thead>
            <tbody>{rows.map(row => <SwitchRow key={row.signal.name} lang={props.lang} row={row} jump={"jump" in props ? props.jump : undefined} />)}</tbody>
          </table>
        </div>
      </>}
    </details>
  );
}
