using System.Text.Json;
using MailLite.App;
using Xunit;

namespace MailLite.Core.Tests;

public class AppBridgeTests : IDisposable
{
    private readonly string _dir = Path.Combine(Path.GetTempPath(), "maillite-test-" + Guid.NewGuid().ToString("N"));
    private readonly AppBridge _bridge;

    public AppBridgeTests() => _bridge = new AppBridge(_dir);

    public void Dispose()
    {
        if (Directory.Exists(_dir)) Directory.Delete(_dir, true);
    }

    private async Task<JsonElement> CallAsync(string action, object? payload = null)
    {
        var req = JsonSerializer.Serialize(new { id = "1", action, payload });
        var resp = await _bridge.HandleAsync(req);
        using var doc = JsonDocument.Parse(resp);
        var root = doc.RootElement;
        Assert.True(root.GetProperty("ok").GetBoolean(), root.TryGetProperty("error", out var e) ? e.GetString() : "failed");
        Assert.Equal("1", root.GetProperty("id").GetString());
        return root.GetProperty("data").Clone();
    }

    [Fact]
    public async Task Presets_And_Markdown_Commands_Work()
    {
        var presets = await CallAsync("getPresets");
        Assert.True(presets.GetArrayLength() >= 8);

        var rendered = await CallAsync("renderMarkdown", new { markdown = "# 标题\n\n**内容**" });
        Assert.Contains("标题", rendered.GetProperty("html").GetString());
        Assert.Contains("style=", rendered.GetProperty("html").GetString());
    }

    [Fact]
    public async Task Account_Is_Encrypted_And_Password_Never_Leaked()
    {
        var saved = await CallAsync("saveAccount", new
        {
            email = "me@qq.com",
            providerId = "qq",
            password = "my-auth-code",
            imapHost = "imap.qq.com",
            pop3Host = "pop.qq.com",
            smtpHost = "smtp.qq.com"
        });
        Assert.True(saved.GetProperty("hasPassword").GetBoolean());
        var raw = File.ReadAllText(Path.Combine(_dir, "settings.json"));
        Assert.DoesNotContain("my-auth-code", raw);
        Assert.True(raw.Contains("AES:") || raw.Contains("DPAPI:"), "凭据未被加密标记");

        var settings = await CallAsync("getSettings");
        Assert.Equal("me@qq.com", settings.GetProperty("accounts")[0].GetProperty("email").GetString());
        Assert.False(settings.GetProperty("accounts")[0].TryGetProperty("password", out _));
    }

    [Fact]
    public async Task Contacts_Crud_And_SyncSettings_Work()
    {
        var contact = await CallAsync("saveContact", new { name = "李四", email = "li@example.com" });
        var id = contact.GetProperty("id").GetString();
        Assert.Single((await CallAsync("getContacts")).EnumerateArray());
        Assert.Single((await CallAsync("searchContacts", new { keyword = "li" })).EnumerateArray());

        await CallAsync("deleteContact", new { id });
        Assert.Empty((await CallAsync("getContacts")).EnumerateArray());

        await CallAsync("saveSyncSettings", new
        {
            token = "ghp_secret_token", owner = "myorg", repository = "mycontacts", branch = "main"
        });
        var sync = await CallAsync("getSyncSettings");
        Assert.Equal("myorg", sync.GetProperty("owner").GetString());
        Assert.True(sync.GetProperty("hasToken").GetBoolean());
        Assert.DoesNotContain("ghp_secret_token", File.ReadAllText(Path.Combine(_dir, "settings.json")));
    }

    [Fact]
    public async Task Unknown_Action_Returns_Error()
    {
        var req = JsonSerializer.Serialize(new { id = "9", action = "notExist" });
        using var doc = JsonDocument.Parse(await _bridge.HandleAsync(req));
        Assert.False(doc.RootElement.GetProperty("ok").GetBoolean());
        Assert.Contains("未知命令", doc.RootElement.GetProperty("error").GetString());
    }
}
