# Met "Ma vie" et "Second cerveau" sur le Bureau et dans le menu Demarrer. Aucun droit administrateur.
# Pour les retirer : supprimer les raccourcis.
& {
  $ErrorActionPreference = 'Stop'
  [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor 3072
  $site = 'https://mmalaisse.github.io/vie-hub'
  $dossier = Join-Path $env:LOCALAPPDATA 'MaVie'
  New-Item -ItemType Directory -Force $dossier | Out-Null

  # Le navigateur habituel, pour retrouver les notes deja enregistrees dedans
  $exe = $null
  try {
    $id = (Get-ItemProperty 'HKCU:\Software\Microsoft\Windows\Shell\Associations\UrlAssociations\https\UserChoice').ProgId
    $cmd = (Get-ItemProperty "Registry::HKEY_CLASSES_ROOT\$id\shell\open\command").'(default)'
    if ($cmd -match '^"([^"]+\.exe)"' -and (Split-Path $Matches[1] -Leaf) -match '^(chrome|msedge|brave|vivaldi)\.exe$') { $exe = $Matches[1] }
  } catch { }

  $shell = New-Object -ComObject WScript.Shell
  $apps = @(
    @{ nom = 'Ma vie'; icone = 'ma-vie.ico'; page = "$site/hub/" },
    @{ nom = 'Second cerveau'; icone = 'second-cerveau.ico'; page = "$site/cerveau/" }
  )
  foreach ($a in $apps) {
    $ico = Join-Path $dossier $a.icone
    Invoke-WebRequest "$site/pc/$($a.icone)" -OutFile $ico -UseBasicParsing
    foreach ($d in [Environment]::GetFolderPath('Desktop'), [Environment]::GetFolderPath('Programs')) {
      $r = $shell.CreateShortcut((Join-Path $d "$($a.nom).lnk"))
      if ($r.TargetPath -notlike '*conhost.exe') {   # l'app PC du second cerveau, si elle est installee, est gardee
        if ($exe) { $r.TargetPath = $exe; $r.Arguments = "--app=$($a.page)" }
        else { $r.TargetPath = "$env:WINDIR\explorer.exe"; $r.Arguments = "`"$($a.page)`"" }
      }
      $r.IconLocation = "$ico,0"
      $r.Description = $a.nom
      $r.Save()
    }
  }
  'C''est fait : "Ma vie" et "Second cerveau" sont sur ton Bureau.'
}
