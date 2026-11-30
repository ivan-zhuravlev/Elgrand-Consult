// Reference data from the Nissan Elgrand E50 service manual («Автонавигатор», 2014), VG33E.
// Facts only (numbers, terminals, conditions), each with its book page. See docs/e50-reference.md.

import { JA } from "./ja-data";

export interface L {
  ru: string;
  en: string;
  ja: string;
}

/// Japanese comes from ja-data.ts, keyed by the English text; English if missing.
export const l = (ru: string, en: string): L => ({ ru, en, ja: JA[en] ?? en });

export interface Spec {
  name: L;
  value: L;
  page: number;
}

export const SPECS: Spec[] = [
  { name: l("Обороты ХХ (прогретый, N или P)", "Idle speed (warm, N or P)"), value: l("750 ± 50 об/мин", "750 ± 50 rpm"), page: 138 },
  { name: l("Базовые обороты ХХ (без обратной связи)", "Base idle (feedback off)"), value: l("700 об/мин", "700 rpm"), page: 138 },
  { name: l("Угол опережения зажигания", "Ignition timing"), value: l("15 ± 1° до ВМТ при 700 об/мин", "15 ± 1° BTDC at 700 rpm"), page: 138 },
  { name: l("CO / HC на ХХ", "CO / HC at idle"), value: l("ниже 0,1 % / ниже 50 ppm", "below 0.1 % / below 50 ppm"), page: 138 },
  { name: l("Давление топлива на ХХ", "Fuel pressure at idle"), value: l("0,25 МПа (2,5 кг/см²)", "0.25 MPa (2.5 kgf/cm²)"), page: 140 },
  { name: l("Давление топлива без вакуума на регуляторе", "Fuel pressure, regulator vacuum hose off"), value: l("0,29 МПа (3,0 кг/см²)", "0.29 MPa (3.0 kgf/cm²)"), page: 140 },
  { name: l("Компрессия, норма", "Compression, standard"), value: l("1,20 МПа (12,2 кг/см²) при 300 об/мин", "1.20 MPa (12.2 kgf/cm²) at 300 rpm"), page: 9 },
  { name: l("Компрессия, предел", "Compression, limit"), value: l("0,90 МПа (9,2 кг/см²)", "0.90 MPa (9.2 kgf/cm²)"), page: 9 },
  { name: l("Компрессия, разница между цилиндрами", "Compression, difference between cylinders"), value: l("не более 0,10 МПа (1,0 кг/см²)", "at most 0.10 MPa (1.0 kgf/cm²)"), page: 9 },
  { name: l("Зазор свечей", "Spark plug gap"), value: l("1,0–1,1 мм", "1.0–1.1 mm"), page: 9 },
  { name: l("Термостат: начало открытия", "Thermostat opens at"), value: l("82 °C", "82 °C"), page: 111 },
  { name: l("Термостат: подъём клапана", "Thermostat valve lift"), value: l("более 8 мм при 95 °C", "over 8 mm at 95 °C"), page: 111 },
];

/// Self-diagnosis without a scanner: the diagnostic connector and the CHECK lamp (pp. 136–138).
export const SELF_DIAG: L[] = [
  l(
    "Диагностический разъём — справа внизу под панелью приборов. Контакты: CHK (47), IGN (45), RX (21), TX (22), CLK (31) — номера контактов ЭБУ.",
    "The diagnostic connector is under the instrument panel, lower right. Pins: CHK (47), IGN (45), RX (21), TX (22), CLK (31) — ECU terminal numbers.",
  ),
  l(
    "Режим 1 (обычный): при включении зажигания лампа CHECK горит и гаснет после пуска. Горит на ходу — есть неисправность.",
    "Mode 1 (normal): the CHECK lamp lights with the key on and goes out after start. Lit while driving — a fault is stored.",
  ),
  l(
    "Режим 2: зажигание включено, двигатель стоит — перемкнуть CHK и IGN на 2 с и разомкнуть. Лампа мигает кодами: длинные вспышки 0,6 с — десятки, короткие 0,3 с — единицы. Код 55 — неисправностей нет.",
    "Mode 2: key on, engine off — bridge CHK and IGN for 2 s, then open. The lamp blinks codes: long 0.6 s flashes are tens, short 0.3 s flashes are units. Code 55 — no faults.",
  ),
  l(
    "Режим 2 при работающем двигателе — проверка датчика кислорода: лампа горит — смесь бедная, не горит — богатая. На прогретом двигателе при 2000 об/мин лампа должна мигнуть 5 раз и больше за 10 с.",
    "Mode 2 with the engine running — oxygen sensor check: lamp on = lean, off = rich. Warm engine at 2000 rpm: at least 5 flashes in 10 s.",
  ),
  l(
    "Стирание кодов: двигатель стоит, зажигание включено, в режиме 2 перемкнуть CHK и IGN на 2 с и более. Выключение зажигания возвращает в режим 1.",
    "Clearing codes: engine off, key on, in mode 2 bridge CHK and IGN for 2 s or more. Switching the key off returns to mode 1.",
  ),
];

export interface Pin {
  pins: string;
  name: L;
  /// Key on / cranking / idle / ≈2000 rpm, as in the manual's table.
  values: L;
  page: number;
  /// Live params showing the same signal.
  params?: string[];
}

export const PINS: Pin[] = [
  { pins: "1", name: l("Сигнал зажигания (на силовой транзистор)", "Ignition signal (power transistor)"), values: l("пуск ≈0,5 В · ХХ ≈0,4 В · 2000 ≈1,1 В (осциллограф)", "cranking ≈0.5 V · idle ≈0.4 V · 2000 ≈1.1 V (scope)"), page: 140 },
  { pins: "2", name: l("Первичный сигнал катушки зажигания", "Ignition coil primary"), values: l("пуск ≈9 В · ХХ — напряжение питания · 2000 — немного ниже питания", "cranking ≈9 V · idle — supply · 2000 — slightly below supply"), page: 141 },
  { pins: "4", name: l("Управление клапаном AAC", "AAC valve control"), values: l("ХХ ≈9 В · 2000 ≈8 В (ниже при кондиционере, ГУР)", "idle ≈9 V · 2000 ≈8 V (lower with A/C, power steering)"), page: 141, params: ["aac"] },
  { pins: "5, 14", name: l("Сигналы DT1, DT2 от АКП", "DT1, DT2 from the A/T"), values: l("≈7,5 В", "≈7.5 V"), page: 141 },
  { pins: "15", name: l("Сигнал DT3 от АКП", "DT3 from the A/T"), values: l("≈0 В", "≈0 V"), page: 141 },
  { pins: "6", name: l("Реле дополнительного вентилятора", "Auxiliary fan relay"), values: l("вентилятор выкл. — питание · вкл. ≈0,15 В", "fan off — supply · on ≈0.15 V"), page: 141 },
  { pins: "7", name: l("Сигнал тахометра", "Tachometer signal"), values: l("ХХ ≈1,1 В · 2000 ≈2,9 В", "idle ≈1.1 V · 2000 ≈2.9 V"), page: 141 },
  { pins: "9", name: l("Реле кондиционера", "A/C relay"), values: l("кондиционер выкл. — питание · вкл. ≈0,9 В", "A/C off — supply · on ≈0.9 V"), page: 141 },
  { pins: "10, 20, 30, 50, 60, 107, 108, 116", name: l("Массы", "Grounds"), values: l("≈0 В", "≈0 V"), page: 141 },
  { pins: "16", name: l("Реле ECCS", "ECCS relay"), values: l("≈0,9 В (зажигание выкл. — питание)", "≈0.9 V (key off — supply)"), page: 141 },
  { pins: "17", name: l("Мониторинг импульсов впрыска", "Injection pulse monitor"), values: l("пуск ≈10 В · ХХ — питание · 2000 — немного ниже питания", "cranking ≈10 V · idle — supply · 2000 — slightly below supply"), page: 142, params: ["inj_b1", "inj_b2"] },
  { pins: "18", name: l("Реле топливного насоса", "Fuel pump relay"), values: l("≈0,8 В; зажигание вкл. — 5 с ≈0,8 В, затем питание", "≈0.8 V; key on — ≈0.8 V for 5 s, then supply"), page: 141 },
  { pins: "21 (RX)", name: l("Приём данных (Consult)", "Data in (Consult)"), values: l("Consult подключён ≈0,3 В · нет — питание", "Consult connected ≈0.3 V · not — supply"), page: 141 },
  { pins: "22 (TX)", name: l("Передача данных (Consult)", "Data out (Consult)"), values: l("Consult подключён — ниже 9 В · нет ≈0 В", "Consult connected — below 9 V · not ≈0 V"), page: 141 },
  { pins: "23", name: l("Датчик детонации", "Knock sensor"), values: l("≈0–0,2 В (зависит от тестера)", "≈0–0.2 V (depends on the meter)"), page: 141 },
  { pins: "24, 39", name: l("Датчики температуры выхлопа, лев./прав.", "Exhaust temperature sensors, left/right"), values: l("≈5,2 В", "≈5.2 V"), page: 142 },
  { pins: "26", name: l("Масса ДМРВ", "MAF sensor ground"), values: l("≈0 В", "≈0 V"), page: 142 },
  { pins: "27", name: l("Сигнал ДМРВ", "MAF sensor signal"), values: l("зажигание вкл. ≈0,3 В · пуск ≈1,3 В · ХХ ≈1,3 В · 2000 ≈1,8 В", "key on ≈0.3 V · cranking ≈1.3 V · idle ≈1.3 V · 2000 ≈1.8 V"), page: 142, params: ["maf_b1"] },
  { pins: "28", name: l("Датчик температуры ОЖ", "Coolant temperature sensor"), values: l("20 °C ≈3,5 В · 80 °C ≈1,2 В", "20 °C ≈3.5 V · 80 °C ≈1.2 V"), page: 142, params: ["coolant"] },
  { pins: "29 / 55", name: l("Датчик кислорода, правый / левый", "Oxygen sensor, right / left"), values: l("ХХ и 2000: колеблется 0–0,3 ↔ 0,5–1 В", "idle and 2000: swings 0–0.3 ↔ 0.5–1 V"), page: 142, params: ["o2_b1", "o2_b2"] },
  { pins: "31 (CLK)", name: l("Синхросигнал (Consult)", "Clock (Consult)"), values: l("Consult подключён ≈3,6 В · нет ≈0 В", "Consult connected ≈3.6 V · not ≈0 V"), page: 142 },
  { pins: "32", name: l("Лампа CHECK", "CHECK lamp"), values: l("не горит — питание · горит ≈0,1 В", "off — supply · on ≈0.1 V"), page: 142 },
  { pins: "33", name: l("Выключатель температуры наружного воздуха", "Ambient temperature switch"), values: l("зависит от температуры и кондиционера: 0 / 0,1 / 4,6 В / питание", "depends on temperature and A/C: 0 / 0.1 / 4.6 V / supply"), page: 142 },
  { pins: "34", name: l("Датчик давления ГУР", "Power steering pressure switch"), values: l("руль не крутится ≈4,5 В · крутится ≈0,1 В", "wheel still ≈4.5 V · turning ≈0.1 V"), page: 142 },
  { pins: "37", name: l("Лампа температуры выхлопа", "Exhaust temperature lamp"), values: l("не горит — питание · горит ≈0,7 В", "off — supply · on ≈0.7 V"), page: 142 },
  { pins: "38", name: l("Датчик дроссельной заслонки", "Throttle position sensor"), values: l("педаль отпущена ≈0,5 В · до упора ≈4,4 В · 2000 ≈0,65 В", "released ≈0.5 V · floored ≈4.4 V · 2000 ≈0.65 V"), page: 142, params: ["tps"] },
  { pins: "41, 51", name: l("Датчик положения коленвала, сигнал 120° (REF)", "Crank sensor 120° signal (REF)"), values: l("пуск ≈0,5 В · ХХ ≈0,4 В · 2000 ≈0,4 В", "cranking ≈0.5 V · idle ≈0.4 V · 2000 ≈0.4 V"), page: 143, params: ["rpm"] },
  { pins: "42", name: l("Датчик положения коленвала, сигнал 1° (POS)", "Crank sensor 1° signal (POS)"), values: l("пуск ≈3,0 В · ХХ ≈2,8 В · 2000 ≈2,7 В", "cranking ≈3.0 V · idle ≈2.8 V · 2000 ≈2.7 V"), page: 143, params: ["rpm"] },
  { pins: "43", name: l("Сигнал START замка зажигания", "Ignition switch START"), values: l("≈0 В; в положении START — питание", "≈0 V; in START — supply"), page: 143 },
  { pins: "44", name: l("Выключатель N/P", "N/P switch"), values: l("N или P ≈0 В · другие ≈4,8 В", "N or P ≈0 V · other ≈4.8 V"), page: 143, params: ["bits_13"] },
  { pins: "45 (IGN)", name: l("Сигнал IGN замка зажигания", "Ignition switch IGN"), values: l("напряжение питания", "supply voltage"), page: 142 },
  { pins: "46", name: l("Выключатель кондиционера", "A/C switch"), values: l("выкл. — питание · вкл. ≈0 В", "off — supply · on ≈0 V"), page: 142 },
  { pins: "47 (CHK)", name: l("Запуск диагностики", "Diagnosis start"), values: l("≈0 В", "≈0 V"), page: 143 },
  { pins: "48", name: l("Питание датчика дросселя", "Throttle sensor supply"), values: l("≈5 В", "≈5 V"), page: 143, params: ["tps"] },
  { pins: "49, 59, 109", name: l("Питание блока управления", "ECU supply"), values: l("напряжение питания", "supply voltage"), page: 143, params: ["battery"] },
  { pins: "53", name: l("Датчик скорости", "Vehicle speed sensor"), values: l("стоит: ≈4,6 или ≈0,2 В · в движении ≈2,4 В (среднее)", "standing: ≈4.6 or ≈0.2 V · moving ≈2.4 V (average)"), page: 143, params: ["speed"] },
  { pins: "54", name: l("Клапан продувки адсорбера", "Canister purge valve"), values: l("ХХ: кондиционер выкл. — питание · 2000 ≈6,2 В", "idle: A/C off — supply · 2000 ≈6.2 V"), page: 143 },
  { pins: "56", name: l("Сигнал дросселя на блок АКП", "Throttle signal to the A/T ECU"), values: l("зажигание вкл.: отпущена ≈0,4 В · до упора ≈3,4 В", "key on: released ≈0.4 V · floored ≈3.4 V"), page: 143 },
  { pins: "58", name: l("Аккумулятор", "Battery"), values: l("напряжение питания", "supply voltage"), page: 144, params: ["battery"] },
  { pins: "101, 103, 105, 110, 112, 114", name: l("Форсунки", "Injectors"), values: l("пуск ≈11 В · ХХ — питание · 2000 — немного ниже питания", "cranking ≈11 V · idle — supply · 2000 — slightly below supply"), page: 144, params: ["inj_b1", "inj_b2"] },
  { pins: "102", name: l("Соленоид отсечки EGR", "EGR cut solenoid"), values: l("≈0,2 В (включён)", "≈0.2 V (on)"), page: 144 },
  { pins: "111 / 115", name: l("Подогрев датчика O2, левый / правый", "O2 heater control, left / right"), values: l("≈0,4 В (греет) · выше 3200 об/мин — питание", "≈0.4 V (heating) · above 3200 rpm — supply"), page: 144, params: ["o2_b1", "o2_b2"] },
];

/// What to check for each fault code: ECU terminals (from PINS) and live params.
export const CODE_CHECKS: Record<string, { pins: string[]; params: string[]; extra?: L }> = {
  "11": { pins: ["41, 51", "42"], params: ["rpm"] },
  "12": { pins: ["27", "26"], params: ["maf_b1"] },
  "13": { pins: ["28"], params: ["coolant"] },
  "21": { pins: ["1", "2"], params: ["rpm"], extra: l("Свечи: зазор 1,0–1,1 мм (с. 9)", "Spark plugs: gap 1.0–1.1 mm (p. 9)") },
  "28": { pins: ["28", "6"], params: ["coolant"], extra: l("Термостат: открытие 82 °C (с. 111)", "Thermostat: opens at 82 °C (p. 111)") },
  "33": { pins: ["29 / 55", "111 / 115"], params: ["o2_b1", "o2_b2"] },
  "53": { pins: ["29 / 55", "111 / 115"], params: ["o2_b1", "o2_b2"] },
  "34": { pins: ["23"], params: [] },
  "43": { pins: ["38", "48", "56"], params: ["tps"] },
  "54": { pins: ["5, 14", "15"], params: [] },
};

/// A/T ECU terminals (p. 192). The number in brackets is the terminal on the other ECU variant.
export const AT_PINS: Pin[] = [
  { pins: "25 (28)", name: l("Датчик скорости 1 (выходной вал)", "Vehicle speed sensor 1 (output shaft)"), values: l("30 км/ч: 1 В и больше (перем. напряжение) · стоит ≈0 В", "30 km/h: 1 V or more (AC) · standing ≈0 V"), page: 192, params: ["at_vss_at"] },
  { pins: "27 (29)", name: l("Датчик скорости 2 (комбинация приборов)", "Vehicle speed sensor 2 (instrument cluster)"), values: l("при движении меняется 5 В ↔ 1 В", "while moving: 5 V ↔ 1 V"), page: 192, params: ["at_vss_mtr"] },
  { pins: "28 (46)", name: l("Consult RX", "Consult RX"), values: l("—", "—"), page: 192 },
  { pins: "29 (47)", name: l("Consult CLK", "Consult CLK"), values: l("—", "—"), page: 192 },
  { pins: "30 (45)", name: l("Consult TX", "Consult TX"), values: l("—", "—"), page: 192 },
  { pins: "31 (18)", name: l("Питание датчика дросселя / педали", "Throttle / pedal sensor supply"), values: l("4,5–5,5 В", "4.5–5.5 V"), page: 192 },
  { pins: "33 (20)", name: l("Датчик температуры масла АКП", "A/T fluid temperature sensor"), values: l("20 °C ≈1,5 В · 80 °C ≈0,5 В", "20 °C ≈1.5 V · 80 °C ≈0.5 V"), page: 192, params: ["at_fluid"] },
  { pins: "34 (19)", name: l("Сигнал датчика дросселя / педали", "Throttle / pedal sensor signal"), values: l("VG33E: отпущена ≈0,4 В · до упора ≈3,4 В", "VG33E: released ≈0.4 V · floored ≈3.4 V"), page: 192, params: ["at_tps"] },
];

/// A/T self-diagnosis with the POWER indicator (p. 195): flash number → circuit.
export const AT_SELF_DIAG: L[] = [
  l("Датчик скорости 1", "Vehicle speed sensor 1"),
  l("Датчик скорости 2", "Vehicle speed sensor 2"),
  l("Датчик дросселя или педали акселератора", "Throttle or accelerator pedal sensor"),
  l("Соленоид переключения A", "Shift solenoid A"),
  l("Соленоид переключения B", "Shift solenoid B"),
  l("Соленоид муфты торможения двигателем", "Overrun clutch solenoid"),
  l("Соленоид блокировки гидротрансформатора", "Torque converter clutch solenoid"),
  l("Датчик температуры масла АКП или питание", "A/T fluid temperature sensor or power supply"),
  l("Сигнал оборотов двигателя", "Engine speed signal"),
  l("Соленоид давления в магистрали", "Line pressure solenoid"),
  l("Переключатель диапазонов, выключатель O/D, выключатели ХХ и полного дросселя", "Range switch, O/D switch, idle and full throttle switches"),
];

export const AT_SELF_DIAG_NOTES: L[] = [
  l(
    "При неисправности индикатор POWER горит 2 с после включения зажигания, затем мигает 8 с. Без неисправностей — горит 2 с и гаснет.",
    "With a fault, the POWER indicator lights for 2 s after key on, then flashes for 8 s. With no fault — lights for 2 s and goes out.",
  ),
  l(
    "Режим самодиагностики запускается последовательностью: прогрев, ключ ON/OFF дважды, селектор P → D → 2 → 1 с переключением O/D, педаль в пол (14 шагов, с. 195). Затем индикатор показывает по очереди 11 цепей: длинная вспышка — неисправна.",
    "Self-diagnosis is started by a sequence: warm-up, key on/off twice, selector P → D → 2 → 1 with O/D switching, pedal floored (14 steps, p. 195). The indicator then shows 11 circuits in turn: a long flash means faulty.",
  ),
  l(
    "Частое мигание 4 Гц — потерялось резервное питание памяти (отключали аккумулятор или он ослаб).",
    "Rapid 4 Hz flashing — memory backup power was lost (battery disconnected or weak).",
  ),
];
