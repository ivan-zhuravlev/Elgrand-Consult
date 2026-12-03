// Fault code tables for the reference page beyond the VG33E list in i18n.ts.
// QD32ETi and ZD30DDTi: Nissan factory manuals for the E50 (Japanese scans, see the notes below).
// ABS comes from a table sent in (2026-11-30); only codes 12 and 25 are also named in the manual's
// procedure (pp. 246–247).

import { l, type L } from "./manual";

export interface RefCode {
  code: string;
  name: L;
  when?: L;
  /// "on" lit, "blink" flashing, "off" no lamp.
  lamp?: "on" | "blink" | "off";
  where?: L;
  /// Not re-checked until the key has been off (QD32ETi codes in brackets).
  latched?: boolean;
  /// The ECU runs a fail-safe / backup mode for this fault (ZD30DDTi table).
  failsafe?: boolean;
  /// VQ35DE: after how many trips the code is stored and the lamp lit ("1", "2", "1/2").
  trip?: string;
}

const OPEN_SHORT = l("Обрыв, к.з. или неисправность цепи сигнала датчика", "Open, short or fault in the sensor signal circuit");
const SENSOR_WIRING = l("Датчик, жгут", "Sensor, wiring");
const ECU = l("Блок ECCS", "ECCS unit");
const CU_FUSE = l("Предохранитель питания блока (силовой), жгут", "ECU power fuse, wiring");

/// QD32ETi, from the Nissan factory manual for the E50 (Japanese, «E50-QD32ETi1.pdf», PDF pp. 8–9
/// and 11). `latched`: shown in brackets in the manual — once set, it is not re-checked until the
/// key has been off for 4 s or more.
export const QD32ETI_CODES: RefCode[] = [
  { code: "11", name: l("Датчик оборотов (на ТНВД)", "Engine speed sensor (on the pump)"), when: l("Неисправность датчика, обрыв или к.з. жгута", "Sensor fault, open or short in the wiring"), lamp: "blink", where: SENSOR_WIRING },
  { code: "12", name: l("Расходомер воздуха", "Air flow meter"), when: l("Обрыв нити; обрыв или к.з. питания, массы или сигнала", "Hot wire broken; open or short in supply, ground or signal"), lamp: "off", where: l("Расходомер, жгут", "Air flow meter, wiring") },
  { code: "13", name: l("Датчик температуры ОЖ", "Coolant temperature sensor"), when: OPEN_SHORT, lamp: "blink", where: SENSOR_WIRING },
  { code: "14", name: l("Датчик скорости автомобиля", "Vehicle speed sensor"), when: l("Обрыв или к.з. цепи сигнала", "Open or short in the signal circuit"), lamp: "off", where: SENSOR_WIRING },
  { code: "15", latched: true, name: l("Датчик положения управляющей муфты", "Control sleeve position sensor"), when: l("Обрыв или к.з. цепи сигнала, иное недопустимое значение", "Open or short in the signal circuit, or another invalid value"), lamp: "blink", where: SENSOR_WIRING },
  { code: "16", name: l("Блок управления 10 (датчик атмосферного давления)", "ECU 10 (barometric sensor)"), when: l("Обрыв, к.з. или неисправность цепи датчика. Тестер Consult показывает код с программной картой JJ953 и новее", "Open, short or fault in the sensor circuit. The Consult tester shows it with program card JJ953 or later"), lamp: "off", where: ECU },
  { code: "17", name: l("Корректирующий резистор ТНВД", "Injection pump correction resistor"), when: l("Обрыв или к.з. цепи", "Open or short circuit"), lamp: "off", where: l("Резистор, жгут", "Resistor, wiring") },
  { code: "18", latched: true, name: l("Обратная связь по цикловой подаче 2", "Fuel quantity feedback 2"), when: l("Неисправность контура обратной связи", "Feedback loop fault"), lamp: "blink", where: l("ТНВД, блок ECCS, предохранитель питания блока, жгут электронного регулятора и датчика положения муфты", "Injection pump, ECCS unit, ECU power fuse, governor and sleeve sensor wiring") },
  { code: "21", name: l("Обратная связь по моменту впрыска", "Injection timing feedback"), when: l("Неисправность контура обратной связи", "Feedback loop fault"), lamp: "off", where: l("Форсунка с датчиком подъёма иглы, жгут, клапан управления моментом, датчик оборотов (сторона ВМТ)", "Needle lift sensor nozzle, wiring, timing control valve, speed sensor (TDC side)") },
  { code: "22", latched: true, name: l("Обратная связь по цикловой подаче", "Fuel quantity feedback"), when: l("Неисправность контура обратной связи", "Feedback loop fault"), lamp: "blink", where: l("Предохранитель питания блока, жгут электронного регулятора и датчика положения муфты, ТНВД, блок ECCS", "ECU power fuse, governor and sleeve sensor wiring, injection pump, ECCS unit") },
  { code: "23", name: l("Выключатель педали акселератора", "Accelerator pedal switch"), when: l("Долго замкнут (проводимость)", "Closed (conducting) for a long time"), lamp: "blink", where: l("Выключатель, жгут", "Switch, wiring") },
  { code: "25", latched: true, name: l("Перегрузка по току электронного регулятора", "Electric governor overcurrent"), when: l("К.з. жгута системы впрыска", "Short in the injection wiring"), lamp: "blink", where: l("Жгут, блок ECCS", "Wiring, ECCS unit") },
  { code: "27", latched: true, name: l("Блок управления 1", "ECU 1"), when: l("Неисправность блока", "ECU fault"), lamp: "blink", where: ECU },
  { code: "28", name: l("Перегрев", "Overheating"), when: l("ОЖ нагрелась выше нормы", "Coolant temperature abnormally high"), lamp: "blink", where: l("Система охлаждения и др.", "Cooling system etc.") },
  { code: "31", latched: true, name: l("Блок управления 2", "ECU 2"), when: l("Неисправность блока", "ECU fault"), lamp: "blink", where: ECU },
  { code: "34", name: l("Датчик подъёма иглы", "Needle lift sensor"), when: l("Обрыв или к.з. цепи сигнала", "Open or short in the signal circuit"), lamp: "off", where: l("Форсунка с датчиком подъёма иглы, жгут", "Needle lift sensor nozzle, wiring") },
  { code: "36", name: l("Клапан отсечки топлива 1", "Fuel cut solenoid 1"), when: l("К.з. или неисправность клапана", "Short or faulty valve"), lamp: "blink", where: l("Клапан, жгут", "Valve, wiring") },
  { code: "37", name: l("Клапан отсечки топлива 2 (перегрузка по току)", "Fuel cut solenoid 2 (overcurrent)"), when: l("К.з. жгута клапана", "Short in the valve wiring"), lamp: "blink", where: CU_FUSE },
  { code: "38", name: l("Блок управления 3 (управление клапаном отсечки)", "ECU 3 (fuel cut valve drive)"), when: l("Обрыв или неисправность цепи клапана", "Open or fault in the valve circuit"), lamp: "blink", where: CU_FUSE },
  { code: "42", name: l("Датчик температуры топлива", "Fuel temperature sensor"), when: OPEN_SHORT, lamp: "off", where: SENSOR_WIRING },
  { code: "43", name: l("Датчик акселератора", "Accelerator position sensor"), when: OPEN_SHORT, lamp: "blink", where: l("Датчик акселератора, выключатели ХХ и полного открытия, выключатель педали, жгут", "Accelerator sensor, idle and full switches, pedal switch, wiring") },
  { code: "47", name: l("Датчик оборотов (сторона ВМТ)", "Engine speed sensor (TDC side)"), when: l("Неисправность датчика, обрыв или к.з. жгута", "Sensor fault, open or short in the wiring"), lamp: "blink", where: SENSOR_WIRING },
  { code: "48", name: l("Блок управления 4 (обработка оборотов)", "ECU 4 (revolution unit)"), when: l("К.з. выключателя педали, неисправность датчика оборотов или блока ECCS", "Pedal switch short, speed sensor or ECCS unit fault"), lamp: "blink", where: l("Выключатель педали, жгут, блок ECCS, датчик оборотов (на ТНВД)", "Pedal switch, wiring, ECCS unit, speed sensor (on the pump)") },
  { code: "54", name: l("Линия связи с АКП", "A/T communication line"), when: l("Неисправность линии связи", "Communication line fault"), lamp: "off", where: l("Жгут связи с АКП", "A/T communication wiring") },
  { code: "55", name: l("Неисправностей нет", "No faults") },
];

/// ZD30DDTi, from the Nissan factory manual for the E50 (Japanese, «E50-ZD30DDTi.pdf», pp. EC-39–41).
/// Four-digit codes: the CHECK lamp flashes the first two digits long (0.6 s), the last two short (0.3 s).
export const ZD30DDTI_CODES: RefCode[] = [
  { code: "0103", name: l("Датчик температуры ОЖ", "Coolant temperature sensor"), when: OPEN_SHORT, lamp: "blink", failsafe: true },
  { code: "0104", name: l("Датчик скорости автомобиля", "Vehicle speed sensor"), when: l("Обрыв или к.з. цепи сигнала", "Open or short in the signal circuit"), lamp: "blink", failsafe: true },
  { code: "0203", name: l("Выключатель педали акселератора", "Accelerator pedal switch"), when: l("Долго замкнут (к.з. на массу)", "Closed for a long time (short to ground)"), lamp: "blink", failsafe: false },
  { code: "0208", name: l("Перегрев", "Overheating"), when: l("ОЖ нагрелась выше нормы", "Coolant temperature abnormally high"), lamp: "blink", failsafe: true },
  { code: "0301", name: l("Блок ECCS (основной процессор)", "ECCS unit (main CPU)"), when: l("Неисправность блока", "ECU fault"), lamp: "blink", failsafe: false },
  { code: "0401", name: l("Датчик температуры впускного воздуха", "Intake air temperature sensor"), when: OPEN_SHORT, lamp: "blink", failsafe: true },
  { code: "0402", name: l("ТНВД: датчик температуры топлива", "Injection pump: fuel temperature sensor"), when: OPEN_SHORT, lamp: "blink", failsafe: false },
  { code: "0403", name: l("Датчик акселератора", "Accelerator position sensor"), when: OPEN_SHORT, lamp: "blink", failsafe: true },
  { code: "0406", name: l("Впускной воздух", "Intake air"), when: l("Выход датчика наддува долго слишком высокий", "Boost sensor output high for a long time"), lamp: "off", failsafe: true },
  { code: "0407", name: l("Датчик ВМТ", "TDC sensor"), when: l("Неисправность датчика, обрыв или к.з. жгута", "Sensor fault, open or short in the wiring"), lamp: "blink", failsafe: true },
  { code: "0502", name: l("Напряжение питания", "Supply voltage"), when: l("На блок ECCS приходит высокое напряжение, на ТНВД — высокое или низкое", "High voltage at the ECCS unit, high or low at the injection pump"), lamp: "off", failsafe: false },
  { code: "0504", name: l("Линия связи с АКП", "A/T communication line"), when: l("Неисправность линии связи", "Communication line fault"), lamp: "off", failsafe: false },
  { code: "0505", name: l("Неисправностей нет", "No faults") },
  { code: "0701", name: l("ТНВД: датчик положения кулачка", "Injection pump: cam position sensor"), when: l("Неисправность датчика, обрыв или к.з. жгута", "Sensor fault, open or short in the wiring"), lamp: "blink", failsafe: true },
  { code: "0702", name: l("ТНВД: импульсы ВМТ", "Injection pump: TDC pulses"), when: l("Блок ТНВД не распознаёт импульсы датчика ВМТ", "The pump unit does not recognise the TDC sensor pulses"), lamp: "blink", failsafe: true },
  { code: "0703", name: l("ТНВД: линия связи", "Injection pump: communication line"), when: l("Ошибка связи между блоком ECCS и блоком ТНВД", "Communication fault between the ECCS unit and the pump unit"), lamp: "blink", failsafe: true },
  { code: "0704", name: l("ТНВД: цепь управления перепускным клапаном", "Injection pump: spill valve drive circuit"), when: l("Неисправность цепи управления клапаном", "Valve drive circuit fault"), lamp: "blink", failsafe: true },
  { code: "0705", name: l("ТНВД: самодиагностика блока", "Injection pump: unit self-test"), when: l("Блок ТНВД сам обнаружил неисправность", "The pump unit found a fault itself"), lamp: "blink", failsafe: true },
  { code: "0706", name: l("ТНВД: перепускной клапан", "Injection pump: spill valve"), when: l("Неисправность самого клапана", "Fault in the valve itself"), lamp: "blink", failsafe: true },
  { code: "0707", name: l("ТНВД: обратная связь по моменту впрыска", "Injection pump: injection timing feedback"), when: l("Неисправность контура обратной связи", "Feedback loop fault"), lamp: "blink", failsafe: true },
  { code: "0802", name: l("Блок ECCS: датчик атмосферного давления (в блоке)", "ECCS unit: barometric sensor (built in)"), when: l("Обрыв или к.з.", "Open or short"), lamp: "blink", failsafe: true },
  { code: "0804", name: l("Блок ECCS: опорное напряжение 2,5 В", "ECCS unit: 2.5 V reference"), when: l("Неисправность опорного напряжения в блоке", "Reference voltage fault inside the unit"), lamp: "off", failsafe: false },
  { code: "0807", name: l("Блок ECCS: сигнал стоп-сигнала", "ECCS unit: brake light signal"), when: l("Обрыв или к.з. сигнала выключателя стоп-сигнала", "Open or short in the brake light switch signal"), lamp: "blink", failsafe: false },
  { code: "0902", name: l("Реле ECCS", "ECCS relay"), when: l("Реле не срабатывает как надо", "The relay does not work properly"), lamp: "blink", failsafe: false },
  { code: "0903", name: l("Реле ECCS, сигнал замка зажигания", "ECCS relay, ignition switch signal"), when: l("К.з. реле ECCS или замка зажигания", "Short in the ECCS relay or ignition switch"), lamp: "off", failsafe: false },
  { code: "0905", name: l("Датчик давления наддува", "Boost pressure sensor"), when: OPEN_SHORT, lamp: "blink", failsafe: false },
  { code: "1003", name: l("Клапан EGR (шаговый двигатель)", "EGR valve (stepper motor)"), when: l("Обрыв обмотки шагового двигателя", "Open in the stepper motor winding"), lamp: "blink", failsafe: false },
  { code: "1004", name: l("Система отсечки топлива", "Fuel cut system"), when: l("Неисправность системы", "System fault"), lamp: "blink", failsafe: false },
];

const O2_OPEN = l("Прогретый, на ходу: выход датчика долго между 0,2 и 0,4 В (обрыв)", "Warm, driving: output stays between 0.2 and 0.4 V for a while (open)");
const O2_SHORT = l("Выход датчика долго 2 В и выше (к.з.)", "Output 2 V or more for a while (short)");
const O2_HEATER = l("Обрыв цепи управления подогревом", "Open in the heater control circuit");
const vqO2 = (code: string, what: [string, string], when: L): RefCode => ({ code, name: l(what[0], what[1]), when, lamp: "on", trip: "2" });

/// VQ35DE (E50 from 08.2000), from the Nissan factory manual for the E50 (Japanese, «VQ35DEsystem.pdf»,
/// pp. EC-10–11). CONSULT-II codes; B1 = right bank, B2 = left bank.
export const VQ35DE_CODES: RefCode[] = [
  { code: "P0100", name: l("Расходомер воздуха (ДМРВ)", "Mass air flow sensor"), when: l("Выход ≈4,9 В и выше (обрыв) или 1 В и ниже на работающем двигателе (к.з.); либо на работающем долго 0,92–1,08 В", "Output ≈4.9 V or more (open) or 1 V or less with the engine running (short); or 0.92–1.08 V for a while with the engine running"), lamp: "on", trip: "1" },
  { code: "P0110", name: l("Датчик температуры впускного воздуха", "Intake air temperature sensor"), when: l("Выход долго ≈4,5 В и выше (обрыв) или ниже 0,04 В (к.з.)", "Output ≈4.5 V or more (open) or below 0.04 V (short) for a while"), lamp: "on", trip: "2" },
  { code: "P0115", name: l("Датчик температуры ОЖ", "Coolant temperature sensor"), when: l("Выход долго ≈4,8 В и выше (обрыв) или ниже 0,04 В (к.з.)", "Output ≈4.8 V or more (open) or below 0.04 V (short) for a while"), lamp: "on", trip: "2" },
  { code: "P0120", name: l("Датчик дроссельной заслонки", "Throttle position sensor"), when: l("Не нейтраль, скорость от 4 км/ч: выход долго ≈4,8 В и выше (обрыв) или 0,06 В и ниже (к.з.)", "Not in neutral, 4 km/h or more: output ≈4.8 V or more (open) or 0.06 V or less (short) for a while"), lamp: "on", trip: "1" },
  vqO2("P0130", ["Передний датчик кислорода B1 (правый ряд), обрыв", "Front O2 sensor B1 (right bank), open"], O2_OPEN),
  vqO2("P0134", ["Передний датчик кислорода B1, к.з.", "Front O2 sensor B1, short"], O2_SHORT),
  vqO2("P0135", ["Подогрев переднего датчика кислорода B1", "Front O2 sensor heater B1"], O2_HEATER),
  vqO2("P0136", ["Задний датчик кислорода B1, обрыв", "Rear O2 sensor B1, open"], O2_OPEN),
  vqO2("P0140", ["Задний датчик кислорода B1, к.з.", "Rear O2 sensor B1, short"], O2_SHORT),
  vqO2("P0141", ["Подогрев заднего датчика кислорода B1", "Rear O2 sensor heater B1"], O2_HEATER),
  vqO2("P0150", ["Передний датчик кислорода B2 (левый ряд), обрыв", "Front O2 sensor B2 (left bank), open"], O2_OPEN),
  vqO2("P0154", ["Передний датчик кислорода B2, к.з.", "Front O2 sensor B2, short"], O2_SHORT),
  vqO2("P0155", ["Подогрев переднего датчика кислорода B2", "Front O2 sensor heater B2"], O2_HEATER),
  vqO2("P0156", ["Задний датчик кислорода B2, обрыв", "Rear O2 sensor B2, open"], O2_OPEN),
  vqO2("P0160", ["Задний датчик кислорода B2, к.з.", "Rear O2 sensor B2, short"], O2_SHORT),
  vqO2("P0161", ["Подогрев заднего датчика кислорода B2", "Rear O2 sensor heater B2"], O2_HEATER),
  { code: "P0171", name: l("Смесь слишком бедная", "Mixture too lean"), when: l("Прогретый: смесь сильно обеднена, выход датчика кислорода долго ниже 0,2 В", "Warm: mixture far too lean, O2 sensor output below 0.2 V for a while"), lamp: "on", trip: "2" },
  { code: "P0172", name: l("Смесь слишком богатая", "Mixture too rich"), when: l("Прогретый: смесь сильно обогащена, выход датчика кислорода долго 0,6–1 В", "Warm: mixture far too rich, O2 sensor output 0.6–1 V for a while"), lamp: "on", trip: "2" },
  { code: "P0325", name: l("Датчик детонации", "Knock sensor"), when: l("Обрыв или к.з. цепи сигнала", "Open or short in the signal circuit"), lamp: "off", trip: "1" },
  { code: "P0335", name: l("Датчик POS (положение коленвала, 1°)", "POS sensor (crank position, 1°)"), when: l("При пуске или работе (сигналы REF и PHASE есть) сигнала POS долго нет", "Cranking or running (REF and PHASE present): no POS signal for a while"), lamp: "on", trip: "2" },
  { code: "P0340", name: l("Датчик PHASE (положение распредвала)", "PHASE sensor (cam position)"), when: l("При пуске или работе (сигналы REF и POS есть) сигнала PHASE долго нет", "Cranking or running (REF and POS present): no PHASE signal for a while"), lamp: "on", trip: "2" },
  { code: "P0500", name: l("Датчик скорости автомобиля", "Vehicle speed sensor"), when: l("Прогретый, на ходу: сигнала скорости долго нет", "Warm, driving: no speed signal for a while"), lamp: "on", trip: "2" },
  { code: "P0600", name: l("Связь двигатель / АКП (мультиплекс)", "Engine / A/T multiplex line"), when: l("Обрыв, к.з. или другая неисправность линии связи блоков", "Open, short or other fault in the line between the units"), lamp: "off", trip: "1" },
  { code: "P0605", name: l("Блок ECCS", "ECCS unit"), when: l("Неисправность процессора или схем блока", "CPU or circuit fault in the unit"), lamp: "on", trip: "1/2" },
  { code: "P1110", name: l("Управление CVTC B1 (правый ряд)", "CVTC control B1 (right bank)"), when: l("Разница между заданным и фактическим углом больше допустимой", "Difference between target and actual angle above the limit"), lamp: "on", trip: "2" },
  { code: "P1111", name: l("Клапан CVTC B1, обрыв", "CVTC valve B1, open"), when: l("Обрыв цепи управления клапаном", "Open in the valve control circuit"), lamp: "on", trip: "2" },
  { code: "P1135", name: l("Управление CVTC B2 (левый ряд)", "CVTC control B2 (left bank)"), when: l("Разница между заданным и фактическим углом больше допустимой", "Difference between target and actual angle above the limit"), lamp: "on", trip: "2" },
  { code: "P1136", name: l("Клапан CVTC B2, обрыв", "CVTC valve B2, open"), when: l("Обрыв цепи управления клапаном", "Open in the valve control circuit"), lamp: "on", trip: "2" },
  { code: "P1140", name: l("Датчик CVTC B1 (положение распредвала)", "CVTC sensor B1 (cam position)"), when: l("Обрыв или к.з. — сигнал неправильный", "Open or short — invalid signal"), lamp: "on", trip: "2" },
  { code: "P1145", name: l("Датчик CVTC B2 (положение распредвала)", "CVTC sensor B2 (cam position)"), when: l("Обрыв или к.з. — сигнал неправильный", "Open or short — invalid signal"), lamp: "on", trip: "2" },
  { code: "P1217", name: l("Перегрев", "Overheating"), when: l("Выход датчика ОЖ долго ≈0,35 В и ниже (при исправном датчике)", "Coolant sensor output ≈0.35 V or less for a while (sensor itself OK)"), lamp: "on", trip: "1" },
  { code: "P1320", name: l("Сигнал зажигания (первичная цепь)", "Ignition signal (primary)"), when: l("На работающем двигателе сигнал зажигания пропадает несколько раз подряд", "Engine running: the ignition signal is missing several times in a row"), lamp: "on", trip: "2" },
  { code: "P1335", name: l("Датчик REF (коленвал)", "REF sensor (crankshaft)"), when: l("При пуске или работе (сигналы POS и PHASE есть) сигнала REF долго нет", "Cranking or running (POS and PHASE present): no REF signal for a while"), lamp: "on", trip: "2" },
];

export const VQ35DE_NOTES: L[] = [
  l("«Поездка» (trip) — от включения зажигания с работающим двигателем до выключения. «1»: код и лампа сразу. «2»: в первой поездке код запоминается как предварительный (время «1t»), лампа загорается, если неисправность повторится во второй.", "A trip is from key on with the engine running to key off. 1: code and lamp at once. 2: on the first trip the code is kept as pending (time 1t); the lamp lights if the fault comes back on the second trip."),
  l("B1 — правый ряд цилиндров, B2 — левый.", "B1 is the right bank, B2 the left."),
  l("Лампа гаснет: после датчика скорости — когда неисправность устранена и машина проехала от 4 км/ч; после остальных — после устранения, выключения зажигания и стирания кодов.", "Lamp goes out: for the speed sensor — once fixed and the car has driven at 4 km/h or more; for the rest — once fixed, after key off and clearing the codes."),
  l("Неисправность в другой системе (например, АКП) может давать код и здесь — проверяйте и её самодиагностику.", "A fault in another system (the A/T, say) can set a code here too — check its self-diagnosis as well."),
];

export const QD32ETI_NOTES: L[] = [
  l("Коды в скобках в руководстве (здесь — со звёздочкой): после срабатывания блок не проверяет систему заново, пока зажигание не будет выключено на 4 с и больше.", "Codes in brackets in the manual (marked * here): once set, the unit does not re-check the system until the key has been off for 4 s or more."),
  l("Лампа горит после пуска — возможно, вода в топливном фильтре: слейте её.", "Lamp stays on after starting — possibly water in the fuel filter: drain it."),
];

export const ZD30DDTI_NOTES: L[] = [
  l("Коды четырёхзначные: лампа CHECK мигает первыми двумя цифрами длинно (0,6 с), последними двумя — коротко (0,3 с). «0505» — неисправностей нет.", "Four-digit codes: the CHECK lamp flashes the first two digits long (0.6 s), the last two short (0.3 s). 0505 means no faults."),
  l("Лампа горит после пуска — возможно, вода в топливном фильтре: слейте её.", "Lamp stays on after starting — possibly water in the fuel filter: drain it."),
  l("После устранения перегрева лампа гаснет только после стирания результатов самодиагностики (зажигание выключить, затем стереть).", "After an overheat, the lamp goes out only once the self-diagnosis results are cleared (key off, then clear)."),
];

export const ABS_CODES: RefCode[] = [
  { code: "12", name: l("Неисправностей нет", "No faults") },
  { code: "18", name: l("Ротор датчика", "Sensor rotor") },
  { code: "21", name: l("Передний правый датчик скорости — обрыв", "Front right wheel sensor — open") },
  { code: "22", name: l("Передний правый датчик скорости — к.з.", "Front right wheel sensor — short") },
  { code: "25", name: l("Передний левый датчик скорости — обрыв", "Front left wheel sensor — open") },
  { code: "26", name: l("Передний левый датчик скорости — к.з.", "Front left wheel sensor — short") },
  { code: "31", name: l("Задний правый датчик скорости — обрыв", "Rear right wheel sensor — open") },
  { code: "32", name: l("Задний правый датчик скорости — к.з.", "Rear right wheel sensor — short") },
  { code: "35", name: l("Задний левый датчик скорости — обрыв", "Rear left wheel sensor — open") },
  { code: "36", name: l("Задний левый датчик скорости — к.з.", "Rear left wheel sensor — short") },
  { code: "41", name: l("Соленоид модулятора, переднее правое колесо", "Modulator solenoid, front right") },
  { code: "42", name: l("Соленоид модулятора, переднее правое колесо", "Modulator solenoid, front right") },
  { code: "45", name: l("Выпускной клапан, переднее левое колесо", "Outlet valve, front left") },
  { code: "46", name: l("Впускной клапан, переднее левое колесо", "Inlet valve, front left") },
  { code: "51", name: l("Выпускной клапан, заднее правое колесо", "Outlet valve, rear right") },
  { code: "52", name: l("Впускной клапан, заднее правое колесо", "Inlet valve, rear right") },
  { code: "55", name: l("Выпускной клапан, заднее левое колесо", "Outlet valve, rear left") },
  { code: "56", name: l("Впускной клапан, заднее левое колесо", "Inlet valve, rear left") },
  { code: "57", name: l("Напряжение питания ниже 10,5 В", "Supply voltage below 10.5 V") },
  { code: "61", name: l("Гидравлическое реле", "Hydraulic relay") },
  { code: "63", name: l("Основное реле ABS", "ABS main relay") },
  { code: "71", name: l("Блок управления ABS", "ABS control unit") },
];

export const ABS_NOTES: L[] = [
  l("Прежде чем менять датчик, проверьте проводку и контакты.", "Before replacing a sensor, check the wiring and contacts."),
  l("Не все коды используются на всех моделях.", "Not all codes are used on all models."),
  l(
    "Мануал E50 подтверждает код 12 («неисправностей нет») и 25 («обрыв датчика переднего левого колеса»); остальные коды — по присланной таблице, с мануалом не сверены. Как читать и стирать коды — ниже, в разделе ABS.",
    "The E50 manual confirms code 12 (\"no faults\") and 25 (\"front left wheel sensor open\"); the other codes come from the table sent and are not checked against the manual. How to read and clear the codes is below, in the ABS section.",
  ),
];

/// 16-pin Nissan diagnostic connector (material sent by Ivan). The 1999 E50 has the 14-pin one.
export const DLC16: { pin: string; name: L }[] = [
  { pin: "1", name: l("CHK — самодиагностика: замкнуть на 8 на 2 с", "CHK — self-diagnosis: bridge to 8 for 2 s") },
  { pin: "2", name: l("J1850 шина +", "J1850 bus +") },
  { pin: "4, 5", name: l("Масса", "Ground") },
  { pin: "6", name: l("CAN-High (J2284)", "CAN-High (J2284)") },
  { pin: "7", name: l("K-Line (ISO 9141-2 / 14230-4)", "K-Line (ISO 9141-2 / 14230-4)") },
  { pin: "8", name: l("IGN — +12 В при включённом зажигании", "IGN — +12 V with the ignition on") },
  { pin: "9", name: l("Диагностика ABS: замыкание на массу", "ABS diagnosis: short to ground") },
  { pin: "10", name: l("J1850 шина −", "J1850 bus −") },
  { pin: "11", name: l("DI — регулировка (назначение не уточнено)", "DI — adjustment (purpose not confirmed)") },
  { pin: "12", name: l("TX — Consult-1", "TX — Consult-1") },
  { pin: "13", name: l("RX — Consult-1", "RX — Consult-1") },
  { pin: "14", name: l("CAN-Low (J2284)", "CAN-Low (J2284)") },
  { pin: "15", name: l("L-Line (ISO 9141-2 / 14230-4)", "L-Line (ISO 9141-2 / 14230-4)") },
  { pin: "16", name: l("+12 В аккумулятор", "+12 V battery") },
];
