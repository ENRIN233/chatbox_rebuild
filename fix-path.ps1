# Chatbox - Restore User PATH
# Run as Administrator: Right-click -> Run with PowerShell

$userPaths = @(
    "$env:USERPROFILE\.cargo\bin",
    "$env:USERPROFILE\AppData\Local\Programs\Trae CN\bin",
    "$env:USERPROFILE\AppData\Local\Programs\Python\Launcher",
    "$env:USERPROFILE\AppData\Local\Microsoft\WindowsApps",
    "$env:USERPROFILE\AppData\Local\Programs\Microsoft VS Code\bin",
    "$env:USERPROFILE\.dotnet\tools",
    "$env:USERPROFILE\AppData\Local\Programs\MiKTeX\miktex\bin\x64",
    "$env:USERPROFILE\AppData\Local\Pandoc",
    "$env:USERPROFILE\AppData\Roaming\npm",
    "$env:USERPROFILE\.dotnet\tools"
)

$currentPath = [Environment]::GetEnvironmentVariable("Path", "User")
$existingItems = $currentPath -split ';' | ForEach-Object { $_.Trim() } | Where-Object { $_ -ne '' }

$allItems = @()
foreach ($item in $existingItems) {
    if ($item -and $allItems -notcontains $item) {
        $allItems += $item
    }
}

foreach ($newPath in $userPaths) {
    if ($allItems -notcontains $newPath) {
        $allItems += $newPath
    }
}

$javaBin = "$env:JAVA_HOME\bin"
if ($env:JAVA_HOME -and $allItems -notcontains $javaBin) {
    $allItems += $javaBin
}

$newPathValue = $allItems -join ';'
[Environment]::SetEnvironmentVariable("Path", $newPathValue, "User")

Write-Host "DONE - PATH restored successfully" -ForegroundColor Green
Write-Host ""
Write-Host "Close ALL terminal windows, then reopen and verify:" -ForegroundColor Yellow
Write-Host '  claude --version' -ForegroundColor White
Write-Host '  codex --version' -ForegroundColor White