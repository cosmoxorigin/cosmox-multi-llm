# Cosmox Windows updates

Cosmox checks GitHub seven seconds after startup. The tray option controls additional hourly checks while running. The small sidebar refresh icon checks manually. Newer stable releases with a matching installer and signature download automatically. After verification a 30-second countdown starts. Restart now installs immediately. Pause restart stops the countdown until you restart or quit. Save work before starting Cosmox if a mandatory update is expected. Network and signature failures allow retry or close. The local gateway can continue running while the update dialog is open. The installer backs up the database and reopens the app on success. Earlier clients keep their previous update policy until upgraded.

## First release from this PC

The app trusts desktop/release-public.xml. Its private counterpart is encrypted for the current Windows user in %LOCALAPPDATA%\CosmoxSigning\release.dpapi. Do not commit the private key. Retain access to this Windows account. Losing the key requires a manually distributed trust update. The detached RSA signature is separate from Windows Authenticode.

1. Use system fonts. Keep private font binaries out of the release. Review all project changes including new files before pushing. Exclude local data, signing secrets and environment files.
2. Use the repository's Releases page. Create tag v1.0.9 from the reviewed source. Attach Cosmox-Multi-LLM-Setup-1.0.9-x64.exe and Cosmox-Multi-LLM-Setup-1.0.9-x64.exe.sig together. Publish as a stable latest release. A 1.0.9 client will only offer a higher version.
3. For a local build use PowerShell 7 on Windows x64, Node 24, Python with Pillow and Inno Setup 6. Run npm ci, npm run build -w server, npm run build -w client, python desktop/artwork.py and ./desktop/installer.ps1 -Compiler 'C:\Program Files (x86)\Inno Setup 6\ISCC.exe'. Sign the final unchanged EXE with ./desktop/sign.ps1 -Installer <path>. Never sign an unreviewed binary.

## GitHub Actions

Configure the release environment with required reviewers and protected tags. To allow automated signing, install GitHub CLI, authenticate as a repository administrator and run ./desktop/sign.ps1 -ConfigureGitHub from the original Windows account. This explicitly uploads the signing key as the COSMOX_RELEASE_RSA environment secret. Only grant this access to trusted release workflows. The local signing option keeps the key offline.

Change desktop/version.txt to the next three-part version, for example 1.0.10. Commit the reviewed changes and push a matching v1.0.10 tag. The Windows release workflow builds an artifact. With signing configured, approve the release job, review the resulting draft and publish. Without the secret the draft job stops. Sign the reviewed build locally and upload both files manually. The updater ignores drafts and prereleases.

## Recovery

Setup copies cosmox.db and its WAL when present to server\data\backups under the installation directory before upgrading. These files may contain credentials. Keep them private. If setup fails, reinstall the last trusted version. Restore the matching database and WAL only with the gateway stopped and after preserving the current files. There is no automatic rollback of migrated databases.
