#ifndef AppVer
#define AppVer FileRead(FileOpen("version.txt"))
#endif
[Setup]
AppId=Cosmox.MultiLLM.Desktop
AppName=Cosmox Multi LLM
AppVersion={#AppVer}
AppPublisher=Cosmox
DefaultDirName={localappdata}\Programs\Cosmox Multi LLM
PrivilegesRequired=lowest
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
DisableProgramGroupPage=yes
WizardStyle=modern
WizardResizable=no
WizardSizePercent=100
WizardSmallImageFile=header.bmp
WizardImageFile=side.bmp
WizardImageStretch=yes
DisableReadyPage=yes
DisableDirPage=no
SetupIconFile=Cosmox.ico
UninstallDisplayIcon={app}\Cosmox.exe
OutputDir=..\dist
OutputBaseFilename=Cosmox-Multi-LLM-Setup-{#AppVer}-x64
Compression=lzma2/fast
SolidCompression=yes
CloseApplications=no
[Tasks]
Name: desktopicon; Description: "Create a desktop shortcut"
[Files]
Source: "{#Payload}\*"; DestDir: "{app}"; Flags: recursesubdirs ignoreversion
[Icons]
Name: "{userprograms}\Cosmox Multi LLM"; Filename: "{app}\Cosmox.exe"
Name: "{userdesktop}\Cosmox Multi LLM"; Filename: "{app}\Cosmox.exe"; Tasks: desktopicon
[Run]
Filename: "{app}\Cosmox.exe"; Description: "Open Cosmox Multi LLM"; Flags: nowait postinstall skipifsilent
Filename: "{app}\Cosmox.exe"; Flags: nowait skipifnotsilent; Check: IsDesktopUpdate
[UninstallRun]
Filename: "{app}\Cosmox.exe"; Parameters: "--stop"; Flags: runhidden waituntilterminated; RunOnceId: StopGateway
[UninstallDelete]
Type: files; Name: "{app}\gateway.port"
[Messages]
SetupWindowTitle=Cosmox Multi LLM
DiskSpaceMBLabel=[mb] MB required
SelectDirBrowseLabel=Install location
ButtonInstall=&Install Cosmox
FinishedHeadingLabel=Cosmox is ready
FinishedLabel=Your local gateway will choose an available port automatically. You can copy the API URL from the system tray.
[LangOptions]
DialogFontName=Segoe UI
DialogFontSize=10
[Code]
var
  Shortcut: TNewCheckBox;
  Hint, Storage, Port: TNewStaticText;
  Card, Action, Track, Fill: TPanel;
  InstallTitle, PercentText, StageText, FooterText: TNewStaticText;

function ProgressText(Y, FontSize: Integer; Value: String): TNewStaticText;
begin
  Result := TNewStaticText.Create(WizardForm);
  Result.Parent := WizardForm.InstallingPage;
  Result.Top := ScaleY(Y);
  Result.Caption := Value;
  Result.Font.Size := FontSize;
  Result.Font.Color := $514E49;
end;

procedure CurInstallProgressChanged(CurProgress, MaxProgress: Integer);
var
  P: Integer;
begin
  if MaxProgress <= 0 then Exit;
  P := Round(100.0 * CurProgress / MaxProgress);
  if (P >= 100) and (CurProgress < MaxProgress) then P := 99;
  PercentText.Caption := IntToStr(P) + '%';
  PercentText.Left := Track.Width - PercentText.Width;
  Fill.Width := Round(Track.Width * 1.0 * CurProgress / MaxProgress);
  if CurProgress = MaxProgress then StageText.Caption := 'Finishing setup...'
  else StageText.Caption := 'Installing application files...';
end;

function IsDesktopUpdate: Boolean;
begin
  Result := ExpandConstant('{param:COSMOXUPDATE|0}') = '1';
end;

procedure InstallClick(Sender: TObject);
begin
  if WizardForm.NextButton.Enabled then WizardForm.NextButton.OnClick(WizardForm.NextButton);
end;

function Detail(X,Y: Integer; Value: String; Heading: Boolean): TNewStaticText;
begin
  Result := TNewStaticText.Create(WizardForm);
  Result.Parent := Card;
  Result.Left := X;
  Result.Top := ScaleY(Y);
  Result.Caption := Value;
  Result.Font.Color := $45494F;
  if Heading then begin
    Result.Font.Name := 'Segoe UI Semibold';
    Result.Font.Size := 11;
    Result.Font.Color := $1F2122;
  end;
end;

procedure InitializeWizard;
var
  BannerHeight, H: Integer;
begin
  WizardForm.ClientWidth := ScaleX(556);
  WizardForm.ClientHeight := ScaleY(390);
  WizardForm.Color := $F4F5F6;
  WizardForm.PageNameLabel.Hide;
  WizardForm.PageDescriptionLabel.Hide;
  WizardForm.WizardSmallBitmapImage.SetBounds(0,0,WizardForm.ClientWidth,WizardForm.ClientWidth * 132 div 600);
  BannerHeight := WizardForm.WizardSmallBitmapImage.Height;
  WizardForm.MainPanel.Height := BannerHeight;
  WizardForm.Bevel1.Top := BannerHeight;
  H := WizardForm.Bevel.Top - BannerHeight - ScaleY(40);
  WizardForm.InnerNotebook.SetBounds(ScaleX(32),BannerHeight+ScaleY(23),WizardForm.ClientWidth-ScaleX(64),H);
  WizardForm.SelectDirBitmapImage.Hide;
  WizardForm.SelectDirLabel.Hide;
  with WizardForm.SelectDirBrowseLabel do begin
    SetBounds(0,0,WizardForm.InnerNotebook.Width,ScaleY(32));
    Font.Size := 13;
    Font.Color := $1F2122;
  end;
  WizardForm.DirEdit.SetBounds(0,ScaleY(34),WizardForm.InnerNotebook.Width-ScaleX(90),ScaleY(28));
  WizardForm.DirBrowseButton.SetBounds(WizardForm.InnerNotebook.Width-ScaleX(82),ScaleY(32),ScaleX(82),ScaleY(32));
  Shortcut := TNewCheckBox.Create(WizardForm);
  Shortcut.Parent := WizardForm.SelectDirPage;
  Shortcut.SetBounds(0,ScaleY(72),WizardForm.InnerNotebook.Width,ScaleY(27));
  Shortcut.Caption := 'Create a desktop shortcut';
  Shortcut.Checked := True;
  Card := TPanel.Create(WizardForm);
  Card.Parent := WizardForm.SelectDirPage;
  Card.SetBounds(0,ScaleY(112),WizardForm.InnerNotebook.Width,ScaleY(57));
  Card.ParentBackground := False; Card.BevelOuter := bvNone;
  Card.Color := $F0F2F5;
  Storage := Detail(ScaleX(15),9,'Disk space',True);
  WizardForm.DiskSpaceLabel.Parent := Card;
  WizardForm.DiskSpaceLabel.SetBounds(ScaleX(15),ScaleY(30),Card.Width div 2-ScaleX(15),ScaleY(24));
  WizardForm.DiskSpaceLabel.Font.Color := $45494F;
  Port := Detail(Card.Width div 2,9,'Automatic port',True);
  Hint := Detail(Card.Width div 2,30,'Starts at 3001 and skips busy ports',False);
  WizardForm.CancelButton.SetBounds(ScaleX(32),WizardForm.Bevel.Top+ScaleY(9),ScaleX(82),ScaleY(30));
  WizardForm.NextButton.SetBounds(WizardForm.ClientWidth-ScaleX(170),WizardForm.CancelButton.Top,ScaleX(138),ScaleY(30));
  Action := TPanel.Create(WizardForm);
  Action.Parent := WizardForm;
  Action.SetBounds(WizardForm.NextButton.Left,WizardForm.NextButton.Top,WizardForm.NextButton.Width,WizardForm.NextButton.Height);
  Action.ParentBackground := False; Action.BevelOuter := bvNone;
  Action.Color := $242526;
  Action.Font.Color := clWhite;
  Action.Font.Name := 'Segoe UI Semibold';
  Action.Font.Size := 11;
  Action.Cursor := crHand;
  Action.Caption := 'Install Cosmox';
  Action.OnClick := @InstallClick;
  WizardForm.StatusLabel.Hide;
  WizardForm.FilenameLabel.Hide;
  WizardForm.ProgressGauge.Hide;
  InstallTitle := ProgressText(15,16,'Installing Cosmox Multi LLM');
  InstallTitle.Font.Name := 'Segoe UI Semibold';
  InstallTitle.Font.Color := $242322;
  PercentText := ProgressText(15,16,'0%');
  PercentText.Font.Color := $242322;
  StageText := ProgressText(52,11,'Preparing your workspace...');
  Track := TPanel.Create(WizardForm);
  Track.Parent := WizardForm.InstallingPage;
  Track.ParentBackground := False;
  Track.BevelOuter := bvNone;
  Track.Color := $E9EBEE;
  Track.SetBounds(0,ScaleY(87),WizardForm.InnerNotebook.Width,ScaleY(6));
  Fill := TPanel.Create(WizardForm);
  Fill.Parent := Track;
  Fill.ParentBackground := False;
  Fill.BevelOuter := bvNone;
  Fill.Color := $252627;
  Fill.SetBounds(0,0,0,Track.Height);
  PercentText.Left := Track.Width - PercentText.Width;
  FooterText := ProgressText(119,10,'Keep this window open until setup is complete.');
  WizardForm.BackButton.Left := WizardForm.NextButton.Left-WizardForm.BackButton.Width-ScaleX(10);
end;
function ShouldSkipPage(PageID: Integer): Boolean;
begin
  Result := PageID = wpSelectTasks;
end;
function NextButtonClick(PageID: Integer): Boolean;
begin
  Result := True;
  if (PageID = wpSelectDir) and not WizardSilent then begin
    if Shortcut.Checked then WizardSelectTasks('desktopicon')
    else WizardSelectTasks('!desktopicon');
  end;
end;

function PrepareToInstall(var NeedsRestart: Boolean): String;
var
  Code: Integer;
  DB, Backup: String;
begin
  Result := '';
  if FileExists(ExpandConstant('{app}\Cosmox.exe')) then
    if not Exec(ExpandConstant('{app}\Cosmox.exe'), '--stop', '', SW_HIDE, ewWaitUntilTerminated, Code) or (Code <> 0) then
      Result := 'Please quit Cosmox from the system tray and retry.';
  DB := ExpandConstant('{app}\server\data\cosmox.db');
  if (Result = '') and FileExists(DB) then begin
    Backup := ExpandConstant('{app}\server\data\backups\') + GetDateTimeString('yyyymmdd-hhnnss', '-', '-') + '\';
    if not ForceDirectories(Backup) or not FileCopy(DB, Backup + 'cosmox.db', True) then
      Result := 'Could not back up your database. Check disk space and retry.'
    else if FileExists(DB + '-wal') and not FileCopy(DB + '-wal', Backup + 'cosmox.db-wal', True) then
      Result := 'Could not back up the database log. Retry setup.';
  end;
end;

procedure CurUninstallStepChanged(Step: TUninstallStep);
var
  Value: String;
begin
  if Step = usUninstall then
    if RegQueryStringValue(HKCU,'Software\Microsoft\Windows\CurrentVersion\Run','CosmoxMultiLLM',Value) then
      if CompareText(Value,ExpandConstant('"{app}\Cosmox.exe" --tray')) = 0 then
        RegDeleteValue(HKCU,'Software\Microsoft\Windows\CurrentVersion\Run','CosmoxMultiLLM');
end;

procedure CurPageChanged(PageID: Integer);
begin
  Action.Visible := PageID = wpSelectDir;
  if PageID = wpSelectDir then begin
    Action.BringToFront;
    WizardForm.NextButton.Caption := '&Install Cosmox';
    WizardForm.DirEdit.SelStart := 0;
    WizardForm.DirEdit.SelLength := 0;
    WizardForm.ActiveControl := WizardForm.NextButton;
  end;
end;
