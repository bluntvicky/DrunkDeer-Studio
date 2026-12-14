# Как пользоваться Studio безопасно

[English](#english) · [Что хранится на компьютере](docs/PRIVACY.md)

1. Скачай [установщик для Windows](https://github.com/bluntvicky/DrunkDeer-Studio/releases/latest/download/DrunkDeer-Studio-Setup-x64.exe) со страницы проекта. Для установки подойдёт папка, которую предложит Studio. Важно, чтобы другие пользователи компьютера не могли менять в ней файлы.
2. Перед первым подключением сохрани текущие настройки в [Antler](https://drunkdeer-antler.com/drunk/index.html). Закрой Antler и другие программы, которые управляют клавиатурой.
3. Сначала попробуй настройки на схеме без подключения. Кнопка «Сохранить» запишет их на подключённую клавиатуру, даже если живой режим выключен. [Как работает сохранение](docs/README.ru.md#live).

## Как понять, что обновление безопасно?

Открой Studio и нажми на номер версии слева. Выбери «Проверить обновления». Если проверка файла не прошла, отложи установку и повтори её позже. Подробности о том, что именно проверяет Studio, есть ниже.

<details>
<summary>Как устроена проверка файлов и доступ к Studio</summary>

## Как проверяется обновление

Studio обращается к репозиторию `bluntvicky/DrunkDeer-Studio` и проверяет подпись файла `update.json` открытым ключом из `src/update-public-key.hex`. Затем сверяет проект, версию, платформу, размер и SHA-256 файла программы. После успешной проверки приложение предлагает перезапуск. Текст описания релиза отображается как обычный текст.

Подпись Ed25519 защищает сведения об обновлении, включая контрольные суммы установщика и архива ZIP. У исполняемых файлов пока нет подписи Windows Authenticode. При откате Studio использует предыдущий EXE и контрольную сумму из той же папки. Поэтому важно, кто может менять в ней файлы.

## Кто может обратиться к локальному серверу

Сервер Rust принимает соединения только на этом компьютере. Он проверяет заголовок Host, а для команд интерфейса также проверяет Origin и специальный заголовок Studio. Программы, уже запущенные с твоими правами, могут отправлять локальные запросы. Не открывай доступ к серверу через интернет.

</details>

## Нашёл уязвимость?

Свяжись с владельцем проекта приватно. Укажи версию Studio, что случилось и как это повторить на тестовом устройстве. Не публикуй в Issues закрытые ключи, личные данные, журналы с именами пользователей или содержимое ввода.

<a id="english"></a>
# Security

Download from [this project's releases](https://github.com/bluntvicky/DrunkDeer-Studio/releases), keep Studio in a folder only you can write to, and back up your keyboard before the first write.

**How updates are checked.** Studio reads release information from `bluntvicky/DrunkDeer-Studio`. It verifies the Ed25519 signature over the exact bytes of `update.json` using the public key in `src/update-public-key.hex`, then checks the project, target, version, byte count and SHA-256 before replacing the EXE. Release notes are displayed as plain text. The signed manifest includes hashes for the installer and portable ZIP. The Windows files do not have Authenticode signatures. Rollback uses the previous EXE and a local digest. Protect the folder containing both.

**Local access.** The Rust server listens only on loopback. It checks Host and requires the local origin and a custom header for interface commands. Software already running as your Windows user can send local requests. Keep the server off the public internet.

**Found a vulnerability?** Contact the maintainer privately with the Studio version, what happened and steps to reproduce it on a test device. Keep keys, identifying logs and sensitive keyboard data out of public issues.
