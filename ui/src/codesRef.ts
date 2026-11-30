// Fault code tables for the reference page beyond the VG33E list in i18n.ts.
// QD32ETi and ABS come from tables Ivan sent (2026-11-30); not yet checked against the manual pages.

import type { L } from "./manual";

const l = (ru: string, en: string): L => ({ ru, en });

export interface RefCode {
  code: string;
  name: L;
  when?: L;
  /// "on" lit, "blink" flashing, "off" no lamp.
  lamp?: "on" | "blink" | "off";
  where?: L;
}

const OPEN_SHORT = l("Обрыв или к.з. цепи сигнала датчика, неисправность датчика", "Open or short in the sensor signal circuit, or a faulty sensor");

export const QD32ETI_CODES: RefCode[] = [
  { code: "11", name: l("Датчик оборотов двигателя (сторона ТНВД)", "Engine speed sensor (pump side)"), when: l("Неисправность датчика, обрыв или к.з. проводки", "Faulty sensor, open or short wiring"), lamp: "blink", where: l("Датчик и его проводка (сторона ТНВД)", "Sensor and wiring (pump side)") },
  { code: "12", name: l("Датчик массового расхода воздуха", "Mass air flow sensor"), when: l("Обрыв нити; обрыв или к.з. питания, массы или сигнала", "Broken hot wire; open or short in supply, ground or signal"), lamp: "off", where: l("Датчик и его проводка", "Sensor and wiring") },
  { code: "13", name: l("Датчик температуры ОЖ", "Coolant temperature sensor"), when: OPEN_SHORT, lamp: "blink", where: l("Датчик и его проводка", "Sensor and wiring") },
  { code: "14", name: l("Датчик скорости автомобиля", "Vehicle speed sensor"), when: l("Обрыв или к.з. цепи сигнала", "Open or short in the signal circuit"), lamp: "off", where: l("Датчик и его проводка", "Sensor and wiring") },
  { code: "15", name: l("Датчик положения управляющей муфты", "Control sleeve position sensor"), when: l("Цепь сигнала датчика", "Sensor signal circuit"), lamp: "blink", where: l("Датчик и его проводка", "Sensor and wiring") },
  { code: "17", name: l("Проверочный резистор ТНВД", "Pump calibration resistor"), when: l("Обрыв или к.з. цепи", "Open or short circuit"), lamp: "off", where: l("Резистор и его проводка", "Resistor and wiring") },
  { code: "18", name: l("Контур №2 обратной связи по цикловой подаче", "Fuel quantity feedback loop no. 2"), when: l("Неисправность контура обратной связи", "Feedback loop fault"), lamp: "blink", where: l("ТНВД, блок ECCS, предохранитель питания блока, проводка регулятора и датчика муфты", "Pump, ECCS unit, ECU supply fuse, regulator and sleeve sensor wiring") },
  { code: "21", name: l("Обратная связь по моменту впрыска", "Injection timing feedback"), when: l("Неисправность контура обратной связи", "Feedback loop fault"), lamp: "off", where: l("Форсунка с датчиком подъёма иглы, проводка, клапан момента впрыска, датчик оборотов (сторона ВМТ)", "Needle lift injector, wiring, timing control valve, engine speed sensor (TDC side)") },
  { code: "22", name: l("Контур обратной связи по цикловой подаче", "Fuel quantity feedback loop"), when: l("Неисправность контура обратной связи", "Feedback loop fault"), lamp: "blink", where: l("Предохранитель питания блока, проводка регулятора и датчика муфты, ТНВД, блок ECCS", "ECU supply fuse, regulator and sleeve sensor wiring, pump, ECCS unit") },
  { code: "23", name: l("Выключатель педали акселератора", "Accelerator pedal switch"), when: l("Постоянное замыкание (проводимость)", "Permanently closed (conducting)"), lamp: "blink", where: l("Выключатель и его проводка", "Switch and wiring") },
  { code: "25", name: l("Чрезмерный ток электрического регулятора", "Electric governor overcurrent"), when: l("К.з. проводки ТНВД", "Short in the pump wiring"), lamp: "blink", where: l("Блок ECCS и его проводка", "ECCS unit and wiring") },
  { code: "27", name: l("Блок управления №1", "ECU no. 1"), when: l("Неисправность блока управления", "ECU fault"), lamp: "on", where: l("Блок ECCS", "ECCS unit") },
  { code: "28", name: l("Перегрев двигателя", "Engine overheating"), when: l("Чрезмерная температура ОЖ", "Excessive coolant temperature"), lamp: "blink", where: l("Система охлаждения", "Cooling system") },
  { code: "31", name: l("Блок управления №2", "ECU no. 2"), when: l("Неисправность блока управления", "ECU fault"), lamp: "blink", where: l("Блок ECCS", "ECCS unit") },
  { code: "34", name: l("Датчик подъёма иглы", "Needle lift sensor"), when: OPEN_SHORT, lamp: "off", where: l("Форсунка с датчиком подъёма иглы, проводка", "Needle lift injector, wiring") },
  { code: "36", name: l("Электроклапан №1 отсечки топлива", "Fuel cut solenoid no. 1"), when: l("К.з. или неисправность клапана", "Short or faulty valve"), lamp: "blink", where: l("Клапан и его проводка", "Valve and wiring") },
  { code: "37", name: l("Электроклапан №2 отсечки топлива (большой ток)", "Fuel cut solenoid no. 2 (overcurrent)"), when: l("К.з. цепи клапана", "Short in the valve circuit"), lamp: "blink", where: l("Предохранитель и проводка питания блока", "ECU supply fuse and wiring") },
  { code: "38", name: l("Блок управления №3 (клапан отсечки)", "ECU no. 3 (fuel cut valve)"), when: l("Обрыв или повреждение цепи клапана", "Open or damaged valve circuit"), lamp: "blink", where: l("Предохранитель и проводка питания блока", "ECU supply fuse and wiring") },
  { code: "42", name: l("Датчик температуры топлива", "Fuel temperature sensor"), when: OPEN_SHORT, lamp: "off", where: l("Датчик и его проводка", "Sensor and wiring") },
  { code: "43", name: l("Датчик акселератора", "Accelerator position sensor"), when: OPEN_SHORT, lamp: "blink", where: l("Датчик акселератора, датчик оборотов (сторона ВМТ), проводка", "Accelerator sensor, engine speed sensor (TDC side), wiring") },
  { code: "47", name: l("Датчик оборотов (сторона ВМТ)", "Engine speed sensor (TDC side)"), when: OPEN_SHORT, lamp: "blink", where: l("Датчик и его проводка", "Sensor and wiring") },
  { code: "48", name: l("Блок управления №4 (обороты)", "ECU no. 4 (engine speed)"), when: l("К.з. выключателя педали, неисправность датчика оборотов или блока", "Pedal switch short, faulty speed sensor or ECU"), lamp: "blink", where: l("Выключатель педали, проводка, блок ECCS, датчик оборотов (сторона ТНВД)", "Pedal switch, wiring, ECCS unit, speed sensor (pump side)") },
  { code: "54", name: l("Линия связи АКП", "A/T communication line"), when: l("Повреждение линии управления АКП", "Damaged A/T control line"), lamp: "off", where: l("Проводка цепей сигналов АКП", "A/T signal wiring") },
  { code: "55", name: l("Неисправностей нет", "No faults") },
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
    "Стирание (по присланному материалу, уточнить разъём): включить зажигание, трижды за секунду замкнуть «контакт 4» на массу, выключить зажигание, затем завести двигатель и проехать. Для какого разъёма указан «контакт 4» — не сказано (в 16-контактном это сама масса).",
    "Clearing (per the material sent, connector to be confirmed): ignition on, short “pin 4” to ground three times within a second, ignition off, then start and drive. Which connector “pin 4” belongs to is not stated (on the 16-pin it is ground itself).",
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
