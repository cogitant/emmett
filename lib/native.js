const { spawn } = require('node:child_process');
const readline = require('node:readline');

// One PowerShell process answers every request, because starting a new one each time takes about a second.
const SCRIPT = `
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = New-Object Text.UTF8Encoding $false
Add-Type @'
using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using System.Text;
public class Win { public string id; public int pid; public string title; public bool active; public bool minimized; public bool fullscreen; }
public static class Native {
  delegate bool Each(IntPtr window, IntPtr extra);
  [StructLayout(LayoutKind.Sequential)] struct Rect { public int left, top, right, bottom; }
  [StructLayout(LayoutKind.Sequential)] struct Monitor { public int size; public Rect all, work; public int flags; }
  [DllImport("user32.dll")] static extern bool EnumWindows(Each each, IntPtr extra);
  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr w);
  [DllImport("user32.dll")] static extern bool IsIconic(IntPtr w);
  [DllImport("user32.dll")] static extern bool IsZoomed(IntPtr w);
  [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] static extern IntPtr GetWindow(IntPtr w, int which);
  [DllImport("user32.dll")] static extern int GetWindowLong(IntPtr w, int index);
  [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr w, out Rect r);
  [DllImport("user32.dll")] static extern IntPtr MonitorFromWindow(IntPtr w, int flags);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern bool GetMonitorInfo(IntPtr m, ref Monitor info);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetWindowText(IntPtr w, StringBuilder text, int max);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetClassName(IntPtr w, StringBuilder text, int max);
  [DllImport("user32.dll")] static extern int GetWindowThreadProcessId(IntPtr w, out int pid);
  [DllImport("user32.dll")] static extern bool ShowWindowAsync(IntPtr w, int how);
  [DllImport("user32.dll")] static extern bool PostMessage(IntPtr w, int message, IntPtr a, IntPtr b);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern bool SendNotifyMessage(IntPtr w, int message, IntPtr a, string b);
  [DllImport("dwmapi.dll")] static extern int DwmGetWindowAttribute(IntPtr w, int what, out int value, int size);
  [DllImport("user32.dll", SetLastError = true)] static extern bool SystemParametersInfo(int action, int size, int[] value, int flags);
  [DllImport("user32.dll", SetLastError = true)] static extern bool SystemParametersInfo(int action, int size, IntPtr value, int flags);

  public static List<Win> Windows() {
    List<Win> found = new List<Win>();
    IntPtr front = GetForegroundWindow();
    EnumWindows(delegate(IntPtr w, IntPtr extra) {
      int hidden = 0;
      DwmGetWindowAttribute(w, 14, out hidden, 4);
      // Skips invisible, helper and pop-up windows, and the desktop itself.
      if (!IsWindowVisible(w) || hidden != 0 || GetWindow(w, 4) != IntPtr.Zero || (GetWindowLong(w, -20) & 0x80) != 0) return true;
      StringBuilder title = new StringBuilder(256), type = new StringBuilder(64);
      GetWindowText(w, title, 256);
      GetClassName(w, type, 64);
      if (title.Length == 0 || type.ToString() == "Progman" || type.ToString() == "WorkerW") return true;
      Win win = new Win();
      win.id = w.ToInt64().ToString();
      GetWindowThreadProcessId(w, out win.pid);
      win.title = title.ToString();
      win.active = w == front;
      win.minimized = IsIconic(w);
      Rect r; GetWindowRect(w, out r);
      Monitor m = new Monitor(); m.size = Marshal.SizeOf(m);
      GetMonitorInfo(MonitorFromWindow(w, 2), ref m);
      win.fullscreen = !IsZoomed(w) && r.left <= m.all.left && r.top <= m.all.top && r.right >= m.all.right && r.bottom >= m.all.bottom;
      found.Add(win);
      return true;
    }, IntPtr.Zero);
    return found;
  }
  public static bool Act(long id, int pid, bool close) {
    IntPtr w = new IntPtr(id);
    int owner; GetWindowThreadProcessId(w, out owner);
    // Windows can hand the same number to a new window, so the owner is checked again.
    if (owner != pid) return false;
    // WM_CLOSE is the same as clicking the X: the app can still ask about unsaved work.
    return close ? PostMessage(w, 0x10, IntPtr.Zero, IntPtr.Zero) : ShowWindowAsync(w, 7);
  }
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern IntPtr FindWindowEx(IntPtr parent, IntPtr after, string type, string title);
  [DllImport("user32.dll")] static extern IntPtr SendMessageTimeout(IntPtr w, int message, IntPtr a, IntPtr b, int flags, int wait, out IntPtr result);
  [DllImport("user32.dll")] static extern IntPtr SetParent(IntPtr w, IntPtr parent);
  [DllImport("user32.dll")] static extern int SetWindowLong(IntPtr w, int index, int value);
  [DllImport("user32.dll")] static extern bool SetLayeredWindowAttributes(IntPtr w, int key, byte alpha, int flags);
  [DllImport("user32.dll")] static extern bool SetWindowPos(IntPtr w, IntPtr after, int x, int y, int width, int height, int flags);
  [DllImport("user32.dll")] static extern int GetSystemMetrics(int which);
  [DllImport("user32.dll")] static extern void keybd_event(byte key, byte scan, int flags, IntPtr extra);
  // Places one of our windows between the desktop picture and the desktop icons.
  public static void Behind(long id, int x, int y, int width, int height) {
    IntPtr w = new IntPtr(id), none = IntPtr.Zero, result;
    IntPtr desktop = FindWindowEx(none, none, "Progman", null);
    // Asks Explorer to split the picture and the icons into separate layers.
    SendMessageTimeout(desktop, 0x052C, new IntPtr(0xD), new IntPtr(1), 0, 1000, out result);
    IntPtr icons = FindWindowEx(desktop, none, "SHELLDLL_DefView", null);
    IntPtr parent = none, layer = none;
    if ((GetWindowLong(desktop, -20) & 0x200000) != 0 && icons != none) {
      // Windows 11 24H2 and later keep both layers inside the desktop window.
      parent = desktop;
      layer = FindWindowEx(desktop, none, "WorkerW", null);
    } else {
      IntPtr top = none;
      while ((top = FindWindowEx(none, top, null, null)) != none)
        if (FindWindowEx(top, none, "SHELLDLL_DefView", null) != none) parent = FindWindowEx(none, top, "WorkerW", null);
    }
    if (parent == none) throw new Exception("desktop layer not found");
    SetWindowLong(w, -16, (GetWindowLong(w, -16) & ~unchecked((int)0x80C40000)) | 0x40000000);
    SetWindowLong(w, -20, GetWindowLong(w, -20) | 0x80000);
    SetLayeredWindowAttributes(w, 0, 255, 2);
    if (SetParent(w, parent) == none) throw new Exception("could not join the desktop");
    // Child positions count from the corner of all screens together.
    SetWindowPos(w, parent == desktop ? icons : none, x - GetSystemMetrics(76), y - GetSystemMetrics(77), width, height, 0x10);
    // The picture goes to the very bottom, below our windows on every screen.
    if (layer != none) SetWindowPos(layer, new IntPtr(1), 0, 0, 0, 0, 0x13);
  }
  public static void Key(int key) { keybd_event((byte)key, 0, 0, IntPtr.Zero); keybd_event((byte)key, 0, 2, IntPtr.Zero); }
  public static void ScreenOff() { PostMessage(new IntPtr(0xffff), 0x112, new IntPtr(0xF170), new IntPtr(2)); }
  public static int[] Get(int action, int size, int[] value) {
    if (!SystemParametersInfo(action, size, value, 0)) throw new Exception("read failed");
    return value;
  }
  // Saves first, then tells other apps without waiting for each one to answer.
  static void Saved(int action, bool ok) {
    if (!ok) throw new Exception("write failed");
    SendNotifyMessage(new IntPtr(0xffff), 0x1A, new IntPtr(action), null);
  }
  public static void Set(int action, int size, int[] value) { Saved(action, SystemParametersInfo(action, size, value, 1)); }
  public static void SetPointer(int action, int value) { Saved(action, SystemParametersInfo(action, 0, new IntPtr(value), 1)); }
}
'@
while ($null -ne ($line = [Console]::In.ReadLine())) {
  $ask = ConvertFrom-Json $line
  $a = $ask.args
  $reply = @{ id = $ask.id }
  try {
    $reply.value = switch ($ask.name) {
      'windows' {
        $names = @{}
        foreach ($p in Get-Process) { $names[$p.Id] = $p.ProcessName }
        ,@([Native]::Windows() | ForEach-Object { @{ id = $_.id; pid = $_.pid; app = $names[$_.pid]; title = $_.title; active = $_.active; minimized = $_.minimized; fullscreen = $_.fullscreen } })
      }
      'memory' { ,@(Get-Process | Group-Object ProcessName | ForEach-Object { @{ app = $_.Name; bytes = ($_.Group | Measure-Object PrivateMemorySize64 -Sum).Sum } } | Sort-Object { $_.bytes } -Descending | Select-Object -First 10) }
      'act' { [Native]::Act([long]$a[0], [int]$a[1], [bool]$a[2]) }
      'behind' { [Native]::Behind([long]$a[0], $a[1], $a[2], $a[3], $a[4]) }
      'key' { [Native]::Key($a[0]) }
      'icon' {
        # Loaded only when icons are needed.
        if (-not ('AppIcon' -as [type])) {
          Add-Type -ReferencedAssemblies System.Drawing @'
using System; using System.Drawing; using System.Drawing.Imaging; using System.IO; using System.Runtime.InteropServices;
public static class AppIcon {
  [StructLayout(LayoutKind.Sequential)] public struct Size2 { public int w, h; }
  [StructLayout(LayoutKind.Sequential)] struct Bits { public int type, width, height, stride; public short planes, depth; public IntPtr data; }
  [ComImport, Guid("bcc18b79-ba16-442f-80c4-8a59c30c463b"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)] interface IFactory { [PreserveSig] int GetImage(Size2 size, int flags, out IntPtr picture); }
  [DllImport("shell32.dll", CharSet = CharSet.Unicode, PreserveSig = false)] static extern void SHCreateItemFromParsingName(string path, IntPtr context, [MarshalAs(UnmanagedType.LPStruct)] Guid type, [MarshalAs(UnmanagedType.Interface)] out IFactory item);
  [DllImport("gdi32.dll")] static extern int GetObject(IntPtr picture, int size, out Bits bits);
  [DllImport("gdi32.dll")] static extern bool DeleteObject(IntPtr picture);
  public static string Get(string id) {
    IFactory factory; IntPtr picture; Bits bits;
    SHCreateItemFromParsingName(@"shell:AppsFolder\\" + id, IntPtr.Zero, new Guid("bcc18b79-ba16-442f-80c4-8a59c30c463b"), out factory);
    Marshal.ThrowExceptionForHR(factory.GetImage(new Size2 { w = 48, h = 48 }, 4, out picture));
    try {
      GetObject(picture, Marshal.SizeOf(typeof(Bits)), out bits);
      // Read directly, because the usual conversion loses transparency.
      using (var raw = new Bitmap(bits.width, bits.height, bits.stride, PixelFormat.Format32bppPArgb, bits.data))
      using (var copy = new Bitmap(raw))
      using (var file = new MemoryStream()) { copy.RotateFlip(RotateFlipType.RotateNoneFlipY); copy.Save(file, ImageFormat.Png); return Convert.ToBase64String(file.ToArray()); }
    } finally { DeleteObject(picture); }
  }
}
'@
        }
        [AppIcon]::Get($a[0])
      }
      'screenoff' { [Native]::ScreenOff() }
      'get' { ,@([Native]::Get($a[0], $a[1], [int[]]$a[2])) }
      'set' { [Native]::Set($a[0], $a[1], [int[]]$a[2]) }
      'setpointer' { [Native]::SetPointer($a[0], $a[1]) }
    }
  } catch { $reply.error = $_.Exception.Message }
  [Console]::Out.WriteLine((ConvertTo-Json -InputObject $reply -Compress -Depth 5))
}`;

module.exports = function createNative() {
  let child = null;
  let lastId = 0;
  let restTimer;
  const waiting = new Map();

  function start() {
    const mine = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', SCRIPT], { windowsHide: true });
    const failAll = () => {
      if (child !== mine) return;
      child = null;
      for (const { reject } of waiting.values()) reject(new Error('The Windows helper stopped'));
      waiting.clear();
    };
    mine.on('error', failAll);
    mine.on('exit', failAll);
    mine.stdin.on('error', () => {});
    mine.stderr.resume();
    readline.createInterface({ input: mine.stdout }).on('line', (line) => {
      let reply;
      try { reply = JSON.parse(line); } catch { return; }
      const call = waiting.get(reply.id);
      waiting.delete(reply.id);
      if (reply.error) call?.reject(new Error(reply.error)); else call?.resolve(reply.value);
    });
    child = mine;
  }

  const stop = () => { child?.stdin.end(); };
  function native(name, ...args) {
    if (!child) start();
    clearTimeout(restTimer);
    // The helper leaves memory again when nothing has needed it for a minute.
    restTimer = setTimeout(stop, 60000).unref();
    return new Promise((resolve, reject) => {
      const id = ++lastId;
      const late = setTimeout(() => { waiting.delete(id); reject(new Error('The Windows helper took too long')); }, 20000);
      const settle = (done) => (value) => { clearTimeout(late); done(value); };
      waiting.set(id, { resolve: settle(resolve), reject: settle(reject) });
      child.stdin.write(JSON.stringify({ id, name, args }) + '\n');
    });
  }
  native.stop = stop;
  return native;
};
