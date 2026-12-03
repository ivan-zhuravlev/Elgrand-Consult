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

// Other E50 engines, from their chapters of the same manual (printed pages). Pin voltages as
// in the book's tables; "ХХ" = idle, "2000" = about 2000 rpm. Diesel registers are not decoded,
// so their pins carry no live params.

export type EngineKey = "vg33e" | "vq35de" | "qd32eti" | "zd30ddti";

export const QD32_SPECS: Spec[] = [
  { name: l("Обороты ХХ (прогретый, N или P)", "Idle speed (warm, N or P)"), value: l("2WD: 700 об/мин · 4WD: 750 об/мин", "2WD: 700 rpm · 4WD: 750 rpm"), page: 150 },
  { name: l("Обороты ХХ с кондиционером", "Idle speed with A/C on"), value: l("825 об/мин", "825 rpm"), page: 150 },
  { name: l("Ход плунжера ТНВД (момент впрыска)", "Injection pump plunger lift (timing)"), value: l("0,275 ± 0,02 мм", "0.275 ± 0.02 mm"), page: 150 },
  { name: l("Дымность", "Smoke opacity"), value: l("не более 40 %", "at most 40 %"), page: 150 },
];

export const ZD30_SPECS: Spec[] = [
  { name: l("Обороты ХХ (прогретый, N или P)", "Idle speed (warm, N or P)"), value: l("700 об/мин (2WD и 4WD)", "700 rpm (2WD and 4WD)"), page: 157 },
  { name: l("Обороты ХХ с кондиционером", "Idle speed with A/C on"), value: l("825 об/мин", "825 rpm"), page: 157 },
  { name: l("Дымность", "Smoke opacity"), value: l("менее 25 %", "below 25 %"), page: 157 },
];


export const QD32_PINS: Pin[] = [
  { pins: "1", name: l("Клапан дроссельной камеры 1", "Throttle chamber valve 1"), values: l("ХХ: ОЖ ниже 75 °C — питание, выше 75 °C ≈0,2 В · 2000 — питание", "idle: coolant below 75 °C — supply, above 75 °C ≈0.2 V · 2000 — supply"), page: 151 },
  { pins: "2", name: l("Клапан дроссельной камеры 2", "Throttle chamber valve 2"), values: l("питание (зажигание вкл. ≈0 В)", "supply (key on ≈0 V)"), page: 151 },
  { pins: "4", name: l("Реле ECCS", "ECCS relay"), values: l("≈0,9 В (зажигание выкл. — питание)", "≈0.9 V (key off — supply)"), page: 151 },
  { pins: "5", name: l("Сигнал тахометра", "Tachometer signal"), values: l("ХХ ≈0,8 В · 2000 ≈0,85 В (импульсы)", "idle ≈0.8 V · 2000 ≈0.85 V (pulses)"), page: 151 },
  { pins: "10", name: l("Датчик температуры топлива", "Fuel temperature sensor"), values: l("20 °C ≈3,5 В · 80 °C ≈1,2 В", "20 °C ≈3.5 V · 80 °C ≈1.2 V"), page: 151 },
  { pins: "14", name: l("Реле дополнительного вентилятора", "Auxiliary fan relay"), values: l("выкл. — питание · работает ≈0,2 В", "off — supply · running ≈0.2 V"), page: 151 },
  { pins: "15", name: l("Реле кондиционера", "A/C relay"), values: l("выкл. — питание · вкл. ≈0,1 В", "off — supply · on ≈0.1 V"), page: 151 },
  { pins: "16", name: l("Лампа свечей накаливания", "Glow lamp"), values: l("не горит — питание · горит ≈0,9 В", "off — supply · on ≈0.9 V"), page: 152 },
  { pins: "18", name: l("Лампа CHECK", "CHECK lamp"), values: l("не горит — питание · горит ≈0,1 В", "off — supply · on ≈0.1 V"), page: 152 },
  { pins: "19", name: l("Датчик температуры ОЖ", "Coolant temperature sensor"), values: l("20 °C ≈3,5 В · 80 °C ≈1,2 В", "20 °C ≈3.5 V · 80 °C ≈1.2 V"), page: 152 },
  { pins: "20", name: l("Сигнал START", "START signal"), values: l("≈0 В; в положении START — питание", "≈0 V; in START — supply"), page: 152 },
  { pins: "21", name: l("Выключатель кондиционера", "A/C switch"), values: l("выкл. ≈12 В · вкл. ≈0 В", "off ≈12 V · on ≈0 V"), page: 152 },
  { pins: "22", name: l("Выключатель N/P", "N/P switch"), values: l("N или P ≈0 В · другие ≈10,5 В", "N or P ≈0 V · other ≈10.5 V"), page: 152 },
  { pins: "23", name: l("Датчик педали акселератора", "Accelerator pedal sensor"), values: l("зажигание вкл., двигатель стоит: отпущена ≈0,45 В · до упора ≈4,2 В · 2000 ≈0,9 В", "key on, engine off: released ≈0.45 V · floored ≈4.2 V · 2000 ≈0.9 V"), page: 152 },
  { pins: "26", name: l("Датчик скорости", "Vehicle speed sensor"), values: l("стоит ≈4,4 В или ≈0 В · 40 км/ч ≈2,2 В (импульсы)", "standing ≈4.4 V or ≈0 V · 40 km/h ≈2.2 V (pulses)"), page: 152 },
  { pins: "31", name: l("Выключатель холостого хода", "Idle switch"), values: l("питание; педаль нажата ≈0 В", "supply; pedal pressed ≈0 V"), page: 152 },
  { pins: "32", name: l("Выключатель полного открытия", "Full-throttle switch"), values: l("отпущена ≈0 В · до упора — питание · 2000 ≈0 В", "released ≈0 V · floored — supply · 2000 ≈0 V"), page: 152 },
  { pins: "34", name: l("Датчик подъёма иглы", "Needle lift sensor"), values: l("ХХ ≈0 В · 2000 ≈0,05 В (импульсы, зависит от тестера)", "idle ≈0 V · 2000 ≈0.05 V (pulses, depends on the meter)"), page: 152 },
  { pins: "35", name: l("Датчик массового расхода воздуха", "Mass air flow sensor"), values: l("зажигание вкл. ≈0,3 В · пуск ≈1,7 В · ХХ ≈1,9 В · 2000 ≈2,9 В", "key on ≈0.3 V · cranking ≈1.7 V · idle ≈1.9 V · 2000 ≈2.9 V"), page: 152 },
  { pins: "40, 44", name: l("Датчик положения коленвала (ВМТ)", "Crank position sensor (TDC)"), values: l("ХХ ≈0 В · 2000 ≈0,1 В", "idle ≈0 V · 2000 ≈0.1 V"), page: 153 },
  { pins: "42", name: l("CHK", "CHK"), values: l("≈0 В", "≈0 V"), page: 153 },
  { pins: "46", name: l("Корректирующий резистор ТНВД", "Injection pump correction resistor"), values: l("0,55–4,6 В", "0.55–4.6 V"), page: 153 },
  { pins: "48", name: l("Питание датчика педали", "Accelerator sensor supply"), values: l("≈5,2 В", "≈5.2 V"), page: 153 },
  { pins: "49", name: l("Опорное напряжение для блока АКП", "Reference voltage to the A/T unit"), values: l("≈5,2 В", "≈5.2 V"), page: 153 },
  { pins: "53 / 57, 62 / 66, 63 / 67", name: l("Датчик положения управляющей муфты (питание, −, сигнал)", "Control sleeve position sensor (supply, −, signal)"), values: l("≈2,6 В", "≈2.6 V"), page: 153 },
  { pins: "56, 61", name: l("Питание блока управления", "ECU power"), values: l("питание", "supply"), page: 153 },
  { pins: "59", name: l("Выключатель повышенных оборотов ХХ", "Fast-idle switch"), values: l("вкл. — питание · выкл. ≈0 В", "on — supply · off ≈0 V"), page: 153 },
  { pins: "64 (RX)", name: l("Приём данных (Consult)", "Data in (Consult)"), values: l("Consult подключён ≈0,2 В · нет ≈12 В", "Consult connected ≈0.2 V · not ≈12 V"), page: 153 },
  { pins: "65 (TX)", name: l("Передача данных (Consult)", "Data out (Consult)"), values: l("Consult подключён — ниже 9,0 В · нет ≈0 В", "Consult connected — below 9.0 V · not ≈0 V"), page: 153 },
  { pins: "68", name: l("Сигнал педали для блока АКП", "Accelerator signal to the A/T unit"), values: l("отпущена ≈0,45 В · до упора ≈4,2 В · 2000 ≈0,95 В", "released ≈0.45 V · floored ≈4.2 V · 2000 ≈0.95 V"), page: 153 },
  { pins: "70", name: l("Аккумулятор", "Battery"), values: l("питание", "supply"), page: 154 },
  { pins: "101, 107", name: l("Питание электронного регулятора ТНВД", "Electric governor supply"), values: l("питание", "supply"), page: 154 },
  { pins: "102, 108", name: l("Электронный регулятор ТНВД (−)", "Electric governor (−)"), values: l("зажигание вкл. ≈10 В · пуск ≈7,5 В · ХХ ≈10 В", "key on ≈10 V · cranking ≈7.5 V · idle ≈10 V"), page: 154 },
  { pins: "103", name: l("Клапан EGR", "EGR valve"), values: l("ОЖ ниже 75 °C — питание · выше 75 °C ≈0,2 В", "coolant below 75 °C — supply · above 75 °C ≈0.2 V"), page: 154 },
  { pins: "104, 110", name: l("Управление моментом впрыска", "Injection timing control"), values: l("пуск ≈11 В · ХХ ≈8,5 В · 2000 ≈9 В", "cranking ≈11 V · idle ≈8.5 V · 2000 ≈9 V"), page: 154 },
  { pins: "111", name: l("Управление свечами накаливания", "Glow control"), values: l("питание", "supply"), page: 154 },
  { pins: "113, 115", name: l("Клапан отсечки топлива", "Fuel cut solenoid"), values: l("питание (зажигание выкл. ≈0 В)", "supply (key off ≈0 V)"), page: 154 },
  { pins: "116, 117", name: l("Цепь питания блока управления", "ECU power circuit"), values: l("питание", "supply"), page: 154 },
];

export const ZD30_PINS: Pin[] = [
  { pins: "2", name: l("Электроклапан заслонки выхлопа", "Exhaust throttle solenoid"), values: l("питание", "supply"), page: 160 },
  { pins: "4", name: l("Реле ECCS", "ECCS relay"), values: l("≈0,25 В", "≈0.25 V"), page: 160 },
  { pins: "5", name: l("Сигнал тахометра", "Tachometer signal"), values: l("ХХ 4–4,4 В · 2000 4,1–4,5 В", "idle 4–4.4 V · 2000 4.1–4.5 V"), page: 160 },
  { pins: "11", name: l("Заслонка выхлопа (для холодного климата)", "Exhaust throttle (cold-climate)"), values: l("ОЖ ниже 70 °C ≈0,25 В · выше 70 °C — питание", "coolant below 70 °C ≈0.25 V · above 70 °C — supply"), page: 160 },
  { pins: "14", name: l("Реле вентилятора", "Fan relay"), values: l("выкл. — питание · работает ≈0,1 В", "off — supply · running ≈0.1 V"), page: 160 },
  { pins: "15", name: l("Реле кондиционера", "A/C relay"), values: l("выкл. — питание · вкл. ≈0,1 В", "off — supply · on ≈0.1 V"), page: 160 },
  { pins: "16", name: l("Лампа свечей накаливания", "Glow lamp"), values: l("не горит — питание · горит ≈1 В", "off — supply · on ≈1 V"), page: 160 },
  { pins: "17", name: l("Выключатель стоп-сигнала", "Brake light switch"), values: l("педаль отпущена ≈0 В · нажата — питание", "released ≈0 V · pressed — supply"), page: 160 },
  { pins: "18", name: l("Лампа CHECK", "CHECK lamp"), values: l("не горит — питание · горит ≈1 В", "off — supply · on ≈1 V"), page: 160 },
  { pins: "19", name: l("Датчик температуры ОЖ", "Coolant temperature sensor"), values: l("20 °C ≈3,5 В · 80 °C ≈1,2 В", "20 °C ≈3.5 V · 80 °C ≈1.2 V"), page: 160 },
  { pins: "20", name: l("Сигнал START", "START signal"), values: l("≈0 В", "≈0 V"), page: 160 },
  { pins: "21", name: l("Выключатель кондиционера", "A/C switch"), values: l("выкл. — питание · вкл. ≈0 В", "off — supply · on ≈0 V"), page: 161 },
  { pins: "22", name: l("Выключатель нейтрали", "Neutral switch"), values: l("N или P ≈0 В · другие — питание", "N or P ≈0 V · other — supply"), page: 161 },
  { pins: "23", name: l("Датчик педали акселератора", "Accelerator pedal sensor"), values: l("отпущена ≈0,5 В · до упора ≈4,3 В · 2000 ≈0,85 В", "released ≈0.5 V · floored ≈4.3 V · 2000 ≈0.85 V"), page: 161 },
  { pins: "26", name: l("Датчик скорости", "Vehicle speed sensor"), values: l("стоит ≈4,8 В или ≈0 В · 40 км/ч ≈2,6 В", "standing ≈4.8 V or ≈0 V · 40 km/h ≈2.6 V"), page: 161 },
  { pins: "29", name: l("Выключатель педали акселератора", "Accelerator pedal switch"), values: l("питание · 2000 ≈0 В", "supply · 2000 ≈0 V"), page: 161 },
  { pins: "31", name: l("Выключатель холостого хода", "Idle switch"), values: l("питание · 2000 ≈0 В", "supply · 2000 ≈0 V"), page: 161 },
  { pins: "32", name: l("Выключатель полного открытия", "Full-throttle switch"), values: l("отпущена ≈0 В · до упора — питание", "released ≈0 V · floored — supply"), page: 161 },
  { pins: "33", name: l("Связь ECCS ↔ ТНВД, линия 1", "ECCS ↔ injection pump link 1"), values: l("пост. ≈2,5 В · перем. ≈5 В", "DC ≈2.5 V · AC ≈5 V"), page: 161 },
  { pins: "35", name: l("Датчик массового расхода воздуха", "Mass air flow sensor"), values: l("зажигание вкл. ≈1 В · пуск ≈0 В · ХХ ≈1,7 В · 2000 ≈3 В", "key on ≈1 V · cranking ≈0 V · idle ≈1.7 V · 2000 ≈3 V"), page: 161 },
  { pins: "38 (IGN)", name: l("Зажигание", "Ignition"), values: l("питание", "supply"), page: 161 },
  { pins: "40", name: l("Связь ECCS ↔ ТНВД, линия 2", "ECCS ↔ injection pump link 2"), values: l("пост. ≈2,5 В · перем. ≈5 В", "DC ≈2.5 V · AC ≈5 V"), page: 162 },
  { pins: "42 (CHK)", name: l("CHK", "CHK"), values: l("Consult подключён ≈0 В · нет ≈0,6 В", "Consult connected ≈0 V · not ≈0.6 V"), page: 162 },
  { pins: "44", name: l("Датчик ВМТ", "TDC sensor"), values: l("ХХ: пост. ≈0 В, перем. ≈0,6 В · 2000: пост. ≈0,15 В, перем. 1,2–1,6 В", "idle: DC ≈0 V, AC ≈0.6 V · 2000: DC ≈0.15 V, AC 1.2–1.6 V"), page: 162 },
  { pins: "48", name: l("Питание датчика педали", "Accelerator sensor supply"), values: l("≈5 В", "≈5 V"), page: 162 },
  { pins: "49", name: l("Опорное напряжение для блока АКП", "Reference voltage to the A/T unit"), values: l("≈5 В", "≈5 V"), page: 162 },
  { pins: "52", name: l("Управление отсечкой топлива", "Fuel cut control"), values: l("≈0,1 В", "≈0.1 V"), page: 162 },
  { pins: "53", name: l("Управление оборотами ТНВД", "Injection pump speed control"), values: l("ХХ ≈0,7 В · 2000 ≈0,75 В", "idle ≈0.7 V · 2000 ≈0.75 V"), page: 162 },
  { pins: "54", name: l("Клапан управления завихрением", "Swirl control solenoid"), values: l("вкл. ≈0,15 В · N — питание", "on ≈0.15 V · N — supply"), page: 162 },
  { pins: "56, 61", name: l("Питание блока управления", "ECU power"), values: l("питание", "supply"), page: 162 },
  { pins: "59", name: l("Выключатель повышенных оборотов ХХ", "Fast-idle switch"), values: l("выкл. ≈0 В · вкл. — питание", "off ≈0 V · on — supply"), page: 163 },
  { pins: "64 (RX)", name: l("Приём данных (Consult)", "Data in (Consult)"), values: l("Consult подключён ≈0 В · нет ≈12 В", "Consult connected ≈0 V · not ≈12 V"), page: 163 },
  { pins: "65 (TX)", name: l("Передача данных (Consult)", "Data out (Consult)"), values: l("Consult подключён — ниже 9 В · нет ≈0 В", "Consult connected — below 9 V · not ≈0 V"), page: 163 },
  { pins: "68", name: l("Сигнал педали для блока АКП", "Accelerator signal to the A/T unit"), values: l("отпущена ≈0,5 В · до упора ≈4,4 В · 2000 ≈0,85 В", "released ≈0.5 V · floored ≈4.4 V · 2000 ≈0.85 V"), page: 163 },
  { pins: "101", name: l("Клапан управления турбиной (VNT)", "VNT control valve"), values: l("ХХ ≈6,4 В · 2000 ≈11 В", "idle ≈6.4 V · 2000 ≈11 V"), page: 163 },
  { pins: "102", name: l("Возврат питания блока управления", "ECU power return"), values: l("питание", "supply"), page: 163 },
  { pins: "103, 105, 109, 115", name: l("Шаговый двигатель EGR", "EGR stepper motor"), values: l("≈0,2 В или питание", "≈0.2 V or supply"), page: 163 },
  { pins: "111", name: l("Реле свечей накаливания", "Glow relay"), values: l("питание", "supply"), page: 163 },
];

export const VQ35_PINS: Pin[] = [
  { pins: "1", name: l("Клапан продувки адсорбера", "Canister purge valve"), values: l("ХХ — питание · 2000 ≈10 В (скважность ≈14 %)", "idle — supply · 2000 ≈10 V (duty ≈14 %)"), page: 167 },
  { pins: "2 / 3", name: l("Подогрев передних датчиков кислорода, лев. / прав.", "Front O2 sensor heaters, left / right"), values: l("≈0,5 В · выше ≈3600 об/мин — питание", "≈0.5 V · above ≈3600 rpm — supply"), page: 167 },
  { pins: "4 / 5", name: l("Подогрев задних датчиков кислорода", "Rear O2 sensor heaters"), values: l("включается ниже 3600 об/мин (после прогрева и удержания 3500–4000 об/мин по руководству)", "on below 3600 rpm (after the warm-up and 3500–4000 rpm hold the manual describes)"), page: 167 },
  { pins: "6, 7, 8, 17", name: l("Шаговый клапан AAC", "AAC stepper valve"), values: l("≈0,4 В или питание", "≈0.4 V or supply"), page: 167 },
  { pins: "12", name: l("Возврат питания блока управления", "ECU power return"), values: l("питание", "supply"), page: 167 },
  { pins: "13 / 15", name: l("Клапаны CVTC", "CVTC valves"), values: l("ХХ — питание · 2000 ≈11 В", "idle — supply · 2000 ≈11 V"), page: 167 },
  { pins: "16", name: l("Клапан геометрии впускного коллектора", "Intake manifold tuning solenoid"), values: l("выкл. — питание · выше ≈4300 об/мин ≈0,35 В (вкл.)", "off — supply · above ≈4300 rpm ≈0.35 V (on)"), page: 168 },
  { pins: "21, 22, 23, 30, 31, 32", name: l("Сигналы зажигания", "Ignition signals"), values: l("пуск ≈0,1 В · ХХ ≈0,1 В · 2000 ≈0,2 В", "cranking ≈0.1 V · idle ≈0.1 V · 2000 ≈0.2 V"), page: 168 },
  { pins: "24", name: l("Реле топливного насоса", "Fuel pump relay"), values: l("зажигание вкл. ≈0,35 В около 1 с, затем питание · пуск и ХХ ≈0,35 В", "key on ≈0.35 V for about 1 s, then supply · cranking and idle ≈0.35 V"), page: 168 },
  { pins: "25", name: l("Сигнал тахометра", "Tachometer signal"), values: l("≈3,8 В", "≈3.8 V"), page: 168 },
  { pins: "26", name: l("Реле ECCS / катушек зажигания", "ECCS / ignition coil relay"), values: l("≈1 В · через ≈6 с после выключения зажигания — питание", "≈1 V · about 6 s after key off — supply"), page: 168 },
  { pins: "27", name: l("Реле кондиционера", "A/C relay"), values: l("выкл. — питание · вкл. ≈0,25 В", "off — supply · on ≈0.25 V"), page: 168 },
  { pins: "33", name: l("Модуль управления топливным насосом (FPCM)", "Fuel pump control module (FPCM)"), values: l("START ≈0 В · ОЖ ниже 10 °C ≈0 В · ОЖ выше 50 °C: ≈0 В 30 с после пуска, затем ≈10 В", "START ≈0 V · coolant below 10 °C ≈0 V · coolant above 50 °C: ≈0 V for 30 s after start, then ≈10 V"), page: 168 },
  { pins: "34", name: l("Реле вентилятора Hi", "Fan relay Hi"), values: l("выкл. и Low — питание · Hi ≈0,35 В", "off and Low — supply · Hi ≈0.35 V"), page: 168 },
  { pins: "35", name: l("Реле вентилятора Low", "Fan relay Low"), values: l("выкл. — питание · Low и Hi ≈0,35 В", "off — supply · Low and Hi ≈0.35 V"), page: 168 },
  { pins: "38", name: l("Лампа CHECK", "CHECK lamp"), values: l("не горит — питание · горит ≈0,15 В", "off — supply · on ≈0.15 V"), page: 168 },
  { pins: "42", name: l("Сигнал START", "START signal"), values: l("≈0 В", "≈0 V"), page: 168 },
  { pins: "43 (IGN)", name: l("Зажигание", "Ignition"), values: l("питание", "supply"), page: 168 },
  { pins: "44", name: l("Выключатель нейтрали", "Neutral switch"), values: l("N или P — питание · другие ≈4,6 В", "N or P — supply · other ≈4.6 V"), page: 168 },
  { pins: "45", name: l("Выключатель кондиционера", "A/C switch"), values: l("выкл. — питание · вкл. ≈0 В", "off — supply · on ≈0 V"), page: 168 },
  { pins: "47", name: l("Датчик давления ГУР", "Power steering pressure switch"), values: l("руль не поворачивается — питание · поворачивается ≈0 В", "wheel still — supply · turning ≈0 V"), page: 169 },
  { pins: "48, 57", name: l("Масса блока управления", "ECU ground"), values: l("≈0 В", "≈0 V"), page: 169 },
  { pins: "52", name: l("Сигнал электрической нагрузки", "Electrical load signal"), values: l("наружное освещение и обогрев заднего стекла выкл. ≈0 В · вкл. — питание", "lights and rear defogger off ≈0 V · on — supply"), page: 169 },
  { pins: "56", name: l("Датчик дросселя (сигнал ХХ)", "Throttle sensor (idle signal)"), values: l("питание", "supply"), page: 169 },
  { pins: "58", name: l("Масса датчиков", "Sensor ground"), values: l("≈0 В", "≈0 V"), page: 169 },
  { pins: "61", name: l("Датчик массового расхода воздуха", "Mass air flow sensor"), values: l("зажигание вкл. ≈1 В · пуск ≈1,5 В · ХХ ≈1,35 В · 2000 ≈1,85 В", "key on ≈1 V · cranking ≈1.5 V · idle ≈1.35 V · 2000 ≈1.85 V"), page: 169, params: ["maf_b1"] },
  { pins: "62 / 63", name: l("Передний датчик кислорода, лев. / прав.", "Front O2 sensor, left / right"), values: l("ХХ и 2000: колеблется 0–0,3 ↔ 0,6–1 В", "idle and 2000: swings 0–0.3 ↔ 0.6–1 V"), page: 169, params: ["o2_b1", "o2_b2"] },
  { pins: "64", name: l("Датчик температуры впускного воздуха", "Intake air temperature sensor"), values: l("20 °C ≈3,5 В · 80 °C ≈1,2 В", "20 °C ≈3.5 V · 80 °C ≈1.2 V"), page: 169 },
  { pins: "67", name: l("Аккумулятор", "Battery"), values: l("питание", "supply"), page: 169, params: ["battery"] },
  { pins: "70", name: l("Датчик температуры ОЖ", "Coolant temperature sensor"), values: l("20 °C ≈3,5 В · 80 °C ≈1,2 В", "20 °C ≈3.5 V · 80 °C ≈1.2 V"), page: 169, params: ["coolant"] },
  { pins: "71 / 72", name: l("Задний датчик кислорода, лев. / прав.", "Rear O2 sensor, left / right"), values: l("0,5–0,7 В, обычно ближе к богатой смеси, иногда к бедной", "0.5–0.7 V, mostly toward rich, sometimes lean"), page: 169 },
  { pins: "73", name: l("Масса ДМРВ", "MAF sensor ground"), values: l("≈0 В", "≈0 V"), page: 169 },
  { pins: "75", name: l("Датчик PHASE (распредвал)", "PHASE sensor (camshaft)"), values: l("пуск: пост. ≈0,15 В, перем. ≈1,8 В · ХХ: пост. ≈0,65 В, перем. ≈5,8 В · 2000: пост. ≈1 В, перем. — питание", "cranking: DC ≈0.15 V, AC ≈1.8 V · idle: DC ≈0.65 V, AC ≈5.8 V · 2000: DC ≈1 V, AC — supply"), page: 169 },
  { pins: "76", name: l("Датчик REF (коленвал)", "REF sensor (crankshaft)"), values: l("пуск: пост. ≈0,1 В, перем. ≈0,2 В · ХХ: пост. ≈0,1 В, перем. ≈1 В · 2000: пост. ≈0,15 В, перем. ≈2,4 В", "cranking: DC ≈0.1 V, AC ≈0.2 V · idle: DC ≈0.1 V, AC ≈1 V · 2000: DC ≈0.15 V, AC ≈2.4 V"), page: 170, params: ["rpm"] },
  { pins: "79", name: l("Датчик CVTC, правый", "CVTC sensor, right"), values: l("≈0,5 В (импульсы)", "≈0.5 V (pulses)"), page: 170 },
  { pins: "81", name: l("Датчик давления хладагента", "Refrigerant pressure sensor"), values: l("≈0,3 В и выше, растёт с давлением", "≈0.3 V and up, rises with pressure"), page: 170 },
  { pins: "82", name: l("Сигнал дросселя для блока АКП", "Throttle signal to the A/T unit"), values: l("зажигание вкл., двигатель стоит: отпущена ≈0,5 В · до упора ≈4,4 В · 2000 ≈0,65 В", "key on, engine off: released ≈0.5 V · floored ≈4.4 V · 2000 ≈0.65 V"), page: 170 },
  { pins: "85", name: l("Датчик POS (коленвал)", "POS sensor (crankshaft)"), values: l("пуск ≈2,8 В · ХХ ≈2,8 В · 2000 ≈2,6 В", "cranking ≈2.8 V · idle ≈2.8 V · 2000 ≈2.6 V"), page: 170, params: ["rpm"] },
  { pins: "86", name: l("Датчик скорости", "Vehicle speed sensor"), values: l("стоит ≈4,6 В или ≈0 В · 40 км/ч ≈2,6 В", "standing ≈4.6 V or ≈0 V · 40 km/h ≈2.6 V"), page: 170, params: ["speed"] },
  { pins: "89", name: l("Датчик CVTC, левый", "CVTC sensor, left"), values: l("≈0,5 В (импульсы)", "≈0.5 V (pulses)"), page: 171 },
  { pins: "91", name: l("Датчик дроссельной заслонки", "Throttle position sensor"), values: l("зажигание вкл., двигатель стоит: отпущена ≈0,5 В · до упора ≈4,4 В · 2000 ≈0,65 В", "key on, engine off: released ≈0.5 V · floored ≈4.4 V · 2000 ≈0.65 V"), page: 171, params: ["tps"] },
  { pins: "93", name: l("Датчик детонации", "Knock sensor"), values: l("≈0–0,2 В (зависит от тестера)", "≈0–0.2 V (depends on the meter)"), page: 171 },
  { pins: "101–105, 107", name: l("Форсунки", "Injectors"), values: l("пуск ≈9 В · ХХ — питание · 2000 — немного ниже питания", "cranking ≈9 V · idle — supply · 2000 — slightly below supply"), page: 171, params: ["inj_b1", "inj_b2"] },
  { pins: "106, 108", name: l("Масса форсунок", "Injector ground"), values: l("≈0 В", "≈0 V"), page: 171 },
  { pins: "110, 112", name: l("Питание блока управления", "ECU power"), values: l("питание", "supply"), page: 171 },
  { pins: "111", name: l("Питание датчиков (ДМРВ, дроссель, давление хладагента)", "Sensor supply (MAF, throttle, refrigerant pressure)"), values: l("≈5 В", "≈5 V"), page: 171 },
  { pins: "114", name: l("Связь двигатель / АКП (мультиплекс)", "Engine / A/T multiplex link"), values: l("≈1,9 В", "≈1.9 V"), page: 171 },
  { pins: "115 (K-LINE)", name: l("K-LINE (Consult)", "K-LINE (Consult)"), values: l("Consult подключён ≈6 В — питание · нет ≈6,8 В", "Consult connected ≈6 V to supply · not ≈6.8 V"), page: 171 },
];

/// What the Nissan CONSULT tester shows on its data monitor for the diesel units, from the factory
/// manuals for the E50 (Japanese). Names as on the tester's screen. These say which signals the
/// unit reports and their reference values — not which Consult register holds them.
export interface MonitorItem {
  item: string;
  name: L;
  unit: string;
  idle: L;
  rpm2000?: L;
}

const ONOFF = "ON/OFF";
const sw = (ru: string, en: string): L => l(ru, en);

export const QD32_MONITOR: MonitorItem[] = [
  { item: "RPMセンサ・TDC", name: l("Обороты по датчику ВМТ", "Engine speed, TDC sensor"), unit: "rpm", idle: l("ХХ: 2WD 700, 4WD 750 (N или P)", "idle: 2WD 700, 4WD 750 (N or P)") },
  { item: "RPMセンサ・TDC(R)", name: l("Обороты по интервалу импульсов датчика ВМТ", "Engine speed from TDC pulse interval"), unit: "rpm", idle: l("как выше", "as above") },
  { item: "RPMセンサ・NP", name: l("Обороты по датчику на ТНВД", "Engine speed, pump sensor"), unit: "rpm", idle: l("как выше", "as above") },
  { item: "スイオンセンサ", name: l("Температура ОЖ", "Coolant temperature"), unit: "°C", idle: l("прогретый: ≈80 и выше", "warm: ≈80 or more") },
  { item: "シャソクセンサ", name: l("Скорость", "Vehicle speed"), unit: "km/h", idle: l("почти как спидометр", "close to the speedometer") },
  { item: "ネンオンセンサ", name: l("Температура топлива", "Fuel temperature"), unit: "°C", idle: l("прогретый: ≈40 и выше", "warm: ≈40 or more") },
  { item: "アクセルセンサ", name: l("Датчик акселератора", "Accelerator sensor"), unit: "V", idle: l("отпущена ≈0,45 · до упора ≈4,2", "released ≈0.45 · floored ≈4.2") },
  { item: "フルSW", name: l("Выключатель полного открытия", "Full-throttle switch"), unit: ONOFF, idle: sw("до упора ON, иначе OFF", "floored ON, otherwise OFF") },
  { item: "アクセルペダルSW", name: l("Выключатель педали", "Accelerator pedal switch"), unit: "CLOSE/OPEN", idle: sw("отпущена CLOSE · нажата OPEN", "released CLOSE · pressed OPEN") },
  { item: "アイドルSW", name: l("Выключатель ХХ", "Idle switch"), unit: ONOFF, idle: sw("отпущена ON · нажата OFF", "released ON · pressed OFF") },
  { item: "ジツフンシャリョウ", name: l("Фактическая подача (датчик положения управляющей муфты)", "Actual injection quantity (control sleeve sensor)"), unit: "V", idle: l("≈1,0–3,5", "≈1.0–3.5") },
  { item: "バッテリデンアツ", name: l("Напряжение питания блока", "ECU supply voltage"), unit: "V", idle: l("≈11–14", "≈11–14") },
  { item: "ニュートラルSW", name: l("Выключатель нейтрали", "Neutral switch"), unit: ONOFF, idle: sw("N или P — ON", "N or P — ON") },
  { item: "スターターシンゴウ", name: l("Сигнал стартера", "Starter signal"), unit: ONOFF, idle: sw("START — ON", "START — ON") },
  { item: "エアコンシンゴウ", name: l("Сигнал кондиционера", "A/C signal"), unit: ONOFF, idle: sw("кондиционер вкл. — ON", "A/C on — ON") },
  { item: "IGN SW", name: l("Замок зажигания", "Ignition switch"), unit: ONOFF, idle: sw("зажигание вкл. — ON", "key on — ON") },
  { item: "ウオームUP SW", name: l("Выключатель прогрева", "Heat-up switch"), unit: ONOFF, idle: sw("выключатель прогрева вкл. — ON", "heat-up switch on — ON") },
  { item: "エアフローメータ", name: l("Расходомер воздуха", "Air flow meter"), unit: "V", idle: l("≈2,0–2,3", "≈2.0–2.3"), rpm2000: l("≈2,7–3,1", "≈2.7–3.1") },
  { item: "ジツフンシャジキ", name: l("Фактический момент впрыска (расчёт блока; «−» — после ВМТ)", "Actual injection timing (ECU estimate; minus = ATDC)"), unit: "°", idle: l("≈−9…−13", "≈−9…−13"), rpm2000: l("≈−6…−14", "≈−6…−14") },
  { item: "フンシャジキSOL/V", name: l("Скважность клапана управления моментом впрыска", "Injection timing control valve duty"), unit: "%", idle: l("≈50–65", "≈50–65") },
  { item: "レボユニドライバ", name: l("Схема обработки оборотов в блоке", "ECU revolution unit"), unit: "", idle: l("работает / не работает", "working / not working") },
  { item: "フューエルカットS/V", name: l("Клапан отсечки топлива", "Fuel cut solenoid"), unit: ONOFF, idle: sw("зажигание вкл. — ON", "key on — ON") },
  { item: "エアコンリレー", name: l("Реле кондиционера", "A/C relay"), unit: ONOFF, idle: sw("кондиционер вкл. — ON", "A/C on — ON") },
  { item: "グローリレー1", name: l("Реле свечей накаливания 1", "Glow relay 1"), unit: ONOFF, idle: sw("реле работает — ON", "relay on — ON") },
  { item: "ラジエータファン", name: l("Вентилятор радиатора", "Radiator fan"), unit: ONOFF, idle: sw("вращается — ON (ранние машины: Low/OFF)", "running — ON (early cars: Low/OFF)") },
  { item: "EGRソレノイドA", name: l("Клапан EGR A", "EGR solenoid A"), unit: ONOFF, idle: sw("работает — ON", "on — ON") },
  { item: "スロットルリレーA", name: l("Реле дросселя A", "Throttle relay A"), unit: ONOFF, idle: sw("работает — ON", "on — ON") },
  { item: "タイキアツセンサ", name: l("Атмосферное давление (датчик в блоке; карта JJ953 и новее)", "Barometric pressure (sensor in the unit; card JJ953 or later)"), unit: "kg/cm²", idle: l("0 м ≈1,026 · 1000 м ≈0,907 · 1500 м ≈0,848 · 2000 м ≈0,799", "0 m ≈1.026 · 1000 m ≈0.907 · 1500 m ≈0.848 · 2000 m ≈0.799") },
];

/// Only the part of the ZD30DDTi list printed on EC-41 (the scan ends there).
export const ZD30_MONITOR: MonitorItem[] = [
  { item: "RPMセンサ・TDC", name: l("Обороты по датчику ВМТ", "Engine speed, TDC sensor"), unit: "rpm", idle: l("прогретый, ХХ: ≈750", "warm, idle: ≈750") },
  { item: "RPMセンサ・NP", name: l("Обороты по датчику ТНВД", "Engine speed, pump sensor"), unit: "rpm", idle: l("прогретый, ХХ: ≈750", "warm, idle: ≈750") },
  { item: "スイオンセンサ", name: l("Температура ОЖ", "Coolant temperature"), unit: "°C", idle: l("прогретый: ≈80 и выше", "warm: ≈80 or more") },
  { item: "シャソクセンサ", name: l("Скорость", "Vehicle speed"), unit: "km/h", idle: l("почти как спидометр", "close to the speedometer") },
  { item: "ネンオンセンサ", name: l("Температура топлива", "Fuel temperature"), unit: "°C", idle: l("прогретый: ≈40", "warm: ≈40") },
  { item: "アクセルセンサ", name: l("Датчик акселератора", "Accelerator sensor"), unit: "V", idle: l("зажигание вкл.: отпущена ≈0,4–0,5 · до упора ≈4", "key on: released ≈0.4–0.5 · floored ≈4") },
  { item: "フルSW", name: l("Выключатель полного открытия", "Full-throttle switch"), unit: ONOFF, idle: sw("отпущена OFF · до упора ON", "released OFF · floored ON") },
  { item: "アクセルペダルSW", name: l("Выключатель педали", "Accelerator pedal switch"), unit: "CLOSE/OPEN", idle: sw("отпущена CLOSE · нажата OPEN", "released CLOSE · pressed OPEN") },
  { item: "アイドルSW", name: l("Выключатель ХХ", "Idle switch"), unit: ONOFF, idle: sw("отпущена ON · нажата OFF", "released ON · pressed OFF") },
  { item: "スピルバルブ", name: l("Перепускной клапан ТНВД", "Pump spill valve"), unit: "°CA", idle: l("прогретый, ХХ: ≈13", "warm, idle: ≈13"), rpm2000: l("≈18", "≈18") },
  { item: "バッテリデンアツ", name: l("Напряжение питания блока", "ECU supply voltage"), unit: "V", idle: l("зажигание вкл., двигатель стоит: ≈11–14", "key on, engine off: ≈11–14") },
];

/// VQ35DE (E50 from 08.2000): the CONSULT-II data monitor, from the factory manual for the E50
/// (Japanese, «VQ35DEsystem.pdf», pp. EC-13–14). B2 is the left bank.
export const VQ35_MONITOR: MonitorItem[] = [
  { item: "エンジンカイテンスウ", name: l("Обороты (по датчику коленвала)", "Engine speed (crank angle sensor)"), unit: "rpm", idle: l("ХХ: 730 (N или P)", "idle: 730 (N or P)") },
  { item: "クラセン・RPM(POS)", name: l("Обороты по сигналу POS (1°)", "Engine speed from the POS (1°) signal"), unit: "rpm", idle: l("как выше", "as above") },
  { item: "POSカウント", name: l("Счёт позиций сигнальной пластины за оборот", "Signal plate position count per turn"), unit: "", idle: l("180", "180") },
  { item: "エアフローメータ B1", name: l("ДМРВ", "MAF sensor"), unit: "V", idle: l("≈1,4", "≈1.4"), rpm2000: l("1,9", "1.9") },
  { item: "キホンフンシャリョウ", name: l("Базовое время впрыска (расчёт блока)", "Base injection time (ECU estimate)"), unit: "ms", idle: l("≈3,3–3,6", "≈3.3–3.6") },
  { item: "クウネンヒホセイ B1/B2", name: l("Коррекция смеси (альфа), среднее", "Mixture correction (alpha), average"), unit: "%", idle: l("≈90–110", "≈90–110") },
  { item: "スイオンセンサ", name: l("Температура ОЖ", "Coolant temperature"), unit: "°C", idle: l("≈80 и выше", "≈80 or more") },
  { item: "O2センサ B1/B2", name: l("Передние датчики кислорода", "Front O2 sensors"), unit: "V", idle: l("меняется ≈0,1–0,3 ↔ ≈0,7–0,9", "switches ≈0.1–0.3 ↔ ≈0.7–0.9") },
  { item: "RO2センサ B1/B2", name: l("Задние датчики кислорода", "Rear O2 sensors"), unit: "V", idle: l("≈0,5–0,7", "≈0.5–0.7") },
  { item: "O2センサモニタ B1/B2", name: l("Состояние смеси по передним датчикам", "Mixture state, front sensors"), unit: "RICH/LEAN", idle: l("медленно чередуется", "alternates slowly"), rpm2000: l("5 раз и больше за 10 с", "5 times or more in 10 s") },
  { item: "RO2センサモニタ B1/B2", name: l("Состояние смеси по задним датчикам", "Mixture state, rear sensors"), unit: "RICH/LEAN", idle: l("RICH", "RICH") },
  { item: "シャソクセンサ", name: l("Скорость", "Vehicle speed"), unit: "km/h", idle: l("почти как спидометр", "close to the speedometer") },
  { item: "バッテリデンアツ", name: l("Напряжение питания блока", "ECU supply voltage"), unit: "V", idle: l("≈11–14", "≈11–14") },
  { item: "スロットルセンサ", name: l("Датчик дроссельной заслонки", "Throttle position sensor"), unit: "V", idle: l("≈0,5", "≈0.5"), rpm2000: l("≈0,6", "≈0.6") },
  { item: "キュウキオンドセンサ", name: l("Температура впускного воздуха", "Intake air temperature"), unit: "°C", idle: l("около наружной (зависит от режима)", "close to ambient (depends on driving)") },
  { item: "スタータシンゴウ", name: l("Сигнал стартера", "Starter signal"), unit: "ON/OFF", idle: l("START — ON", "START — ON") },
  { item: "アイドルハンテイ", name: l("Признак ХХ", "Idle position"), unit: "ON/OFF", idle: l("педаль отпущена ON · нажата OFF", "released ON · pressed OFF") },
  { item: "エアコンシンゴウ", name: l("Сигнал кондиционера", "A/C signal"), unit: "ON/OFF", idle: l("кондиционер вкл. — ON", "A/C on — ON") },
  { item: "ニュートラルSW", name: l("Выключатель нейтрали", "Neutral switch"), unit: "ON/OFF", idle: l("N или P — ON", "N or P — ON") },
  { item: "パワステシンゴウ", name: l("Сигнал ГУР", "Power steering signal"), unit: "ON/OFF", idle: l("руль поворачивают — ON", "steering — ON") },
  { item: "デンキフカシンゴウ", name: l("Электрическая нагрузка", "Electrical load"), unit: "ON/OFF", idle: l("свет или обогрев заднего стекла вкл. — ON", "lights or rear defogger on — ON") },
  { item: "IGN SW", name: l("Замок зажигания", "Ignition switch"), unit: "ON/OFF", idle: l("зажигание вкл. — ON", "key on — ON") },
  { item: "フンシャパルス B1/B2", name: l("Время впрыска (расчёт блока)", "Injection time (ECU estimate)"), unit: "ms", idle: l("≈2,6–3", "≈2.6–3") },
  { item: "テンカジキ", name: l("Угол опережения зажигания", "Ignition timing"), unit: "°BTDC", idle: l("≈15", "≈15"), rpm2000: l("≈33", "≈33") },
  { item: "ゼッタイカイド", name: l("Открытие дросселя от полного", "Throttle opening of full"), unit: "%", idle: l("≈0", "≈0"), rpm2000: l("≈2", "≈2") },
  { item: "AACバルブ", name: l("Клапан AAC (шаговый)", "AAC valve (stepper)"), unit: "step", idle: l("≈20–40 (зависит от базовых оборотов)", "≈20–40 (depends on base idle)") },
  { item: "キャニスタCONT S/V", name: l("Клапан продувки адсорбера", "Canister purge valve"), unit: "%", idle: l("≈0–30 (зависит от режима)", "≈0–30 (depends on driving)") },
  { item: "VTCカクド B1/B2", name: l("Положение распредвала (CVTC)", "Cam position (CVTC)"), unit: "°CA", idle: l("меняется с оборотами и нагрузкой", "varies with speed and load") },
  { item: "VTCクドウ B1/B2", name: l("Скважность клапана CVTC", "CVTC valve duty"), unit: "%", idle: l("меняется с оборотами и нагрузкой", "varies with speed and load") },
  { item: "カヘンキュウキS/V", name: l("Клапан изменения геометрии впуска", "Variable intake solenoid"), unit: "ON/OFF", idle: l("работает — ON", "on — ON") },
  { item: "エアコンリレー", name: l("Реле кондиционера", "A/C relay"), unit: "ON/OFF", idle: l("кондиционер вкл. — ON", "A/C on — ON") },
  { item: "フューエルポンプリレー", name: l("Реле топливного насоса", "Fuel pump relay"), unit: "ON/OFF", idle: l("насос работает — ON", "pump running — ON") },
  { item: "FPCM", name: l("Производительность топливного насоса", "Fuel pump output"), unit: "LOW/HI", idle: l("LOW", "LOW"), rpm2000: l("при резкой перегазовке HI", "HI on a sharp rev") },
  { item: "ラジエータファン", name: l("Вентилятор радиатора", "Radiator fan"), unit: "LOW/HI/OFF", idle: l("по режиму вентилятора", "as the fan runs") },
  { item: "O2センサヒータ B1/B2", name: l("Подогрев передних датчиков кислорода", "Front O2 sensor heaters"), unit: "ON/OFF", idle: l("ON", "ON"), rpm2000: l("выше ≈3600 об/мин OFF", "OFF above ≈3600 rpm") },
  { item: "RO2センサヒータ B1/B2", name: l("Подогрев задних датчиков кислорода", "Rear O2 sensor heaters"), unit: "ON/OFF", idle: l("1–5 мин после пуска ON, потом OFF (выше ≈3600 об/мин OFF)", "ON for 1–5 min after start, then OFF (OFF above ≈3600 rpm)") },
  { item: "TASガクシュウリレキ", name: l("Обучение объёма воздуха ХХ", "Idle air volume learning"), unit: "DONE/YET", idle: l("выполнено DONE · нет YET", "done DONE · not yet YET") },
];

/// What the manual gives per engine for Reference. VG33E keeps its own sections above.
export const ENGINE_NOTES: Record<Exclude<EngineKey, "vg33e">, L> = {
  vq35de: l(
    "В главе VQ35DE «Автонавигатора» норм ХХ и угла нет — только таблица выводов ЭБУ (с. 167–171, аналоговый тестер). Экран данных тестера с нормами (ХХ 730 об/мин, угол ≈15°) и коды — из японского заводского руководства для E50. Блок VQ35DE работает с тестером CONSULT-II (разъём DDL2, линия K-line), а не по Consult I.",
    "The «Автонавигатор» VQ35DE chapter has no idle or timing spec — only the ECU terminal table (pp. 167–171, analog meter). The tester's data monitor with reference values (idle 730 rpm, timing ≈15°) and the codes come from the Japanese factory manual for the E50. The VQ35DE unit works with the CONSULT-II tester (DDL2 connector, K-line), not Consult I.",
  ),
  qd32eti: l(
    "Нормы и выводы — из главы QD32ETi (с. 150–154). Регистры Consult этого блока не расшифрованы, поэтому выводы не связаны с параметрами программы.",
    "Specs and terminals from the QD32ETi chapter (pp. 150–154). This unit's Consult registers are not decoded, so terminals are not linked to app parameters.",
  ),
  zd30ddti: l(
    "Нормы и выводы — из главы ZD30DDTi (с. 157–163). Диагностический разъём DDL1. Регистры Consult этого блока не расшифрованы.",
    "Specs and terminals from the ZD30DDTi chapter (pp. 157–163). Diagnostic connector DDL1. This unit's Consult registers are not decoded.",
  ),
};

/// What to check for each fault code: ECU terminals (from PINS) and live params.
export const CODE_CHECKS: Record<string, { pins: string[]; params: string[]; extra?: L }> = {
  "11": { pins: ["41, 51", "42"], params: ["rpm"] },
  "12": { pins: ["27", "26"], params: ["maf_b1"] },
  "13": { pins: ["28"], params: ["coolant"] },
  "14": {
    pins: ["53"],
    params: ["speed", "rpm"],
    extra: l(
      "Если вместе с этим стоит на нуле и стрелка спидометра — ищите общий участок: датчик скорости, его разъём и проводку.",
      "If the speedometer needle drops to zero at the same time, look at what they share: the speed sensor, its connector and wiring.",
    ),
  },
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

/// ALL MODE 4×4: the transfer control is part of the A/T control unit (p. 224). Self-diagnosis with
/// the 4WD lamp, pp. 226–227.
export const FOURWD_STEPS: L[] = [
  l("Прогрейте двигатель.", "Warm up the engine."),
  l("Ключ зажигания: ON, затем OFF два или более раз; оставьте в OFF.", "Ignition key: ON then OFF two or more times; leave it OFF."),
  l("Селектор АКП — в P.", "A/T selector to P."),
  l("Переключатель режимов 4WD — в AUTO.", "4WD mode switch to AUTO."),
  l("Ключ — в ON, двигатель не заводить.", "Key to ON, do not start the engine."),
  l("Убедитесь, что загорелась лампа 4WD.", "Check that the 4WD lamp is on."),
  l("Селектор — в R.", "Selector to R."),
  l("Переключатель 4WD: AUTO → 2WD → AUTO → 2WD → AUTO.", "4WD switch: AUTO → 2WD → AUTO → 2WD → AUTO."),
  l("Селектор — в D.", "Selector to D."),
  l("Переключатель 4WD: AUTO → LOCK → AUTO → LOCK → AUTO.", "4WD switch: AUTO → LOCK → AUTO → LOCK → AUTO."),
  l("Селектор — в N.", "Selector to N."),
  l("Селектор — в P.", "Selector to P."),
  l("Считайте мигания лампы 4WD: после стартового сигнала — число миганий = код.", "Count the 4WD lamp flashes: after the start signal, the number of flashes is the code."),
];

export const FOURWD_NOTES: L[] = [
  l(
    "Если неисправность есть, лампа 4WD мигает при запуске двигателя. Если нет — гаснет после запуска.",
    "With a fault, the 4WD lamp flashes when the engine starts. Without one, it goes out after starting.",
  ),
];

export interface FlashCode {
  flashes: L;
  fault: L;
  check: L;
}

export const FOURWD_CODES: FlashCode[] = [
  { flashes: l("1", "1"), fault: l("Обрыв или к.з. в цепи датчика оборотов переднего колеса", "Open or short in the front wheel speed sensor circuit"), check: l("Цепь датчика оборотов переднего колеса", "Front wheel speed sensor circuit") },
  { flashes: l("2", "2"), fault: l("Обрыв или к.з. в цепи датчика оборотов заднего колеса", "Open or short in the rear wheel speed sensor circuit"), check: l("Цепь датчика оборотов заднего колеса (датчик скорости 1 АКП)", "Rear wheel speed sensor circuit (A/T vehicle speed sensor 1)") },
  { flashes: l("3", "3"), fault: l("Обрыв или к.з. в цепи соленоида сцепления", "Open or short in the clutch solenoid circuit"), check: l("Цепь соленоида сцепления", "Clutch solenoid circuit") },
  { flashes: l("4", "4"), fault: l("К.з. в цепи выключателя 2WD или соленоида переключения 2-4WD", "Short in the 2WD switch or 2-4WD shift solenoid circuit"), check: l("Цепь соленоида 2-4WD или выключателя режима 4WD", "2-4WD solenoid or 4WD mode switch circuit") },
  { flashes: l("5", "5"), fault: l("Обрыв или к.з. в цепи реле электродвигателя", "Open or short in the motor relay circuit"), check: l("Цепь реле электродвигателя", "Motor relay circuit") },
  { flashes: l("8", "8"), fault: l("Питание датчика дросселя или педали; возможна неисправность блока АКП", "Throttle or pedal sensor supply; the A/T control unit may be faulty"), check: l("Цепь датчика дросселя или педали", "Throttle or pedal sensor circuit") },
  { flashes: l("9", "9"), fault: l("Обрыв в цепи датчика температуры масла", "Open in the fluid temperature sensor circuit"), check: l("Цепь датчика температуры масла", "Fluid temperature sensor circuit") },
  { flashes: l("11", "11"), fault: l("Обрыв или к.з. в цепи гидровыключателя рабочего давления или соленоида 2-4WD", "Open or short in the working pressure switch or 2-4WD solenoid circuit"), check: l("Цепь гидровыключателя рабочего давления или соленоида 2-4WD", "Working pressure switch or 2-4WD solenoid circuit") },
  { flashes: l("12", "12"), fault: l("Обрыв или к.з. в цепи выключателя давления в линии", "Open or short in the line pressure switch circuit"), check: l("Цепь выключателя давления в линии", "Line pressure switch circuit") },
  { flashes: l("13", "13"), fault: l("Обрыв или к.з. в цепи датчика оборотов двигателя", "Open or short in the engine speed sensor circuit"), check: l("Цепь датчика оборотов двигателя", "Engine speed sensor circuit") },
  { flashes: l("14", "14"), fault: l("Обрыв или к.з. в цепи датчика дросселя или педали", "Open or short in the throttle or pedal sensor circuit"), check: l("Цепь датчика дросселя или педали", "Throttle or pedal sensor circuit") },
  { flashes: l("15", "15"), fault: l("Неисправность питания блока управления АКП", "A/T control unit power supply fault"), check: l("Цепь питания блока АКП", "A/T control unit power circuit") },
  { flashes: l("16", "16"), fault: l("К.з. в цепи выключателя режима 4WD", "Short in the 4WD mode switch circuit"), check: l("Цепь выключателя режима 4WD", "4WD mode switch circuit") },
  { flashes: l("17", "17"), fault: l("К.з. в цепи рабочего сигнала ABS", "Short in the ABS operation signal circuit"), check: l("Цепь рабочего сигнала ABS", "ABS operation signal circuit") },
  { flashes: l("ровно, раз в 2,5 с", "steady, every 2.5 s"), fault: l("Неисправностей, которые находит самодиагностика, нет", "No faults that self-diagnosis can find"), check: l("—", "—") },
  { flashes: l("часто, раз в 0,25 с", "fast, every 0.25 s"), fault: l("Потеряно резервное питание памяти: аккумулятор снимали надолго или он ослаб", "Memory backup power lost: the battery was disconnected for long or is weak"), check: l("Цепь индикации при стирании данных", "Indication circuit during data erase") },
  { flashes: l("не мигает", "no flashing"), fault: l("Обрыв или к.з. в цепи переключателя диапазонов АКП или выключателя режима 4WD", "Open or short in the A/T range switch or 4WD mode switch circuit"), check: l("Цепь переключателя диапазонов АКП или выключателя 4WD", "A/T range switch or 4WD switch circuit") },
];

/// ABS self-diagnosis with the ABS lamp, pp. 246–247.
export const ABS_READ_STEPS: L[] = [
  l("Выясните, при каких условиях проявляется неисправность.", "Find out under which conditions the fault shows up."),
  l("Проедьте около минуты быстрее 30 км/ч.", "Drive for about a minute faster than 30 km/h."),
  l("Остановитесь, ключ — в OFF.", "Stop, key to OFF."),
  l("Замкните на массу контакт 4 диагностического разъёма (того же, куда подключается кабель).", "Ground pin 4 of the diagnostic connector (the one the cable plugs into)."),
  l("Ключ — в ON. Не нажимайте тормоз и не заводите двигатель — иначе самодиагностика не запустится.", "Key to ON. Do not press the brake or start the engine, or self-diagnosis will not start."),
  l("Через 3–4 с лампа ABS начнёт мигать: сначала стартовый код 12, затем до трёх кодов, последний — первым.", "After 3–4 s the ABS lamp starts flashing: first start code 12, then up to three codes, the latest first."),
];

export const ABS_READ_NOTES: L[] = [
  l("Код читается двумя группами миганий: сначала десятки, потом единицы.", "A code is read as two groups of flashes: tens, then units."),
  l("Если неисправностей нет, по кругу повторяется только код 12.", "With no faults, only code 12 repeats."),
  l("Индикация прекращается через 5 минут; ключ OFF → ON запускает её снова.", "The display stops after 5 minutes; key OFF → ON starts it again."),
  l("Пример из мануала: код 25 — обрыв проводки датчика переднего левого колеса.", "Example from the manual: code 25 — open wiring of the front left wheel sensor."),
];

export const ABS_CLEAR_STEPS: L[] = [
  l("Заведите двигатель, проедьте около минуты быстрее 30 км/ч; убедитесь, что других неисправностей нет.", "Start the engine and drive for about a minute faster than 30 km/h; make sure there are no other faults."),
  l("Остановитесь, ключ — в OFF.", "Stop, key to OFF."),
  l("Замкните контакт 4 на массу, ключ — в ON (тормоз не нажимать, двигатель не заводить).", "Ground pin 4, key to ON (no brake, engine not started)."),
  l("Когда лампа ABS начнёт мигать (через 3–4 с), снимите перемычку — начнётся режим стирания.", "When the ABS lamp starts flashing (after 3–4 s), remove the jumper — clearing mode starts."),
  l("В течение 12,5 с замкните контакт 4 на массу не меньше трёх раз подряд, каждый раз не короче 1 с.", "Within 12.5 s, ground pin 4 at least three times in a row, each time for at least 1 s."),
  l("После последнего размыкания память стирается, лампа ABS гаснет. Ключ — в OFF.", "After the last release the memory is cleared and the ABS lamp goes out. Key to OFF."),
  l("Снова запустите самодиагностику и убедитесь, что остался только код 12; затем проедьте минуту быстрее 30 км/ч — лампа ABS не должна загореться.", "Run self-diagnosis again and check that only code 12 is left; then drive a minute faster than 30 km/h — the ABS lamp must not come on."),
];
