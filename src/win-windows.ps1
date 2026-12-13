# 枚举当前可见的顶层窗口矩形（用于把积雪堆在其它窗口顶部）
# 输出：JSON 数组 [{x,y,w,h,title,cls}]，坐标基于主屏物理像素，原点左上
$ErrorActionPreference = 'Stop'

Add-Type -Namespace SnowTale -Name Win -MemberDefinition @'
[DllImport("user32.dll")] public static extern bool EnumWindows(EnumProc lpEnumFunc, System.IntPtr lParam);
public delegate bool EnumProc(System.IntPtr hWnd, System.IntPtr lParam);
[DllImport("user32.dll")] public static extern bool IsWindowVisible(System.IntPtr hWnd);
[DllImport("user32.dll")] public static extern bool IsIconic(System.IntPtr hWnd);
[DllImport("user32.dll")] public static extern int GetWindowTextLength(System.IntPtr hWnd);
[DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern int GetWindowText(System.IntPtr hWnd, System.Text.StringBuilder s, int n);
[DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern int GetClassName(System.IntPtr hWnd, System.Text.StringBuilder s, int n);
[DllImport("user32.dll")] public static extern bool GetWindowRect(System.IntPtr hWnd, out RECT r);
[DllImport("dwmapi.dll")] public static extern int DwmGetWindowAttribute(System.IntPtr hWnd, int attr, out RECT r, int size);
[DllImport("user32.dll")] public static extern IntPtr GetWindowLongPtr(IntPtr hWnd, int index);
[DllImport("user32.dll")] public static extern IntPtr GetParent(System.IntPtr hWnd);
public struct RECT { public int Left; public int Top; public int Right; public int Bottom; }
'@ -Language CSharp

$list = New-Object System.Collections.ArrayList
$callback = [SnowTale.Win+EnumProc]{
  param($hWnd, $lParam)
  try {
    if (-not [SnowTale.Win]::IsWindowVisible($hWnd)) { return $true }
    if ([SnowTale.Win]::IsIconic($hWnd)) { return $true }
    if ([SnowTale.Win]::GetParent($hWnd) -ne [IntPtr]::Zero) { return $true }
    $len = [SnowTale.Win]::GetWindowTextLength($hWnd)
    if ($len -le 0) { return $true }
    $sb = New-Object System.Text.StringBuilder 512
    [void][SnowTale.Win]::GetWindowText($hWnd, $sb, 512)
    $title = $sb.ToString()
    $clsSb = New-Object System.Text.StringBuilder 256
    [void][SnowTale.Win]::GetClassName($hWnd, $clsSb, 256)
    $cls = $clsSb.ToString()
    if ($cls -in @('Progman','WorkerW','Shell_TrayWnd','NotifyIconOverflowWindow','Windows.UI.Core.CoreWindow')) { return $true }

    $r = New-Object SnowTale.Win+RECT
    $DWMWA_EXTENDED_FRAME_BOUNDS = 9
    $ok = $false
    try {
      $ok = ([SnowTale.Win]::DwmGetWindowAttribute($hWnd, $DWMWA_EXTENDED_FRAME_BOUNDS, [ref]$r, 16) -eq 0)
    } catch { $ok = $false }
    if (-not $ok) { [void][SnowTale.Win]::GetWindowRect($hWnd, [ref]$r) }
    $w = $r.Right - $r.Left
    $h = $r.Bottom - $r.Top
    if ($w -lt 160 -or $h -lt 80) { return $true }
    [void]$list.Add([pscustomobject]@{ x = $r.Left; y = $r.Top; w = $w; h = $h; title = $title; cls = $cls })
  } catch { }
  return $true
}
[void][SnowTale.Win]::EnumWindows($callback, [IntPtr]::Zero)
$list | ConvertTo-Json -Compress -Depth 3
