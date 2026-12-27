; AutomationCenter NSIS include.
; Writes the installer language LCID ($LANGUAGE: 1055 = tr, 1033/2057 = en) to
; HKCU\Software\AutomationCenter\InstallerLanguage. The app reads this value on
; first launch (src/main/infra/installerLocale.ts).
!macro customInstall
  WriteRegStr HKCU "Software\AutomationCenter" "InstallerLanguage" "$LANGUAGE"
!macroend

!macro customUnInstall
  DeleteRegKey HKCU "Software\AutomationCenter"
!macroend
