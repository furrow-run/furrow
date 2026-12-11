# Furrow's helper inside Windows Sandbox. Windows runs it when the sandbox logs on.
# It starts the PC world's program on a fresh copy of its data, then does what the runner asks, one request at a
# time: take a screenshot, click / type / press keys / scroll with the real mouse and keyboard, list the controls
# on screen, or read the program's data file for grading.
# Talking to the runner: files in the shared folder C:\furrow\x (requests in cmd\, answers in res\). The sandbox
# has no network.
$ErrorActionPreference = "Stop"
$X = "C:\furrow\x"
$App = "C:\furrow\app"
$Home2 = "$env:USERPROFILE\furrow"
$Data = "$Home2\books.json"

function Log($m) { Add-Content -Path "$X\helper.log" -Value ("{0:HH:mm:ss.fff} {1}" -f (Get-Date), $m) }

Add-Type -ReferencedAssemblies System.Drawing, System.Windows.Forms -TypeDefinition @"
using System;
using System.Drawing;
using System.Drawing.Imaging;
using System.Runtime.InteropServices;
using System.Threading;
public static class FurrowInput {
  [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
  [DllImport("user32.dll")] static extern bool SetCursorPos(int x, int y);
  [DllImport("user32.dll")] static extern void mouse_event(uint f, uint dx, uint dy, int data, UIntPtr extra);
  [DllImport("user32.dll")] static extern uint SendInput(uint n, INPUT[] inputs, int size);
  [DllImport("user32.dll")] static extern int GetSystemMetrics(int i);
  [StructLayout(LayoutKind.Sequential)] struct KEYBDINPUT { public ushort wVk; public ushort wScan; public uint dwFlags; public uint time; public IntPtr extra; }
  [StructLayout(LayoutKind.Sequential)] struct MOUSEINPUT { public int dx; public int dy; public uint data; public uint flags; public uint time; public IntPtr extra; }
  [StructLayout(LayoutKind.Explicit)] struct UNION { [FieldOffset(0)] public MOUSEINPUT mi; [FieldOffset(0)] public KEYBDINPUT ki; }
  [StructLayout(LayoutKind.Sequential)] struct INPUT { public uint type; public UNION u; }
  static void Key(ushort vk, ushort scan, uint flags) {
    INPUT[] i = new INPUT[1];
    i[0].type = 1; i[0].u.ki.wVk = vk; i[0].u.ki.wScan = scan; i[0].u.ki.dwFlags = flags;
    SendInput(1, i, Marshal.SizeOf(typeof(INPUT)));
  }
  public static void Click(int x, int y, int times, bool right) {
    SetCursorPos(x, y); Thread.Sleep(40);
    for (int k = 0; k < times; k++) {
      mouse_event(right ? 0x0008u : 0x0002u, 0, 0, 0, UIntPtr.Zero);
      mouse_event(right ? 0x0010u : 0x0004u, 0, 0, 0, UIntPtr.Zero);
      Thread.Sleep(60);
    }
  }
  public static void Scroll(int x, int y, int clicks) { SetCursorPos(x, y); Thread.Sleep(30); mouse_event(0x0800, 0, 0, clicks * 120, UIntPtr.Zero); }
  public static void Type(string s) {
    foreach (char c in s) {
      if (c == '\n') { Press(new ushort[] { 0x0D }); continue; }
      Key(0, c, 0x0004); Key(0, c, 0x0004 | 0x0002); Thread.Sleep(8);
    }
  }
  public static void Press(ushort[] vks) {
    foreach (ushort v in vks) Key(v, 0, 0);
    Thread.Sleep(30);
    for (int k = vks.Length - 1; k >= 0; k--) Key(vks[k], 0, 0x0002);
  }
  public static void Shot(string path) {
    int w = GetSystemMetrics(0), h = GetSystemMetrics(1);
    using (Bitmap b = new Bitmap(w, h)) {
      using (Graphics g = Graphics.FromImage(b)) { g.CopyFromScreen(0, 0, 0, 0, new Size(w, h)); }
      b.Save(path, ImageFormat.Png);
    }
  }
  public static int[] Size() { return new int[] { GetSystemMetrics(0), GetSystemMetrics(1) }; }
}
"@
[FurrowInput]::SetProcessDPIAware() | Out-Null

$Keys = @{
  enter = 0x0D; return = 0x0D; tab = 0x09; escape = 0x1B; esc = 0x1B; backspace = 0x08; delete = 0x2E; del = 0x2E; space = 0x20
  up = 0x26; down = 0x28; left = 0x25; right = 0x27; home = 0x24; end = 0x23; pageup = 0x21; pagedown = 0x22
  ctrl = 0x11; control = 0x11; shift = 0x10; alt = 0x12; win = 0x5B
  f1 = 0x70; f2 = 0x71; f3 = 0x72; f4 = 0x73; f5 = 0x74; f6 = 0x75; f7 = 0x76; f8 = 0x77; f9 = 0x78; f10 = 0x79; f11 = 0x7A; f12 = 0x7B
}
function KeyCodes([string]$combo) {
  $out = @()
  foreach ($p in $combo.ToLower().Split("+")) {
    $p = $p.Trim()
    if ($Keys.ContainsKey($p)) { $out += [uint16]$Keys[$p] }
    elseif ($p -match "^[a-z0-9]$") { $out += [uint16][char]$p.ToUpper() }
    else { throw "Unknown key '$p'. Use names like enter, tab, escape, backspace, ctrl+a." }
  }
  return ,[uint16[]]$out
}

# The program's controls, written as the program sent them (PowerShell's own JSON wraps lists oddly).
function Controls($path) {
  try { $raw = (Invoke-WebRequest -UseBasicParsing -Uri "http://127.0.0.1:47800/controls" -TimeoutSec 5).Content } catch { $raw = "[]" }
  [System.IO.File]::WriteAllText($path, $raw)
}

# Start the program on its own copy of the data.
New-Item -ItemType Directory -Force -Path $Home2 | Out-Null
Copy-Item "$X\books.json" $Data -Force
$t0 = Get-Date
Start-Process -FilePath "$App\node_modules\electron\dist\electron.exe" -ArgumentList @("`"$App`"", "--data", "`"$Data`"")
$up = $false
for ($i = 0; $i -lt 240 -and -not $up; $i++) {
  try { Invoke-RestMethod -Uri "http://127.0.0.1:47800/" -TimeoutSec 2 | Out-Null; $up = $true } catch { Start-Sleep -Milliseconds 250 }
}
if (-not $up) { Log "The program didn't start."; Set-Content "$X\failed.txt" "The program didn't start."; exit 1 }
Start-Sleep -Milliseconds 1200
# Warm up the first screenshot and control list, so the agent's first look isn't slow.
[FurrowInput]::Shot("$X\warmup.png"); Controls "$X\warmup.json"
$size = [FurrowInput]::Size()
@{ ready = $true; programMs = [int]((Get-Date) - $t0).TotalMilliseconds; width = $size[0]; height = $size[1] } | ConvertTo-Json | Set-Content "$X\ready.json"
Log "ready"

# Requests: the runner rewrites x\cmd.txt with "<n> <json>" and a last line "end". Answers: res\<n>.json
# (+ res\<n>.png). One file that always exists, re-read every few ms: the shared folder is slow to show new files.
$next = 1
while ($true) {
  Start-Sleep -Milliseconds 10
  # Opened so the runner can still rewrite it while we read (a plain read would lock it).
  try {
    $fs = [System.IO.File]::Open("$X\cmd.txt", "Open", "Read", "ReadWrite, Delete")
    try { $raw = (New-Object System.IO.StreamReader($fs)).ReadToEnd() } finally { $fs.Dispose() }
  } catch { continue }
  $lines = $raw -split "`n"
  if ($lines.Count -lt 2 -or $lines[1].Trim() -ne "end") { continue }
  $sp = $lines[0].IndexOf(" ")
  if ($sp -lt 1 -or [int]$lines[0].Substring(0, $sp) -ne $next) { continue }
  $id = "{0:D6}" -f $next
  $json = $lines[0].Substring($sp + 1)
  $out = @{ ok = $true }
  try {
    $c = $json | ConvertFrom-Json
    switch ($c.op) {
      "shot" { [FurrowInput]::Shot("$X\res\$id.png"); Controls "$X\res\$id.controls.json"; $s = [FurrowInput]::Size(); $out.width = $s[0]; $out.height = $s[1] }
      "click" { [FurrowInput]::Click([int]$c.x, [int]$c.y, [int]$(if ($c.times) { $c.times } else { 1 }), [bool]$c.right) }
      "type" { [FurrowInput]::Type([string]$c.text) }
      "key" { [FurrowInput]::Press((KeyCodes $c.key)) }
      "scroll" { [FurrowInput]::Scroll([int]$c.x, [int]$c.y, [int]$c.clicks) }
      "data" { Copy-Item $Data "$X\res\$id.data.json" -Force }
      "ping" { }
      default { throw "Unknown request $($c.op)" }
    }
  } catch {
    $out = @{ ok = $false; error = $_.Exception.Message }
  }
  [System.IO.File]::WriteAllText("$X\res\$id.tmp", ($out | ConvertTo-Json -Depth 5 -Compress))
  Move-Item "$X\res\$id.tmp" "$X\res\$id.json" -Force
  $next++
}
