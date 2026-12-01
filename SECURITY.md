# Безопасность · Security · セキュリティ

[Русский](#русский) · [English](#english) · [日本語](#日本語)

## Русский

### Что программа делает и чего не делает

- **Только чтение, с одним исключением.** Блоку управления отправляются команды чтения:
  инициализация, номер блока, чтение кодов, чтение параметров, старт и стоп потока. Исключение —
  стирание кодов двигателя (`C1`): только по кнопке и подтверждению, а перед стиранием коды
  сохраняются в журнал. Активных тестов и другой записи в блок в программе нет. Автотесты при каждой
  сборке проверяют, что при чтении `C1` не отправляется, а при стирании уходит ровно `C1 F0 30`.
- **Без интернета.** Программа не обращается в сеть: окну программы запрещены любые внешние адреса,
  а при каждой сборке автоматическая проверка (`scripts/no-network.mjs`) убеждается, что в коде нет
  сетевых вызовов. О вас и о машине никуда ничего не уходит. О новых версиях можно узнавать на GitHub:
  **Watch → Custom → Releases**.
- **Данные.** Записи, проверки и журналы хранятся только у вас: `Документы\Elgrand Consult\`.
  Телеметрии и аналитики нет. Архив «для разработчика» программа только собирает в папку —
  отправляете его вы сами, если захотите.

### Как убедиться, что файл настоящий

Скачивайте программу только со страницы
[Releases](https://github.com/ivan-zhuravlev/Elgrand-Consult/releases). Каждый `.exe` там собран
GitHub Actions из кода этого репозитория.

1. **Контрольная сумма.** В описании каждого выпуска указан SHA-256 файла. Сверьте его в PowerShell:

   ```powershell
   Get-FileHash ".\Elgrand Consult 0.13.3.exe" -Algorithm SHA256
   ```

   Строка `Hash` должна совпасть с указанной в выпуске. Не совпадает — не запускайте.

2. **Подтверждение сборки** (для тех, у кого есть [GitHub CLI](https://cli.github.com/)):

   ```
   gh attestation verify "Elgrand Consult 0.13.3.exe" -R ivan-zhuravlev/Elgrand-Consult
   ```

   Команда подтверждает, что файл собран GitHub из этого репозитория и не менялся после сборки.

Файл пока **не подписан** сертификатом разработчика, поэтому Windows SmartScreen предупреждает при
первом запуске. Запускайте («Подробнее» → «Выполнить в любом случае»), только если контрольная сумма
совпала.

### В машине

Подключайтесь на стоянке. Если нужна запись в движении — пусть за ноутбуком следит пассажир, а не
водитель. Не прокладывайте кабель так, чтобы он мешал педалям.

### Сообщить об уязвимости

Через вкладку **Security → Report a vulnerability** этого репозитория — сообщение увидит только автор.
Не публикуйте подробности в Issues, пока проблема не исправлена.

## English

### What the program does and does not do

- **Read-only, with one exception.** The ECU gets read commands: init, part number, fault codes,
  parameter reads, stream start and stop. The exception is clearing engine codes (`C1`): only on a
  button press with confirmation, and the codes are saved to the log first. There are no active
  tests and no other writes. Automated tests on every build check that reading never sends `C1` and
  that clearing sends exactly `C1 F0 30`.
- **No internet.** The program never goes online: its window may not load anything from outside, and
  every build runs a check (`scripts/no-network.mjs`) that the code has no network calls. Nothing
  about you or the car leaves your computer. To hear about new versions, use **Watch → Custom →
  Releases** on GitHub.
- **Data.** Recordings, checks and logs stay on your computer: `Documents\Elgrand Consult\`. No
  telemetry, no analytics. The "pack for the developer" zip is only written to the folder; you send it
  yourself if you want to.

### How to check the download

Download only from [Releases](https://github.com/ivan-zhuravlev/Elgrand-Consult/releases). Every
`.exe` there is built by GitHub Actions from this repository.

1. **Checksum.** Each release lists the file's SHA-256. Compare it in PowerShell:

   ```powershell
   Get-FileHash ".\Elgrand Consult 0.13.3.exe" -Algorithm SHA256
   ```

   If `Hash` differs from the release page, do not run the file.

2. **Build attestation** (with [GitHub CLI](https://cli.github.com/)):

   ```
   gh attestation verify "Elgrand Consult 0.13.3.exe" -R ivan-zhuravlev/Elgrand-Consult
   ```

   This confirms the file was built by GitHub from this repository and not changed afterwards.

The file is **not code-signed** yet, so Windows SmartScreen warns on first launch. Choose "More info" →
"Run anyway" only after the checksum matches.

### In the car

Connect while parked. For recordings on the move, let a passenger watch the laptop, not the driver.
Route the cable away from the pedals.

### Reporting a vulnerability

Use **Security → Report a vulnerability** in this repository; only the author sees the report. Please
do not post details in Issues until it is fixed.

## 日本語

- **読み取りのみ（例外1つ）。** ECU には読み取りコマンドを送ります。例外はエンジンのコード消去（`C1`）で、
  ボタン操作と確認のあとにのみ実行し、消去前にコードを記録に保存します。アクティブテストやその他の書き込みは
  ありません。ビルドごとに自動テストで確認しています。
- **通信なし。** インターネットには一切接続しません。ウィンドウは外部アドレスを読み込めず、ビルドごとに
  コードにネットワーク呼び出しがないことを自動で確認しています（`scripts/no-network.mjs`）。新しい
  バージョンは GitHub の **Watch → Custom → Releases** で通知を受け取れます。
- **データ。** 記録はすべて `ドキュメント\Elgrand Consult\` に保存され、外部へ送られません。開発者向け zip もフォルダに作られるだけで、送るかどうかはご自身で決めます。
- **ダウンロードの確認。** [Releases](https://github.com/ivan-zhuravlev/Elgrand-Consult/releases)
  からのみ入手してください。各リリースに記載の SHA-256 を PowerShell の
  `Get-FileHash ".\Elgrand Consult 0.13.3.exe" -Algorithm SHA256` で照合できます。GitHub CLI があれば
  `gh attestation verify "Elgrand Consult 0.13.3.exe" -R ivan-zhuravlev/Elgrand-Consult` でビルド元も
  確認できます。ファイルはまだコード署名されていないため、初回起動時に SmartScreen の警告が出ます。
- **車内では。** 接続は停車中に。走行中の記録は同乗者が操作してください。
- **脆弱性の報告。** このリポジトリの **Security → Report a vulnerability** から非公開で送れます。
