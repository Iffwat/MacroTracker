# Starts MySQL when it is off, starts Macro Tracker, and opens it in the browser. Closing this window stops the app.
$ErrorActionPreference = 'Stop'
$port = 8000
$url = "http://localhost:$port"
$root = Split-Path $PSScriptRoot -Parent
$laragon = 'C:\laragon'
$Host.UI.RawUI.WindowTitle = 'Macro Tracker (close this window to stop the app)'

function Show-Problem($message) {
    Add-Type -AssemblyName System.Windows.Forms
    [void][System.Windows.Forms.MessageBox]::Show($message, 'Macro Tracker', 'OK', 'Warning')
    exit 1
}

function Test-Port($number) {
    [Net.NetworkInformation.IPGlobalProperties]::GetIPGlobalProperties().GetActiveTcpListeners().Port -contains $number
}

function Wait-Until($seconds, $check) {
    $end = (Get-Date).AddSeconds($seconds)
    while ((Get-Date) -lt $end) {
        if (& $check) { return $true }
        Start-Sleep -Milliseconds 300
    }
    return $false
}

function Find-Program($name, $folder) {
    $command = Get-Command $name -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($command) { return $command.Source }
    Get-ChildItem $folder -Recurse -Depth 2 -Filter $name -ErrorAction SilentlyContinue | Select-Object -Last 1 -ExpandProperty FullName
}

function Test-App {
    try { (Invoke-WebRequest "http://127.0.0.1:$port/login" -UseBasicParsing -TimeoutSec 5).Content -match 'Macro Tracker' } catch { $false }
}

try {
    if (-not (Test-Port 3306)) {
        Write-Host 'Starting MySQL...'
        $mysqld = Find-Program 'mysqld.exe' "$laragon\bin\mysql"
        if (-not $mysqld) { Show-Problem 'MySQL was not found. Open Laragon, click Start All, then try again.' }
        Start-Process $mysqld -WindowStyle Hidden
        if (-not (Wait-Until 40 { Test-Port 3306 })) { Show-Problem 'MySQL did not start. Open Laragon, click Start All, then try again.' }
    }

    if (Test-Port $port) {
        if (-not (Test-App)) { Show-Problem "Another program is using port $port, or the app is not answering. Close it, then try again." }
        Start-Process $url
        exit
    }

    $php = Find-Program 'php.exe' "$laragon\bin\php"
    if (-not $php) { Show-Problem 'PHP was not found. Check that Laragon is installed.' }
    Write-Host 'Starting Macro Tracker...'
    $server = Start-Process $php -ArgumentList 'artisan', 'serve', "--port=$port" -WorkingDirectory $root -NoNewWindow -PassThru
    if (-not (Wait-Until 30 { $server.HasExited -or (Test-App) }) -or $server.HasExited) {
        if (-not $server.HasExited) { taskkill /PID $server.Id /T /F | Out-Null }
        Show-Problem 'Macro Tracker did not start. Check that MySQL is running in Laragon, then try again.'
    }
    Start-Process $url
    Write-Host "`nMacro Tracker is running at $url`nClose this window to stop it.`n"
    $server.WaitForExit()
} catch {
    Show-Problem "Macro Tracker could not start: $($_.Exception.Message)"
}
