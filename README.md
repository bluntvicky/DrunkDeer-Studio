# DrunkDeer Studio

**[Скачать для Windows](https://github.com/bluntvicky/DrunkDeer-Studio/releases/latest/download/DrunkDeer-Studio-Setup-x64.exe)** · [Подробное руководство](docs/README.ru.md) · [English guide](docs/README.en.md) · [简体中文](docs/README.zh-CN.md) · [Что нового](https://github.com/bluntvicky/DrunkDeer-Studio/releases/latest)

**DrunkDeer Studio — фанатский проект.** Нам нравятся клавиатуры DrunkDeer. В штатном редакторе нам не хватало гибких игровых профилей и простого способа увидеть, как меняется подсветка. Так появилась Studio. Мы развиваем её независимо от производителя.

Хочешь, чтобы в игре клавиши отзывались на лёгкое касание, а при наборе текста пробел не срабатывал случайно? В Studio можно настроить каждую клавишу и сохранить два разных профиля. У каждого будет своя подсветка, так что по цвету сразу видно, какой профиль включён.

Studio работает локально, без регистрации. Интерфейс доступен на русском, английском и упрощённом китайском.

![Профиль MOBA на белой A75. На схеме видно, как будут подсвечены игровые клавиши](docs/screenshots/studio-ru.png)

## С чего начать

| Что хочется сделать | Что выбрать |
| --- | --- |
| Установить Studio на Windows 10 или 11 x64 | [Установщик](https://github.com/bluntvicky/DrunkDeer-Studio/releases/latest/download/DrunkDeer-Studio-Setup-x64.exe). В нём можно выбрать ярлыки на рабочем столе и в меню «Пуск». |
| Попробовать без установки | [Версия в ZIP](https://github.com/bluntvicky/DrunkDeer-Studio/releases/latest/download/DrunkDeer-Studio-Portable-x64.zip). Распакуй архив и открой `DrunkDeer-Studio.exe`. |
| Открыть в браузере | Запусти Studio и перейди на [локальную страницу](http://127.0.0.1:17876/) в Chrome или Edge. |

**Уже пользуешься Studio и хочешь ярлык?** В меню значка рядом с часами выбери «Выйти из Studio». Запусти установщик поверх текущей версии и отметь нужные галочки. Удалять прежнюю версию не нужно.

**Играешь на двух мониторах?** В «Автопереключении» включи [«Сохранять профиль до выхода из игры»](docs/README.ru.md#hold). Тогда можно отвечать на сообщения на втором экране, а подсветка и чувствительность в игре останутся прежними.

**Что делает «Сохранить»?** С подключённой клавиатурой кнопка сохраняет профиль и применяет настройки по USB. Без подключения она сохраняет профиль на компьютере. «Живой режим» пригодится, когда хочется видеть каждую правку сразу.

> **Перед первой записью на клавиатуру** сохрани свои настройки в [Antler](https://drunkdeer-antler.com/drunk/index.html) и закрой его. Studio открывает локальный профиль. При записи она заменит выбранные настройки на всей клавиатуре. [Как попробовать только подсветку](docs/README.ru.md#live).

## Подскажи, как сделать Studio удобнее

Если что-то не получается, [опиши, на каком шаге возникла проблема](https://github.com/bluntvicky/DrunkDeer-Studio/issues/new/choose). Можно писать по-русски или по-английски. Идеи для новых профилей и примеры любимых раскладок тоже пригодятся.

## English

Studio is an independent fan project with no affiliation to DrunkDeer. Tune individual keys, match the lighting to your keyboard and switch profiles when a game opens. Studio runs locally on Windows 10 and 11 x64. No account is needed.

[Windows installer](https://github.com/bluntvicky/DrunkDeer-Studio/releases/latest/download/DrunkDeer-Studio-Setup-x64.exe) · [Portable ZIP](https://github.com/bluntvicky/DrunkDeer-Studio/releases/latest/download/DrunkDeer-Studio-Portable-x64.zip) · [First connection and safe preview](docs/README.en.md) · [Get help](https://github.com/bluntvicky/DrunkDeer-Studio/issues/new/choose)

## Для разработчиков · Development

<details>
<summary>Где что лежит в проекте</summary>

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

</details>

Сервер написан на Rust. Для сборки нужны Rust 1.88+ и системный компоновщик. В Windows подойдут MSVC и Windows SDK. Для тестов JavaScript нужен Node.js 22+.

```sh
cargo test --locked
node --test tests/protocol.mjs
cargo build --release --locked
```

Run `python tools/server.py` with Python 3.8+ to work on the web interface. Use one server at a time. The Windows app embeds the site at build time and accepts `--web` or `--no-browser`. With the server stopped, check a Windows build with `python tools/smoke.py target/release/DrunkDeer-Studio.exe`. To exercise the help cards, start the server, install Python Playwright and its Chromium browser, then run `python tests/help.py` and `python tests/desktop.py`. The latter simulates USB and game switching.

[Как выпустить обновление](docs/PUBLISH.md) · [Приватность / Privacy](docs/PRIVACY.md) · [Безопасность / Security](SECURITY.md) · [MIT](LICENSE) · [Компоненты / Credits](site/NOTICES.txt) · [Onest](site/fonts/Onest-LICENSE.txt)

Лицензия MIT распространяется на собственный код Studio. Прошивки, приложение Antler и графика производителя в проект не входят.
