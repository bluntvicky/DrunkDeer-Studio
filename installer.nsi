Unicode True
!include "MUI2.nsh"
!include "x64.nsh"
Name "DrunkDeer Studio"
OutFile "dist\DrunkDeer-Studio-Setup-x64.exe"
InstallDir "$LOCALAPPDATA\Programs\DrunkDeer Studio"
RequestExecutionLevel user
Icon "icon.ico"
UninstallIcon "icon.ico"
SetCompressor /SOLID lzma
!define MUI_ABORTWARNING
!define MUI_FINISHPAGE_RUN "$INSTDIR\DrunkDeer-Studio.exe"
!define MUI_ICON "icon.ico"
!define MUI_UNICON "icon.ico"
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "Russian"
!insertmacro MUI_LANGUAGE "English"
Function .onInit
  ${IfNot} ${RunningX64}
    MessageBox MB_OK "Windows x64 required."
    Abort
  ${EndIf}
  !insertmacro MUI_LANGDLL_DISPLAY
FunctionEnd
Section
  SetShellVarContext current
  SetOutPath "$INSTDIR"
  File "dist\DrunkDeer-Studio.exe"
  WriteUninstaller "$INSTDIR\Uninstall.exe"
  CreateShortcut "$SMPROGRAMS\DrunkDeer Studio.lnk" "$INSTDIR\DrunkDeer-Studio.exe"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\DrunkDeerStudio" "DisplayName" "DrunkDeer Studio"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\DrunkDeerStudio" "DisplayIcon" "$INSTDIR\DrunkDeer-Studio.exe"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\DrunkDeerStudio" "UninstallString" '"$INSTDIR\Uninstall.exe"'
SectionEnd
Section "Uninstall"
  SetShellVarContext current
  Delete "$SMPROGRAMS\DrunkDeer Studio.lnk"
  Delete "$INSTDIR\DrunkDeer-Studio.exe"
  Delete "$INSTDIR\DrunkDeer-Studio.previous.exe"
  Delete "$INSTDIR\DrunkDeer-Studio.previous.sha256"
  Delete "$INSTDIR\Uninstall.exe"
  DeleteRegKey HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\DrunkDeerStudio"
  RMDir "$INSTDIR"
SectionEnd
