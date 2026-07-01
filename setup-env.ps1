# Chatbox Android environment setup
# Run as Administrator in PowerShell

Write-Host ""
Write-Host "Setting up Chatbox Android environment variables..." -ForegroundColor Green

# 1. JAVA_HOME
[Environment]::SetEnvironmentVariable("JAVA_HOME", "E:\", "User")
Write-Host "  JAVA_HOME = E:\" -ForegroundColor Green

# 2. ANDROID_HOME
$sdkPath = "$env:USERPROFILE\AppData\Local\Android\Sdk"
[Environment]::SetEnvironmentVariable("ANDROID_HOME", $sdkPath, "User")
Write-Host "  ANDROID_HOME = $sdkPath" -ForegroundColor Green

# 3. Add JAVA_HOME\bin and SDK tools to User PATH
$userPath = [Environment]::GetEnvironmentVariable("Path", "User")
$additions = @("%JAVA_HOME%\bin", "%ANDROID_HOME%\platform-tools", "%ANDROID_HOME%\tools")
foreach ($add in $additions) {
    if ($userPath -notlike "*$add*") {
        $userPath = "$userPath;$add"
        Write-Host "  Added to PATH: $add" -ForegroundColor Green
    }
}
[Environment]::SetEnvironmentVariable("Path", $userPath, "User")

Write-Host ""
Write-Host "Environment setup complete!" -ForegroundColor Green
Write-Host "Close ALL terminal windows and reopen to apply changes." -ForegroundColor Yellow
Write-Host ""
Write-Host "Then build APK with:" -ForegroundColor Cyan
Write-Host "  export JAVA_HOME='/e' && export PATH=`"`$JAVA_HOME/bin:`$PATH`"" -ForegroundColor White
Write-Host "  cd /e/Github/chatbox/android && ./gradlew assembleDebug" -ForegroundColor White