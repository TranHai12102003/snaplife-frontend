# Mở Windows Firewall 1 lần duy nhất cho SnapLife (port 5000 Backend + port 8081 Expo Metro)
# Áp dụng cho MỌI loại mạng Wi-Fi (Private, Public, Domain) để đổi Wi-Fi không bị chặn lại.

$isAdmin = ([Security.Principal.WindowsPrincipal] [Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole(
    [Security.Principal.WindowsBuiltInRole]::Administrator
)

if (-not $isAdmin) {
    Write-Host "Đang yêu cầu quyền Administrator để mở Firewall (port 5000, 8081)..." -ForegroundColor Yellow
    Start-Process powershell -Verb RunAs -ArgumentList "-NoProfile -ExecutionPolicy Bypass -File `"$PSCommandPath`""
    exit 0
}

$ruleName = "SnapLife Dev Ports (5000, 8081)"
$existing = Get-NetFirewallRule -DisplayName $ruleName -ErrorAction SilentlyContinue
if ($existing) {
    Remove-NetFirewallRule -DisplayName $ruleName
}

New-NetFirewallRule `
    -DisplayName $ruleName `
    -Direction Inbound `
    -Protocol TCP `
    -LocalPort 5000,8081 `
    -Profile Any `
    -Action Allow | Out-Null

Write-Host ""
Write-Host "✓ Đã mở Firewall thành công cho port 5000 (Backend) và 8081 (Expo Metro) trên mọi mạng Wi-Fi!" -ForegroundColor Green
Write-Host "Từ giờ bạn có thể dùng 'npm run dev:lan' siêu nhanh ở mọi Wi-Fi (hoặc 'npm run dev' khi dùng 4G/quán cafe)." -ForegroundColor Cyan
Write-Host ""
Read-Host "Nhấn Enter để đóng cửa sổ này"
