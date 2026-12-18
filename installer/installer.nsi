Unicode True
!include "MUI2.nsh"
!include "x64.nsh"
!include "nsDialogs.nsh"
!include "FileFunc.nsh"
!define APPKEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\DrunkDeerStudio"
!define RUNKEY "Software\Microsoft\Windows\CurrentVersion\Run"
!define EXE "$INSTDIR\DrunkDeer-Studio.exe"
!define STARTUP '"${EXE}" --autostart'
Name "Keyboard Studio"
OutFile "..\dist\DrunkDeer-Studio-Setup-x64.exe"
InstallDir "$LOCALAPPDATA\Programs\Keyboard Studio"
InstallDirRegKey HKCU "${APPKEY}" "InstallLocation"
RequestExecutionLevel user
Icon "..\assets\studio.ico"
UninstallIcon "..\assets\studio.ico"
SetCompressor /SOLID lzma
!define MUI_ABORTWARNING
!define MUI_FINISHPAGE_RUN "${EXE}"
!define MUI_ICON "..\assets\studio.ico"
!define MUI_UNICON "..\assets\studio.ico"
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_DIRECTORY
Page custom OptionsPage ReadOptions
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "Russian"
!insertmacro MUI_LANGUAGE "English"
!insertmacro MUI_LANGUAGE "SimpChinese"

LangString PageTitle ${LANG_RUSSIAN} "Дополнительные параметры"
LangString PageTitle ${LANG_ENGLISH} "Additional options"
LangString PageIntro ${LANG_RUSSIAN} "Выбери ярлыки и реши, запускать ли Studio вместе с Windows."
LangString PageIntro ${LANG_ENGLISH} "Choose shortcuts and whether Studio starts when you sign in."
LangString DesktopText ${LANG_RUSSIAN} "Создать ярлык на рабочем столе"
LangString DesktopText ${LANG_ENGLISH} "Create a desktop shortcut"
LangString MenuText ${LANG_RUSSIAN} "Создать ярлык в меню «Пуск»"
LangString MenuText ${LANG_ENGLISH} "Create a Start menu shortcut"
LangString AutoText ${LANG_RUSSIAN} "Запускать Studio вместе с Windows"
LangString AutoText ${LANG_ENGLISH} "Start Studio when I sign in to Windows"
LangString MinText ${LANG_RUSSIAN} "Запускать в свёрнутом виде"
LangString MinText ${LANG_ENGLISH} "Start minimized"
LangString Explain ${LANG_RUSSIAN} "Если передумаешь, автозапуск можно изменить в разделе «Настройки → Система»."
LangString Explain ${LANG_ENGLISH} "You can change startup preferences later in Settings → System."
LangString CloseText ${LANG_RUSSIAN} "Сначала закрой Studio через значок рядом с часами и попробуй ещё раз."
LangString CloseText ${LANG_ENGLISH} "Quit Studio from the system tray first, then try again."
LangString LongPath ${LANG_RUSSIAN} "Для автозапуска выбери папку с более коротким путём."
LangString LongPath ${LANG_ENGLISH} "Choose a shorter installation path to use Windows startup."

LangString PageTitle ${LANG_SIMPCHINESE} "其他选项"
LangString PageIntro ${LANG_SIMPCHINESE} "选择要创建的快捷方式，并决定是否在登录时启动 Studio。"
LangString DesktopText ${LANG_SIMPCHINESE} "创建桌面快捷方式"
LangString MenuText ${LANG_SIMPCHINESE} "在开始菜单中创建快捷方式"
LangString AutoText ${LANG_SIMPCHINESE} "登录 Windows 时启动 Studio"
LangString MinText ${LANG_SIMPCHINESE} "启动时最小化"
LangString Explain ${LANG_SIMPCHINESE} "以后也可以在“设置 → 系统”中更改自动启动选项。"
LangString CloseText ${LANG_SIMPCHINESE} "请先通过系统托盘图标退出 Studio，然后重试。"
LangString LongPath ${LANG_SIMPCHINESE} "要启用自动启动，请选择更短的安装路径。"

Var DesktopOption
Var MenuOption
Var AutoOption
Var MinOption
Var DesktopBox
Var MenuBox
Var AutoBox
Var MinBox
Var OldLocation
Var OldDesktop
Var OldMenu
Var OldRun

Function .onInit
  ${IfNot} ${RunningX64}
    MessageBox MB_OK "Windows x64 required." /SD IDOK
    Abort
  ${EndIf}
  ${IfNot} ${Silent}
    !insertmacro MUI_LANGDLL_DISPLAY
  ${EndIf}
  SetShellVarContext current
  StrCpy $DesktopOption 1
  StrCpy $MenuOption 1
  StrCpy $AutoOption 0
  StrCpy $MinOption 0
  ReadRegStr $OldLocation HKCU "${APPKEY}" "InstallLocation"
  ; Before 3.3.1 the installer only saved the executable path.
  ${If} $OldLocation == ""
    ReadRegStr $0 HKCU "${APPKEY}" "DisplayIcon"
    ${If} ${FileExists} "$0"
      ${GetFileName} "$0" $1
      ${If} $1 == "DrunkDeer-Studio.exe"
        ${GetParent} "$0" $OldLocation
        ${If} $INSTDIR == "$LOCALAPPDATA\Programs\Keyboard Studio"
          StrCpy $INSTDIR $OldLocation
        ${EndIf}
      ${EndIf}
    ${EndIf}
  ${EndIf}
  ReadRegDWORD $OldDesktop HKCU "${APPKEY}" "DesktopShortcut"
  ReadRegDWORD $OldMenu HKCU "${APPKEY}" "MenuShortcut"
  ${If} $OldDesktop != ""
    StrCpy $DesktopOption $OldDesktop
  ${EndIf}
  ${If} $OldMenu != ""
    StrCpy $MenuOption $OldMenu
  ${Else}
    ; Earlier installers always created the Start menu shortcut.
    ReadRegStr $0 HKCU "${APPKEY}" "DisplayName"
    ${If} $0 == "DrunkDeer Studio"
      StrCpy $OldMenu 1
    ${EndIf}
  ${EndIf}
  ${If} $OldLocation == ""
    StrCpy $OldLocation $INSTDIR
  ${EndIf}
  ReadRegStr $OldRun HKCU "${RUNKEY}" "DrunkDeerStudio"
  ${If} $OldRun == '"$OldLocation\DrunkDeer-Studio.exe" --autostart --minimized'
    StrCpy $AutoOption 1
    StrCpy $MinOption 1
  ${ElseIf} $OldRun == '"$OldLocation\DrunkDeer-Studio.exe" --autostart'
    StrCpy $AutoOption 1
  ${EndIf}
FunctionEnd

Function EnableMinimized
  ${NSD_GetState} $AutoBox $AutoOption
  EnableWindow $MinBox $AutoOption
  ${If} $AutoOption == 0
    ${NSD_Uncheck} $MinBox
  ${EndIf}
FunctionEnd

Function ToggleStartup
  Pop $0
  Call EnableMinimized
FunctionEnd

Function OptionsPage
  !insertmacro MUI_HEADER_TEXT "$(PageTitle)" "$(PageIntro)"
  nsDialogs::Create 1018
  Pop $0
  ${If} $0 == error
    Abort
  ${EndIf}
  ${NSD_CreateCheckbox} 0 4u 100% 16u "$(DesktopText)"
  Pop $DesktopBox
  ${NSD_CreateCheckbox} 0 26u 100% 16u "$(MenuText)"
  Pop $MenuBox
  ${NSD_CreateCheckbox} 0 58u 100% 16u "$(AutoText)"
  Pop $AutoBox
  ${NSD_CreateCheckbox} 14u 79u 92% 16u "$(MinText)"
  Pop $MinBox
  ${NSD_SetState} $DesktopBox $DesktopOption
  ${NSD_SetState} $MenuBox $MenuOption
  ${NSD_SetState} $AutoBox $AutoOption
  ${NSD_SetState} $MinBox $MinOption
  ${NSD_OnClick} $AutoBox ToggleStartup
  Call EnableMinimized
  ${NSD_CreateLabel} 0 111u 100% 30u "$(Explain)"
  Pop $0
  ${NSD_OnBack} RememberOptions
  nsDialogs::Show
FunctionEnd

Function RememberOptions
  ${NSD_GetState} $DesktopBox $DesktopOption
  ${NSD_GetState} $MenuBox $MenuOption
  ${NSD_GetState} $AutoBox $AutoOption
  ${NSD_GetState} $MinBox $MinOption
FunctionEnd

Function ReadOptions
  Call RememberOptions
  ${If} $AutoOption == 1
    StrLen $0 '${STARTUP} --minimized'
    ${If} $0 >= 260
      MessageBox MB_OK "$(LongPath)"
      Abort
    ${EndIf}
  ${EndIf}
FunctionEnd

!macro CheckRunning
  retry:
  FindWindow $0 "DrunkDeerStudio3" "DrunkDeerStudio3"
  ${If} $0 != 0
    MessageBox MB_RETRYCANCEL|MB_ICONEXCLAMATION "$(CloseText)" /SD IDCANCEL IDRETRY retry
    Abort
  ${EndIf}
!macroend

Section
  !insertmacro CheckRunning
  SetShellVarContext current
  SetOutPath "$INSTDIR"
  File "..\dist\DrunkDeer-Studio.exe"
  WriteUninstaller "$INSTDIR\Uninstall.exe"
  ${If} $OldDesktop == 1
    Delete "$DESKTOP\DrunkDeer Studio.lnk"
  ${EndIf}
  ${If} $DesktopOption == 1
    CreateShortcut "$DESKTOP\Keyboard Studio.lnk" "${EXE}"
  ${ElseIf} $OldDesktop == 1
    Delete "$DESKTOP\Keyboard Studio.lnk"
  ${EndIf}
  ${If} $OldMenu == 1
    Delete "$SMPROGRAMS\DrunkDeer Studio.lnk"
  ${EndIf}
  ${If} $MenuOption == 1
    CreateShortcut "$SMPROGRAMS\Keyboard Studio.lnk" "${EXE}"
  ${ElseIf} $OldMenu == 1
    Delete "$SMPROGRAMS\Keyboard Studio.lnk"
  ${EndIf}
  ${If} $AutoOption == 1
    ${If} $MinOption == 1
      WriteRegStr HKCU "${RUNKEY}" "DrunkDeerStudio" '${STARTUP} --minimized'
    ${Else}
      WriteRegStr HKCU "${RUNKEY}" "DrunkDeerStudio" '${STARTUP}'
    ${EndIf}
  ${ElseIf} $OldRun == '"$OldLocation\DrunkDeer-Studio.exe" --autostart'
  ${OrIf} $OldRun == '"$OldLocation\DrunkDeer-Studio.exe" --autostart --minimized'
    DeleteRegValue HKCU "${RUNKEY}" "DrunkDeerStudio"
  ${EndIf}
  WriteRegStr HKCU "${APPKEY}" "DisplayName" "Keyboard Studio"
  WriteRegStr HKCU "${APPKEY}" "DisplayIcon" "${EXE}"
  WriteRegStr HKCU "${APPKEY}" "InstallLocation" "$INSTDIR"
  WriteRegDWORD HKCU "${APPKEY}" "DesktopShortcut" $DesktopOption
  WriteRegDWORD HKCU "${APPKEY}" "MenuShortcut" $MenuOption
  WriteRegStr HKCU "${APPKEY}" "UninstallString" '"$INSTDIR\Uninstall.exe"'
SectionEnd

Section "Uninstall"
  !insertmacro CheckRunning
  SetShellVarContext current
  ReadRegStr $0 HKCU "${RUNKEY}" "DrunkDeerStudio"
  ${If} $0 == '${STARTUP}'
  ${OrIf} $0 == '${STARTUP} --minimized'
    DeleteRegValue HKCU "${RUNKEY}" "DrunkDeerStudio"
  ${EndIf}
  ReadRegStr $0 HKCU "${APPKEY}" "InstallLocation"
  ${If} $0 == $INSTDIR
    ReadRegDWORD $0 HKCU "${APPKEY}" "DesktopShortcut"
    ${If} $0 == 1
      Delete "$DESKTOP\Keyboard Studio.lnk"
    ${EndIf}
    ReadRegDWORD $0 HKCU "${APPKEY}" "MenuShortcut"
    ${If} $0 == 1
      Delete "$SMPROGRAMS\Keyboard Studio.lnk"
    ${EndIf}
    DeleteRegValue HKCU "Software\DrunkDeer Studio" "CloseToTray"
    DeleteRegValue HKCU "Software\DrunkDeer Studio" "TrayOnlyAtLogin"
    DeleteRegKey /ifempty HKCU "Software\DrunkDeer Studio"
    DeleteRegKey HKCU "${APPKEY}"
  ${EndIf}
  Delete "${EXE}"
  Delete "$INSTDIR\DrunkDeer-Studio.previous.exe"
  Delete "$INSTDIR\DrunkDeer-Studio.previous.sha256"
  Delete "$INSTDIR\Uninstall.exe"
  RMDir "$INSTDIR"
SectionEnd
