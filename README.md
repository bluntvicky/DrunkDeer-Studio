# DrunkDeer Studio

**[Скачать для Windows 10 и 11 (64 бита)](https://github.com/bluntvicky/DrunkDeer-Studio/releases/latest/download/DrunkDeer-Studio-Setup-x64.exe)** · [Версия без установки](https://github.com/bluntvicky/DrunkDeer-Studio/releases/latest/download/DrunkDeer-Studio-Portable-x64.zip) · [Что нового](https://github.com/bluntvicky/DrunkDeer-Studio/releases/latest)

[Руководство на русском](docs/README.ru.md) · [English guide](docs/README.en.md) · [简体中文指南](docs/README.zh-CN.md)

**Экспериментальная версия / Beta / 测试版:** [Keyboard Studio 5.0.0-beta.6](https://github.com/bluntvicky/DrunkDeer-Studio/releases/tag/v5.0.0-beta.6) · [Руководство](https://github.com/bluntvicky/DrunkDeer-Studio/blob/v5.0.0-beta.6/docs/README.ru.md) · [English guide](https://github.com/bluntvicky/DrunkDeer-Studio/blob/v5.0.0-beta.6/docs/README.en.md) · [简体中文指南](https://github.com/bluntvicky/DrunkDeer-Studio/blob/v5.0.0-beta.6/docs/README.zh-CN.md)

В Studio можно настроить чувствительность каждой клавиши, подобрать подсветку и сохранить всё вместе в профиле. Например, для игры можно сделать WASD чувствительнее и выделить их цветом. Когда закроешь игру, Studio сможет вернуть привычную раскладку и подсветку для работы.

**DrunkDeer Studio — независимый фанатский проект.** Нам нравятся клавиатуры DrunkDeer. В штатном редакторе нам не хватало гибких игровых профилей и простого способа примерить подсветку. Поэтому мы сделали Studio. Программа работает на твоём компьютере без регистрации. Интерфейс доступен на русском, английском и упрощённом китайском.

![Профиль MOBA на белой A75. На схеме видно, как будут подсвечены игровые клавиши](docs/screenshots/ru/studio.png)

## Первый запуск

1. **Открой скачанный установщик.** Выбери, где нужны ярлыки. Если скачал ZIP, распакуй его и запусти `DrunkDeer-Studio.exe`.
2. **Попробуй редактор на экране.** Выбери модель клавиатуры и открой «Подсветку». Выбери цвет и проведи кистью по клавишам. Ластик вернёт цвет сцены, а Ctrl+Z отменит весь мазок.
3. **Сохрани прежние настройки** в [Antler](https://drunkdeer-antler.com/drunk/index.html) и закрой его. В Studio нажми «Подключить», выбери клавиатуру и сверь модель. [Подробная инструкция](docs/README.ru.md#connect).

> **Перед первым сохранением проверь весь профиль.** При подключении Studio открывает локальный профиль. Его настройки могут отличаться от сохранённых на клавиатуре. Кнопка «Сохранить» запишет настройки на подключённое устройство даже при выключенном Live-режиме. Без подключения профиль останется на компьютере.

## Частые вопросы

| Что хочется сделать | Куда нажать |
| --- | --- |
| [Использовать одни сочетания Fn в разных играх](docs/README.ru.md#bindings) | В «Назначениях» включи «Во всех профилях» и нажми «Сохранить». |
| [Проверить, что сообщает клавиатура](docs/README.ru.md#readout) | Открой «Настройки → Данные клавиатуры». Возможности зависят от модели и прошивки. |
| [Сохранить раскраску](docs/README.ru.md#lighting) | «Сохранить как новую» добавит копию в «Мои сцены». «Обновить сцену» заменит выбранную версию. |
| [Сразу видеть цвет на клавиатуре](docs/README.ru.md#live) | Включи «Live-режим» и для первой пробы оставь только подсветку. |
| [Сохранить свои настройки для игры](docs/README.ru.md#profiles) | Выбери профиль, настрой клавиши и нажми «Сохранить». Создавать копию необязательно. |
| [Перейти на второй монитор без смены подсветки](docs/README.ru.md#hold) | В «Автопереключении» включи «Сохранять профиль до выхода из игры». |
| [Добавить ярлык после установки](docs/README.ru.md#windows) | Через значок у часов выбери «Выйти». Ещё раз запусти установщик и отметь нужный ярлык. |
| Открыть Studio в браузере | Оставь программу запущенной и открой [локальную страницу](http://127.0.0.1:17876/) в Chrome или Edge. |

## Нужна помощь?

[Задай вопрос или предложи идею](https://github.com/bluntvicky/DrunkDeer-Studio/issues/new/choose). Достаточно указать модель клавиатуры и описать, что ты хотел сделать и что получилось. Страница открыта для всех, поэтому проверь, нет ли личных данных на скриншотах.

## English

Studio is an independent fan project with no affiliation to DrunkDeer. Tune individual keys, match the lighting to your keyboard and switch profiles when a game opens. Studio runs locally on Windows 10 and 11 x64. No account is needed.

[Windows installer](https://github.com/bluntvicky/DrunkDeer-Studio/releases/latest/download/DrunkDeer-Studio-Setup-x64.exe) · [Portable ZIP](https://github.com/bluntvicky/DrunkDeer-Studio/releases/latest/download/DrunkDeer-Studio-Portable-x64.zip) · [First connection and safe preview](docs/README.en.md) · [Get help](https://github.com/bluntvicky/DrunkDeer-Studio/issues/new/choose)

<details>
<summary>Для разработчиков · Устройство проекта, сборка и тесты</summary>

| Папка | Содержимое |
| --- | --- |
| `docs/` | Руководства на трёх языках, скриншоты, сведения о приватности и выпуске версий |
| `site/` | Общий интерфейс для приложения и браузера |
| `src/` | Код на Rust, интеграция с Windows и открытый ключ для проверки обновлений |
| `assets/` | Значок приложения и установщика |
| `installer/` | Сценарий установки и удаления для Windows |
| `tools/` | Локальный сервер, сборка пакетов и проверка приложения |
| `tests/` | Тесты протокола и интерфейса |
| `.github/` | Автоматические проверки, публикация версий и формы обратной связи |

Сервер написан на Rust. Для сборки нужны Rust 1.88+ и системный компоновщик. В Windows подойдут MSVC и Windows SDK. Для тестов JavaScript нужен Node.js 22+.

```sh
cargo test --locked
node --test tests/protocol.mjs
cargo build --release --locked
```

Для работы с интерфейсом запусти `python tools/server.py` из корня проекта. Подойдёт Python 3.8 или новее. Если Studio уже запущена, предварительно закрой её, чтобы освободить порт. В приложении для Windows интерфейс встроен в программу. Доступны параметры запуска `--web` и `--no-browser`.

- Для проверки готовой сборки закрой Studio и выполни `python tools/smoke.py target/release/DrunkDeer-Studio.exe`.
- Для проверки интерфейса запусти сервер, установи Playwright для Python и Chromium. Выполни `python tests/help.py` и `python tests/desktop.py`. Второй тест имитирует подключение клавиатуры и переключение между окнами.

[Как выпустить обновление](docs/PUBLISH.md) · [Компоненты / Credits](site/NOTICES.txt) · [Onest](site/fonts/Onest-LICENSE.txt)

</details>

[Приватность / Privacy](docs/PRIVACY.md) · [Безопасность / Security](SECURITY.md) · [Лицензия MIT](LICENSE)

Лицензия MIT распространяется на собственный код Studio. Прошивки, приложение Antler и графика производителя в проект не входят.
