# FX Lab 安裝腳本（開發模式）
# 1. 開啟 CEP 除錯模式，讓 AE 載入未簽名的擴充功能
# 2. 把 FXLab 資料夾複製到使用者的 CEP extensions 資料夾

$src  = Join-Path $PSScriptRoot "FXLab"
$dest = Join-Path $env:APPDATA "Adobe\CEP\extensions\FXLab"

foreach ($v in 9..12) {
    $key = "HKCU:\Software\Adobe\CSXS.$v"
    if (-not (Test-Path $key)) { New-Item -Path $key -Force | Out-Null }
    Set-ItemProperty -Path $key -Name "PlayerDebugMode" -Value "1" -Type String
}
Write-Host "已開啟 PlayerDebugMode (CSXS.9 ~ CSXS.12)"

if (Test-Path $dest) { Remove-Item $dest -Recurse -Force -Confirm:$false }
New-Item -ItemType Directory -Force (Split-Path $dest) | Out-Null
Copy-Item $src $dest -Recurse
Write-Host "已安裝到 $dest"
Write-Host "請重新啟動 After Effects，然後從 視窗 > 擴充功能 > FX Lab 開啟。"
