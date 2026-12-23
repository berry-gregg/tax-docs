; Per-user installer. Build: bun run build:windows, then ISCC packaging\tax-docs.iss. Output: build\installer\TaxDocs-Setup.exe
#define Exe "..\build\windows\TaxDocs.exe"
#define Version GetVersionNumbersString(Exe)
#define Version Copy(Version, 1, RPos(".", Version) - 1)

[Setup]
AppId={{6E0E2B5D-0C2C-4E0B-9B57-5C5B6C0F7A31}
AppName=Tax Docs
AppVersion={#Version}
AppPublisher=berry-gregg
AppPublisherURL=https://github.com/berry-gregg/tax-docs
AppSupportURL=https://github.com/berry-gregg/tax-docs/issues
DefaultDirName={localappdata}\Programs\TaxDocs
DisableDirPage=yes
DisableProgramGroupPage=yes
PrivilegesRequired=lowest
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
MinVersion=10.0
OutputDir=..\build\installer
OutputBaseFilename=TaxDocs-Setup
SetupIconFile=..\build\tax-docs.ico
UninstallDisplayIcon={app}\TaxDocs.exe
WizardStyle=modern
Compression=lzma2
SolidCompression=yes
CloseApplications=no

[Tasks]
Name: desktopicon; Description: "Add a desktop shortcut"; Flags: unchecked

[InstallDelete]
; Client files have hashed names, so an upgrade would otherwise leave the old ones behind.
Type: filesandordirs; Name: "{app}\web"

[Files]
Source: "..\build\windows\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs

[Icons]
Name: "{autoprograms}\Tax Docs"; Filename: "{app}\TaxDocs.exe"
Name: "{autodesktop}\Tax Docs"; Filename: "{app}\TaxDocs.exe"; Tasks: desktopicon

[Run]
Filename: "{app}\TaxDocs.exe"; Description: "Open Tax Docs"; Flags: nowait postinstall skipifsilent

[UninstallRun]
Filename: "{app}\TaxDocs.exe"; Parameters: "--forget-key"; Flags: runhidden; RunOnceId: "key"

[Code]
{ Stops only the copy in this install folder, including its database. }
procedure StopApp;
var
  Folder: String;
  Code: Integer;
begin
  Folder := ExpandConstant('{app}\');
  StringChangeEx(Folder, '''', '''''', True);
  Exec('powershell.exe', '-NoProfile -ExecutionPolicy Bypass -Command "Get-Process TaxDocs, mongod -ErrorAction SilentlyContinue | Where-Object { $_.Path -and $_.Path.StartsWith(''' + Folder + ''', ''OrdinalIgnoreCase'') } | Stop-Process -Force -PassThru | Wait-Process -Timeout 15"', '', SW_HIDE, ewWaitUntilTerminated, Code);
end;

procedure CurStepChanged(CurStep: TSetupStep);
begin
  if CurStep = ssInstall then StopApp;
end;

{ Client documents are kept unless the person says otherwise; a silent uninstall always keeps them. }
procedure CurUninstallStepChanged(CurUninstallStep: TUninstallStep);
var
  Data: String;
begin
  if CurUninstallStep = usUninstall then StopApp;
  if CurUninstallStep = usPostUninstall then
  begin
    Data := ExpandConstant('{localappdata}\TaxDocs');
    if DirExists(Data) and (SuppressibleMsgBox('Also delete your Tax Docs data?' + #13#10#13#10 + 'This permanently deletes every client, uploaded document and export in:' + #13#10 + Data, mbConfirmation, MB_YESNO or MB_DEFBUTTON2, IDNO) = IDYES) then
      DelTree(Data, True, True, True);
  end;
end;
