## Keyboard Studio 5.0.0-beta.6

### Профили и копии DrunkDeer

- При смене профиля мышью, из меню или через Alt+Shift+цифра выбери «Сохранить на ПК», «Отбросить» или «Остаться». Локальное сохранение в этом диалоге не отправляет настройки по USB. Перед закрытием окна сохрани нужные правки.
- Два окна могут сохранять разные профили. Если оба меняют один профиль, Studio оставит черновик открытым и предложит сохранить его отдельной копией.
- Перед восстановлением сохрани черновик и закрой остальные редакторы. Studio проверяет данные и сохраняет прежний набор до завершения операции. Если окно закрылось в процессе, снова запусти Studio в том же профиле браузера. После восстановления игровые правила и автоматическая запись выключены.
- Исправлено исчезновение правок, начатых во время отправки игрового профиля.

### ZET Blade

При подключении Studio различает ошибку доступа, отказ открыть USB, отсутствие ответа и неизвестную ревизию. Исправлен пропуск быстрого переподключения во время проверки версии. Для неизвестных ревизий запись остаётся недоступной.

Проверки проведены на имитаторах. Причина отключения подсветки после пяти минут простоя на физической Blade пока не подтверждена. Studio не отправляет фоновые команды для повторной записи цвета.

### Обновление с Beta 5

Экспортируй важные профили в JSON. В клиенте открой номер версии, выбери канал Beta и нажми «Проверить обновления». После перезапуска используй тот же браузер и тот же профиль. При необходимости можно вернуться к предыдущей сборке через раздел обновлений.

[Предыдущая бета](https://github.com/bluntvicky/DrunkDeer-Studio/releases/tag/v5.0.0-beta.5)

---

## English

### DrunkDeer profiles and backups

- When switching profiles with the mouse, from a menu or using Alt+Shift+number, choose **Save on this PC**, **Discard** or **Stay**. Saving locally in this dialog does not send settings over USB. Save any changes you want to keep before closing the window.
- Two windows can save changes to different profiles. If both edit the same profile, Studio keeps the draft open and offers to save it as a separate copy.
- Before restoring a backup, save your draft and close the other Studio editors. Studio validates the data and keeps the previous set until the operation completes. If the window closes during the restore, reopen Studio in the same browser profile. Game rules and automatic writes are disabled after restoring.
- Fixed an issue where edits started while applying a game profile could disappear.

### ZET Blade

Studio now distinguishes access denial, failure to open USB, no response and an unknown revision. Fixed missed rapid reconnections during the version check. Writing remains unavailable for unknown revisions.

Tests were performed with simulators. The cause of lighting turning off after five minutes of inactivity on a physical Blade has not yet been confirmed. Studio does not send background commands to reapply colors.

### Updating from Beta 5

Export important profiles as JSON. In Studio, open the version number, choose the Beta channel and click **Check for updates**. After restarting, use the same browser and browser profile. If necessary, return to the previous build from the updates section.

[English guide](https://github.com/bluntvicky/DrunkDeer-Studio/blob/v5.0.0-beta.6/docs/README.en.md) · [Previous beta](https://github.com/bluntvicky/DrunkDeer-Studio/releases/tag/v5.0.0-beta.5)

---

## 简体中文

### DrunkDeer 配置与备份

- 通过鼠标、菜单或 Alt+Shift+数字切换配置时，可选择**保存在本机**、**放弃**或**留在此页**。在此对话框中保存到本机不会通过 USB 写入键盘。关闭窗口前请保存需要保留的修改。
- 两个窗口可以分别保存不同配置的修改。如果两个窗口修改同一配置，Studio 会保留草稿，并提供另存为副本的选项。
- 恢复备份前，请保存草稿并关闭其他 Studio 编辑器。Studio 会检查数据，并在恢复完成前保留原有数据。如果恢复过程中窗口关闭，请在同一浏览器用户配置中重新打开 Studio。恢复后，游戏规则和自动写入将关闭。
- 修复了应用游戏配置期间开始的修改可能丢失的问题。

### ZET Blade

连接时，Studio 现在可以区分访问被拒绝、USB 打开失败、设备未响应以及未知硬件版本。修复了版本检查期间快速重新连接可能被遗漏的问题。未知硬件版本仍不支持写入。

上述检查使用模拟设备完成。实际 Blade 键盘在闲置五分钟后灯光关闭的原因尚未确认。Studio 不会在后台发送命令来重新写入颜色。

### 从 Beta 5 更新

请先将重要配置导出为 JSON。在 Studio 中点击版本号，选择 Beta 更新频道，然后检查更新。重新启动后，请使用同一浏览器及其用户配置。如有需要，可以在更新页面返回上一版本。

[简体中文指南](https://github.com/bluntvicky/DrunkDeer-Studio/blob/v5.0.0-beta.6/docs/README.zh-CN.md) · [上一测试版](https://github.com/bluntvicky/DrunkDeer-Studio/releases/tag/v5.0.0-beta.5)
