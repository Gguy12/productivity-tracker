# toolchain-bundle download

`toolchain-bundle.zip` (883 MB) split into 90 MB parts so GitHub would accept it.
Download every `part_NN` file, then join them back into the zip.

## Join (Linux/macOS)
    cat part_* > toolchain-bundle.zip

## Join (Windows PowerShell)
    cmd /c copy /b (($(0..99 | %{ 'part_{0:D2}' -f $_ }) -join '+')) toolchain-bundle.zip
(or in cmd: copy /b part_00+part_01+part_02+... toolchain-bundle.zip)

## Verify
Whole zip SHA-256: 57dbe27628ed47339f8d060b55571c8adfa47a713e41ac915a499bddee82581d
Per-part hashes are in SHA256SUMS.

Then unzip; see MANIFEST.txt inside for tool versions and their hashes.
