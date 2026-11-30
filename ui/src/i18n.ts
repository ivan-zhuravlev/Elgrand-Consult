// Interface texts in Russian and English. Param ids, units, bit meanings and error kinds
// come from the backend; everything shown to the user is translated here.

export type Lang = "ru" | "en";

const ru = {
  appSubtitle: "Диагностика Consult I",
  connectTitle: "Подключение к ЭБУ",
  connectHint: "Вставьте кабель в 14-контактный разъём Consult и включите зажигание.",
  port: "COM-порт",
  noPorts: "COM-порты не найдены. Подключите кабель и нажмите «Обновить».",
  likelyCable: "похоже на кабель Consult",
  refresh: "Обновить",
  connect: "Подключиться",
  simulator: "Симулятор",
  simulatorHint: "Запись Elgrand E50 от 30.11 — без машины",
  connecting: "Подключение…",
  stages: { init: "Инициализация ЭБУ", partNumber: "Номер ЭБУ", probe: "Проверка регистров" } as Record<string, string>,
  readOnly: "Только чтение: программа не стирает коды и не управляет исполнительными механизмами.",
  ecu: "ЭБУ",
  partNumber: "Номер",
  init: "Инициализация",
  source: "Источник",
  simulated: "Симулятор (запись)",
  disconnect: "Отключиться",
  tabs: { live: "Живые данные", codes: "Коды неисправностей" },
  start: "Старт",
  stop: "Стоп",
  framesPerSec: "кадров/с",
  dropped: "отброшено кадров",
  elapsed: "время",
  confirmed: "проверено на машине",
  unconfirmed: "формула не проверена",
  confirmedHint: "Формула сверена с измерением на машине",
  unconfirmedHint: "Формула из общей таблицы Consult, на E50 ещё не сверена",
  raw: "сырое",
  slowTitle: "Остальные параметры",
  slowHint: "обновляются раз в ~5 с",
  unknownTitle: "Неизвестные регистры E50",
  unknownHint: "ЭБУ отвечает, значение не расшифровано",
  missingTitle: "ЭБУ не отвечает на",
  waiting: "Нажмите «Старт», чтобы получать данные",
  bit: "бит",
  codesRead: "Прочитать коды",
  codesNone: "Неисправностей не записано",
  codesNotRead: "Коды ещё не прочитаны",
  startsAgo: (n: number) => (n === 0 ? "в текущем запуске" : `${n} ${plural(n, "запуск", "запуска", "запусков")} назад`),
  codeUnknown: "Нет описания для этого кода",
  codesNote: "Описания — по общему списку двузначных кодов Nissan; сверить с руководством на E50. Стирание кодов не поддерживается.",
  units: { rpm: "об/мин", V: "В", "°C": "°C", "km/h": "км/ч", ms: "мс", "%": "%", raw: "", bits: "", "°BTDC": "° до ВМТ" } as Record<string, string>,
  params: {
    rpm: "Обороты",
    rpm_ref: "Обороты (опорный сигнал)",
    maf_b1: "ДМРВ",
    maf_b2: "ДМРВ, ряд 2",
    coolant: "Охлаждающая жидкость",
    o2_b1: "Датчик O2, ряд 1",
    o2_b2: "Датчик O2, ряд 2",
    speed: "Скорость",
    battery: "Напряжение бортсети",
    tps: "Датчик дросселя",
    iat: "Воздух на впуске",
    bits_13: "Переключатели 1 (0x13)",
    inj_b1: "Впрыск, ряд 1",
    inj_b2: "Впрыск, ряд 2",
    timing: "УОЗ",
    aac: "Клапан ХХ (AAC)",
    alpha_b1: "Коррекция α, ряд 1",
    alpha_b2: "Коррекция α, ряд 2",
    learn_b1: "Самообучение α, ряд 1",
    learn_b2: "Самообучение α, ряд 2",
    bits_1e: "Переключатели 2 (0x1E)",
    bits_1f: "Переключатели 3 (0x1F)",
    bits_21: "Монитор топливоподачи (0x21)",
  } as Record<string, string>,
  register: (r: string) => `Регистр ${r}`,
  bits: {
    closed_throttle: "Дроссель закрыт",
    "park_neutral?": "P/N (предположительно)",
    "fuel_pump?": "Бензонасос (предположительно)",
    "bank2_lean?": "Ряд 2 бедный (по PLMS)",
  } as Record<string, string>,
  codes: {
    "11": "Датчик положения коленвала/распредвала",
    "12": "Датчик массового расхода воздуха (ДМРВ)",
    "13": "Датчик температуры охлаждающей жидкости",
    "14": "Датчик скорости автомобиля",
    "21": "Цепь сигнала зажигания",
    "31": "ЭБУ",
    "32": "Система рециркуляции (EGR)",
    "33": "Передний датчик кислорода",
    "34": "Датчик детонации",
    "35": "Датчик температуры EGR",
    "43": "Датчик положения дросселя",
    "45": "Негерметичность форсунки",
    "51": "Цепь форсунок",
    "54": "Связь с АКПП",
  } as Record<string, string>,
  errors: {
    port: "Не удалось открыть порт. Он занят другой программой или кабель отключён.",
    "no-answer": "ЭБУ не отвечает. Проверьте зажигание и разъём.",
    timeout: "ЭБУ перестал отвечать. Проверьте кабель.",
    echo: "Сбой обмена с ЭБУ (неверное эхо). Попробуйте подключиться снова.",
    integrity: "Ответ ЭБУ повреждён дважды подряд. Проверьте кабель.",
    io: "Ошибка порта. Кабель отключён?",
    "not-connected": "Нет подключения.",
    internal: "Внутренняя ошибка.",
  } as Record<string, string>,
  details: "Подробности",
  browserPreview: "Предпросмотр в браузере: данные ненастоящие",
};

type Dict = typeof ru;

const en: Dict = {
  appSubtitle: "Consult I diagnostics",
  connectTitle: "Connect to the ECU",
  connectHint: "Plug the cable into the 14-pin Consult socket and switch the ignition on.",
  port: "COM port",
  noPorts: "No COM ports found. Plug the cable in and press Refresh.",
  likelyCable: "looks like a Consult cable",
  refresh: "Refresh",
  connect: "Connect",
  simulator: "Simulator",
  simulatorHint: "Elgrand E50 recording of 30 Nov — no car needed",
  connecting: "Connecting…",
  stages: { init: "Initialising the ECU", partNumber: "ECU part number", probe: "Checking registers" },
  readOnly: "Read-only: the app never clears codes or drives actuators.",
  ecu: "ECU",
  partNumber: "Part number",
  init: "Init",
  source: "Source",
  simulated: "Simulator (recording)",
  disconnect: "Disconnect",
  tabs: { live: "Live data", codes: "Fault codes" },
  start: "Start",
  stop: "Stop",
  framesPerSec: "frames/s",
  dropped: "frames dropped",
  elapsed: "time",
  confirmed: "checked on the car",
  unconfirmed: "formula not checked",
  confirmedHint: "Formula checked against a measurement on the car",
  unconfirmedHint: "Formula from the generic Consult table, not yet checked on the E50",
  raw: "raw",
  slowTitle: "Other parameters",
  slowHint: "updated every ~5 s",
  unknownTitle: "Unknown E50 registers",
  unknownHint: "the ECU answers, meaning not decoded",
  missingTitle: "The ECU does not answer",
  waiting: "Press Start to receive data",
  bit: "bit",
  codesRead: "Read codes",
  codesNone: "No faults stored",
  codesNotRead: "Codes not read yet",
  startsAgo: (n: number) => (n === 0 ? "this start" : `${n} start${n === 1 ? "" : "s"} ago`),
  codeUnknown: "No description for this code",
  codesNote: "Descriptions follow the generic Nissan two-digit code list; check against the E50 service manual. Clearing codes is not supported.",
  units: { rpm: "rpm", V: "V", "°C": "°C", "km/h": "km/h", ms: "ms", "%": "%", raw: "", bits: "", "°BTDC": "° BTDC" },
  params: {
    rpm: "Engine speed",
    rpm_ref: "Engine speed (reference)",
    maf_b1: "MAF sensor",
    maf_b2: "MAF sensor, bank 2",
    coolant: "Coolant",
    o2_b1: "O2 sensor, bank 1",
    o2_b2: "O2 sensor, bank 2",
    speed: "Vehicle speed",
    battery: "Battery voltage",
    tps: "Throttle position",
    iat: "Intake air",
    bits_13: "Switches 1 (0x13)",
    inj_b1: "Injection, bank 1",
    inj_b2: "Injection, bank 2",
    timing: "Ignition timing",
    aac: "Idle air valve (AAC)",
    alpha_b1: "A/F alpha, bank 1",
    alpha_b2: "A/F alpha, bank 2",
    learn_b1: "Alpha self-learn, bank 1",
    learn_b2: "Alpha self-learn, bank 2",
    bits_1e: "Switches 2 (0x1E)",
    bits_1f: "Switches 3 (0x1F)",
    bits_21: "Fuel control monitor (0x21)",
  },
  register: (r: string) => `Register ${r}`,
  bits: {
    closed_throttle: "Throttle closed",
    "park_neutral?": "P/N (probably)",
    "fuel_pump?": "Fuel pump (probably)",
    "bank2_lean?": "Bank 2 lean (per PLMS)",
  },
  codes: {
    "11": "Crankshaft/camshaft position sensor",
    "12": "Mass air flow sensor",
    "13": "Coolant temperature sensor",
    "14": "Vehicle speed sensor",
    "21": "Ignition signal circuit",
    "31": "ECU",
    "32": "EGR function",
    "33": "Front oxygen sensor",
    "34": "Knock sensor",
    "35": "EGR temperature sensor",
    "43": "Throttle position sensor",
    "45": "Injector leak",
    "51": "Injector circuit",
    "54": "A/T communication",
  },
  errors: {
    port: "Could not open the port. Another program has it, or the cable is unplugged.",
    "no-answer": "The ECU does not answer. Check the ignition and the socket.",
    timeout: "The ECU stopped answering. Check the cable.",
    echo: "Communication glitch (wrong echo). Try connecting again.",
    integrity: "The ECU answer was corrupted twice. Check the cable.",
    io: "Port error. Is the cable unplugged?",
    "not-connected": "Not connected.",
    internal: "Internal error.",
  },
  details: "Details",
  browserPreview: "Browser preview: data is not real",
};

function plural(n: number, one: string, few: string, many: string): string {
  const m10 = n % 10, m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return one;
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return few;
  return many;
}

export const dicts: Record<Lang, Dict> = { ru, en };

export function initialLang(): Lang {
  try {
    const saved = localStorage.getItem("elgrand-consult.lang");
    if (saved === "ru" || saved === "en") return saved;
  } catch {
    /* storage unavailable */
  }
  return navigator.language.toLowerCase().startsWith("en") ? "en" : "ru";
}

export function saveLang(lang: Lang) {
  try {
    localStorage.setItem("elgrand-consult.lang", lang);
  } catch {
    /* storage unavailable */
  }
}

export function paramName(t: Dict, id: string): string {
  if (id.startsWith("reg_")) return t.register(`0x${id.slice(4)}`);
  return t.params[id] ?? id;
}

export type { Dict };
