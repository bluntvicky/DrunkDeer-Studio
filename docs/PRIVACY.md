# Где хранятся профили и когда Studio видит нажатия

[English](#english) · [Руководство](README.ru.md)

Для Studio не нужен аккаунт. Приложение не отправляет разработчику статистику, профили или результаты тестов.

## Подключение в версии 5

Windows сообщает локальной странице пары USB-кодов производителя и продукта. Studio отбрасывает путь и серийный номер. После разрешения WebHID приложение сверяет интерфейсы и, если поддерживается, читает версию, параметры света или назначения. Это настройки клавиатуры. Содержимое набираемого текста для них не требуется.

«Проверить клавиши» показывает один последний код в открытом окне и останавливается при закрытии или потере фокуса. В заявке на поддержку могут быть только коды USB и сведения о формате отчётов. Перед публикацией ты сам открываешь GitHub и вставляешь данные в форму.

Профили беты и стабильного выпуска хранятся отдельно. В том же браузере при первом запуске беты Studio копирует локальные настройки из прежней версии. Прежняя история резервных копий остаётся в 4.1.

При восстановлении Studio временно хранит предыдущий набор данных DrunkDeer в том же браузере. Журнал удаляется после завершения или отмены операции. Если окно закрылось раньше, проверка продолжится при следующем запуске. Сеансы Live и трея из копии не переносятся.

При сохранении профилей DrunkDeer вкладки сверяют случайную отметку последней записи для этой раскладки в localStorage и IndexedDB. В IndexedDB для этой проверки хранится только отметка. Она остаётся в браузере на этом компьютере.

## Где мои настройки?

**На этом компьютере.** Локальный сервер доступен только по адресу `127.0.0.1:17876`. Браузер хранит для этого адреса профили, сцены, цвет корпуса, правила переключения игр, до 12 недавних и 12 избранных цветов и до десяти резервных копий. Если открыть другой браузер или другой профиль, список может оказаться пустым.

Перед очисткой данных браузера открой меню «⋯» рядом с нужным профилем и нажми «Экспортировать». Сохрани файл JSON. При очистке браузер удалит профили и их резервные копии, а скачанный файл останется у тебя. Настройки запуска и закрытия хранятся отдельно в Windows для твоей учётной записи. Управлять ими можно в разделе «Настройки → Система».

Перед переходом на 4.0 Studio отдельно сохраняет копию прежних профилей, сцен и правил игр в браузере. В настройках можно удалить все резервные копии, включая эту. В «Данных клавиатуры» Studio хранит в памяти окна последние успешно отправленные параметры света и чувствительности до отключения устройства. По кнопке «Считать» Studio запрашивает выбранные данные по USB. Отчёт включает эти значения и справочник эффектов. JSON сохраняется только по твоей команде.

## Что будет с несохранёнными изменениями?

Пока включён Live-режим, Studio хранит в браузере исходный профиль, выбранные разделы, код модели и версию прошивки. Это помогает вернуть настройки после обрыва USB. Запись исчезает, когда ты сохраняешь результат, успешно возвращаешь настройки или явно отказываешься от восстановления. Новые несохранённые правки при закрытии окна теряются.

## Когда Studio видит нажатия?

Монитор хода и фоновая диагностика получают данные о глубине нажатия по USB. Для каждого сеанса нужно твоё согласие. Монитор хода работает до пяти минут, при потере фокуса ставится на паузу и очищает показания после остановки.

Фоновый тест длится от 5 до 120 минут. После остановки в памяти окна остаётся только максимальная глубина каждой клавиши. Studio не устанавливает системный перехватчик клавиатуры и не сохраняет текст или последовательность нажатий. Если выбраны все программы, замер охватит ввод в других окнах. **Перед вводом пароля останови тест.**

## Как Studio узнаёт, что я запустил игру?

При автоматическом переключении или тесте по списку игр Studio сравнивает имя исполняемого файла активного окна с твоими правилами. Редактор получает номер совпавшего правила. При быстром переходе между окнами возможны пропуски.

Если ты включил «Сохранять профиль до выхода из игры», после перехода в другое окно Studio ищет процесс этой игры в текущем сеансе Windows. По возможности Studio сохраняет в памяти ссылку на найденный процесс и проверяет, завершился ли он. Если Windows ограничила доступ или игра перезапустилась, поиск может повториться. Редактор получает только результат проверки. Список процессов и пути остаются в Windows. Замеры по играм по-прежнему учитывают активное окно.

**«Играть без окна».** По твоей команде редактор передаёт программе на этом компьютере правила игр и сохранённые значения чувствительности и подсветки. После подтверждения в Windows Studio сверяет USB-интерфейс, модель и прошивку. Программа держит настройки в оперативной памяти до повторного подключения в редакторе, ошибки связи или выхода. В браузере сохраняется служебная запись с идентификатором сеанса, моделью, версией прошивки и соответствием правил и профилей для возврата. Она удаляется при следующем подключении. В трее Studio не запускает сбор показаний датчиков.

Чтобы при повторном запуске показать уже открытый редактор, Studio ищет своё окно среди окон Chrome и Edge по заголовку. Заголовки не записываются и никуда не отправляются.

## Когда нужен интернет?

Когда ты сам проверяешь обновления или разрешаешь ежедневную проверку, Studio обращается к GitHub. GitHub видит обычные данные соединения, включая IP-адрес. Ссылки поддержки открывают внешний сайт. Всё, что ты опубликуешь в Issues, увидят другие люди. Перед отправкой скриншота проверь, нет ли на нём личных данных.

<a id="english"></a>
# Privacy in Studio

Windows supplies USB vendor and product IDs locally. Device paths and serial numbers are excluded. The optional key test shows the last key only while the dialog has focus. You decide whether to copy the USB report and submit it on GitHub. Beta profiles use separate local storage.

During a restore, Studio temporarily keeps the previous DrunkDeer data in the same browser. It removes this journal after completion or rollback, including on the next launch after an interruption. Live and tray sessions are excluded from restores.

When saving DrunkDeer profiles, tabs compare a random marker for the latest save of this layout in localStorage and IndexedDB. Only the marker is stored in IndexedDB for this check. It stays in your browser on this computer.

Studio works without an account. There is no developer telemetry.

**Where are my settings?** The server listens only on `127.0.0.1:17876`. Your browser stores profiles, scenes, case finish, game rules, up to 12 recent colors, 12 favorites and ten backups for that address. Export important profiles before clearing site data. Clearing it also removes backups. Windows keeps startup and tray preferences separately for your user account.

**Keyboard details.** During this connection Studio keeps the latest sent colors, effect and sensitivity in memory. Read requests are optional. A downloaded JSON report includes these settings, successful reads and a reference list of effects.

**What happens if I lose the connection?** Live mode keeps a recovery copy in browser storage with the original profile, selected sections, device model code and firmware version. Saving, successfully restoring or explicitly dismissing recovery removes it. Unsaved edits are lost when you close the editor.

**When does Studio see key presses?** Travel monitoring and diagnostics read per-key depth over USB with permission for each session. The five-minute monitor pauses when the window loses focus and clears readings when stopped. Timed tests run for 5–120 minutes. Only the peak travel per key stays in window memory. Studio does not install system keyboard hooks or store typed text or keystroke sequences. The all-apps option includes travel from other windows. Stop before typing passwords.

**How does Studio find a game?** Game switching and game-specific tests compare the foreground executable name with your rules and return the matching rule number to the editor. Fast window changes can be missed. If you enable **Keep the profile until the game closes**, Studio checks running processes in the current Windows session after focus changes. It returns only whether the selected game is still running. Process lists and paths are never stored or sent to the editor. Game-only tests still follow the foreground window. To bring back an open editor, Studio looks for its window by checking Chromium window titles locally. Titles are neither saved nor sent.

**Play without the editor.** Once you request a session, the browser sends saved game rules, sensitivity and lighting settings to the local app. After Windows confirmation it checks the USB interface, model and firmware. The native session stays in RAM until reconnection, a communication failure or exit. A browser record maps rules to profiles and stores the session ID, device type and firmware until the next connection. The app can reuse a handle to the selected game process until it exits. Tray mode never starts sensor measurements.

**When does Studio go online?** Manual and optional daily update checks contact GitHub, which sees normal connection details including your IP address. Profiles and test results stay on your computer. Feedback links open GitHub. Public issues are visible to everyone, so check screenshots for personal details before posting.
