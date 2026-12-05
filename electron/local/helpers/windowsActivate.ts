import { execFile } from 'node:child_process'
import { promisify } from 'node:util'

const execFileAsync = promisify(execFile)

const ACTIVATE_SCRIPT = `
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$ErrorActionPreference = 'SilentlyContinue'
Add-Type @"
using System;
using System.Text;
using System.Collections.Generic;
using System.Runtime.InteropServices;
public class AgentOsWindowActivator {
  private delegate bool EnumProc(IntPtr hWnd, IntPtr lParam);
  [StructLayout(LayoutKind.Sequential)]
  private struct RECT { public int Left; public int Top; public int Right; public int Bottom; }
  [DllImport("user32.dll")] private static extern bool EnumWindows(EnumProc cb, IntPtr lParam);
  [DllImport("user32.dll")] private static extern int GetWindowText(IntPtr hWnd, StringBuilder text, int count);
  [DllImport("user32.dll")] private static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint pid);
  [DllImport("user32.dll")] private static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);
  [DllImport("user32.dll")] private static extern bool SetForegroundWindow(IntPtr hWnd);
  [DllImport("user32.dll")] private static extern bool GetWindowRect(IntPtr hWnd, out RECT rect);

  public static int Activate(int[] targetPids) {
    var set = new HashSet<int>(targetPids);
    var handles = new List<IntPtr>();
    EnumWindows(delegate(IntPtr h, IntPtr l) {
      uint pid;
      GetWindowThreadProcessId(h, out pid);
      if (!set.Contains((int)pid)) return true;
      var sb = new StringBuilder(512);
      GetWindowText(h, sb, 512);
      var title = sb.ToString();
      if (string.IsNullOrEmpty(title) || title == "Default IME" || title == "MSCTFIME UI") return true;
      RECT rect;
      GetWindowRect(h, out rect);
      if (rect.Right - rect.Left < 200 || rect.Bottom - rect.Top < 120) return true;
      handles.Add(h);
      return true;
    }, IntPtr.Zero);
    foreach (var handle in handles) {
      ShowWindow(handle, 9);
      ShowWindow(handle, 5);
      SetForegroundWindow(handle);
    }
    return handles.Count;
  }
}
"@
$exe = '__EXE__'
$root = '__ROOT__'
$ids = @()
for ($attempt = 0; $attempt -lt 6; $attempt++) {
  $ids = @(Get-Process | Where-Object {
    $path = ''
    try { $path = [string]$_.Path } catch { $path = '' }
    if (-not $path) { return $false }
    if ($exe -and ($path -ieq $exe)) { return $true }
    if ($root -and $path.StartsWith($root, [System.StringComparison]::OrdinalIgnoreCase)) { return $true }
    return $false
  } | Select-Object -ExpandProperty Id)
  if ($ids.Count -eq 0) {
    $baseName = [System.IO.Path]::GetFileNameWithoutExtension($exe)
    if ($baseName) {
      $ids = @(Get-Process -Name $baseName | Select-Object -ExpandProperty Id)
    }
  }
  if ($ids.Count -gt 0) {
    $shown = [AgentOsWindowActivator]::Activate([int[]]$ids)
    if ($shown -gt 0) { Write-Output $shown; exit 0 }
  }
  Start-Sleep -Milliseconds 400
}
Write-Output 0
`

function psQuote(value: string): string {
  return String(value ?? '').replace(/'/g, "''")
}

export async function activateAppWindows(executable: string, installPath = ''): Promise<number> {
  if (process.platform !== 'win32' || !executable) return 0
  const script = ACTIVATE_SCRIPT
    .replace('__EXE__', psQuote(executable))
    .replace('__ROOT__', psQuote(installPath))
  const encoded = Buffer.from(script, 'utf16le').toString('base64')
  try {
    const { stdout } = await execFileAsync(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', encoded],
      { windowsHide: true, timeout: 12000, encoding: 'utf8' },
    )
    const count = Number.parseInt(String(stdout ?? '').trim(), 10)
    return Number.isFinite(count) ? count : 0
  } catch {
    return 0
  }
}
