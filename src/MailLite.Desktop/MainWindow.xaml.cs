using System.Diagnostics;
using System.IO;
using System.Text.Json;
using System.Windows;
using MailLite.App;
using Microsoft.Web.WebView2.Core;

namespace MailLite.Desktop;

public partial class MainWindow : Window
{
    private readonly AppBridge _bridge = new();

    public MainWindow()
    {
        InitializeComponent();
        Loaded += OnLoaded;
    }

    private async void OnLoaded(object sender, RoutedEventArgs e)
    {
        var uiDir = Path.Combine(AppContext.BaseDirectory, "ui");
        if (!Directory.Exists(uiDir))
        {
            MessageBox.Show("未找到前端资源目录 ui，请确认构建时已先执行前端打包。",
                "MailLite", MessageBoxButton.OK, MessageBoxImage.Error);
            return;
        }

        await Web.EnsureCoreWebView2Async();
        Web.CoreWebView2.SetVirtualHostNameToFolderMapping(
            "maillite.local", uiDir, CoreWebView2HostResourceAccessKind.Allow);
        Web.CoreWebView2.WebMessageReceived += OnWebMessageReceived;
        Web.CoreWebView2.Navigate("https://maillite.local/index.html");
    }

    private async void OnWebMessageReceived(object? sender, CoreWebView2WebMessageReceivedEventArgs e)
    {
        try
        {
            var response = await _bridge.HandleAsync(e.TryGetWebMessageAsString(), OpenExternal);
            Web.CoreWebView2?.PostWebMessageAsJson(response);
        }
        catch (Exception ex)
        {
            Web.CoreWebView2?.PostWebMessageAsJson(JsonSerializer.Serialize(new
            {
                id = "",
                ok = false,
                error = ex.Message
            }));
        }
    }

    private static Task OpenExternal(string url)
    {
        Process.Start(new ProcessStartInfo(url) { UseShellExecute = true });
        return Task.CompletedTask;
    }

    protected override void OnClosed(EventArgs e)
    {
        Web.Dispose();
        base.OnClosed(e);
    }
}
