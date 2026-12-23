using System.Text.Json;
using System.Text.Json.Serialization;
using MailLite.Core;

namespace MailLite.App;

/// <summary>
/// WebView2 与 .NET 之间的命令桥。所有业务命令集中在此，便于跨平台单元测试。
/// 请求：{ "id": "1", "action": "xxx", "payload": { ... } }
/// 响应：{ "id": "1", "ok": true, "data": ... } 或 { "id": "1", "ok": false, "error": "..." }
/// </summary>
public sealed class AppBridge
{
    private static readonly JsonSerializerOptions JsonOptions = new()
    {
        PropertyNameCaseInsensitive = true,
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
        DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull
    };

    private readonly string _dataDir;
    private readonly SettingsStore _settingsStore;
    private readonly MailService _mailService = new();

    public AppBridge(string? dataDir = null)
    {
        _dataDir = dataDir ?? Path.Combine(
            Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "MailLite");
        Directory.CreateDirectory(_dataDir);
        _settingsStore = new SettingsStore(_dataDir);
    }

    public string DataDir => _dataDir;

    public async Task<string> HandleAsync(string requestJson, Func<string, Task>? openExternal = null)
    {
        string id = string.Empty;
        try
        {
            using var doc = JsonDocument.Parse(requestJson);
            var root = doc.RootElement;
            id = root.TryGetProperty("id", out var idEl) ? idEl.ToString() : string.Empty;
            var action = root.GetProperty("action").GetString() ?? string.Empty;
            var payload = root.TryGetProperty("payload", out var p) ? p.Clone() : default;

            var data = await DispatchAsync(action, payload, openExternal);
            return JsonSerializer.Serialize(new BridgeResponse { Id = id, Ok = true, Data = data }, JsonOptions);
        }
        catch (Exception ex)
        {
            return JsonSerializer.Serialize(new BridgeResponse
            {
                Id = id,
                Ok = false,
                Error = ex is AggregateException agg ? agg.InnerException?.Message ?? ex.Message : ex.Message
            }, JsonOptions);
        }
    }

    private async Task<object?> DispatchAsync(
        string action, JsonElement payload, Func<string, Task>? openExternal)
    {
        return action switch
        {
            "getPresets" => ProviderPresets.All,
            "getSettings" => GetSettingsView(),
            "saveAccount" => SaveAccount(payload),
            "deleteAccount" => DeleteAccount(payload),
            "setActiveAccount" => SetActiveAccount(payload),
            "verifyAccount" => await VerifyAccountAsync(payload),
            "getFolders" => await GetFoldersAsync(payload),
            "fetchMails" => await FetchMailsAsync(payload),
            "readMail" => await ReadMailAsync(payload),
            "sendMail" => await SendMailAsync(payload),
            "renderMarkdown" => MarkdownMailRenderer.Render(GetString(payload, "markdown")),
            "getContacts" => WithContacts(s => s.GetAll()),
            "searchContacts" => WithContacts(s => s.Find(GetString(payload, "keyword"))),
            "saveContact" => SaveContact(payload),
            "deleteContact" => DeleteContact(payload),
            "getSyncSettings" => GetSyncSettingsView(),
            "saveSyncSettings" => SaveSyncSettings(payload),
            "syncContacts" => await SyncContactsAsync(),
            "openExternal" => await OpenExternalAsync(payload, openExternal),
            "getAppInfo" => new { version = "1.0.0", dataDir = _dataDir },
            _ => throw new NotSupportedException($"未知命令：{action}")
        };
    }

    private object GetSettingsView()
    {
        var s = _settingsStore.Load();
        return new
        {
            activeAccountId = s.ActiveAccountId,
            autoSync = s.AutoSync,
            accounts = s.Accounts.Select(ToAccountView).ToList(),
            githubSync = ToSyncView(s.GitHubSync, s.AutoSync)
        };
    }

    private object SaveAccount(JsonElement payload)
    {
        var s = _settingsStore.Load();
        var account = new MailAccount
        {
            Id = GetString(payload, "id"),
            Email = GetString(payload, "email").Trim(),
            DisplayName = GetString(payload, "displayName").Trim(),
            ProviderId = GetString(payload, "providerId"),
            UsePop3 = GetBool(payload, "usePop3"),
            ImapHost = GetString(payload, "imapHost").Trim(),
            ImapPort = GetInt(payload, "imapPort", 993),
            ImapUseSsl = GetBool(payload, "imapUseSsl", true),
            Pop3Host = GetString(payload, "pop3Host").Trim(),
            Pop3Port = GetInt(payload, "pop3Port", 995),
            Pop3UseSsl = GetBool(payload, "pop3UseSsl", true),
            SmtpHost = GetString(payload, "smtpHost").Trim(),
            SmtpPort = GetInt(payload, "smtpPort", 465),
            SmtpUseSsl = GetBool(payload, "smtpUseSsl", true)
        };
        if (string.IsNullOrWhiteSpace(account.Id)) account.Id = Guid.NewGuid().ToString("N");

        var plainPassword = GetString(payload, "password");
        var existing = s.Accounts.FirstOrDefault(a => a.Id == account.Id);
        account.Password = !string.IsNullOrWhiteSpace(plainPassword)
            ? CredentialProtector.Protect(plainPassword)
            : existing?.Password ?? string.Empty;
        account.Validate();

        if (existing is not null) s.Accounts.Remove(existing);
        s.Accounts.Add(account);
        if (string.IsNullOrEmpty(s.ActiveAccountId)) s.ActiveAccountId = account.Id;
        _settingsStore.Save(s);
        return ToAccountView(account);
    }

    private object DeleteAccount(JsonElement payload)
    {
        var s = _settingsStore.Load();
        var id = GetString(payload, "id");
        s.Accounts.RemoveAll(a => a.Id == id);
        if (s.ActiveAccountId == id) s.ActiveAccountId = s.Accounts.FirstOrDefault()?.Id ?? string.Empty;
        _settingsStore.Save(s);
        return new { deleted = true };
    }

    private object SetActiveAccount(JsonElement payload)
    {
        var s = _settingsStore.Load();
        s.ActiveAccountId = GetString(payload, "id");
        _settingsStore.Save(s);
        return new { activeAccountId = s.ActiveAccountId };
    }

    private async Task<object> VerifyAccountAsync(JsonElement payload)
    {
        var (account, password) = ResolveAccount(payload, usePayloadPassword: true);
        account.Password = password;
        return new { status = await _mailService.VerifyAsync(account) };
    }

    private async Task<object> GetFoldersAsync(JsonElement payload)
    {
        var (account, password) = ResolveAccount(payload, usePayloadPassword: false);
        account.Password = password;
        return new { folders = await _mailService.GetFoldersAsync(account) };
    }

    private async Task<object> FetchMailsAsync(JsonElement payload)
    {
        var (account, password) = ResolveAccount(payload, usePayloadPassword: false);
        account.Password = password;
        var mails = await _mailService.FetchAsync(
            account, GetString(payload, "folder", "INBOX"), GetInt(payload, "limit", 50));
        return new { mails };
    }

    private async Task<object> ReadMailAsync(JsonElement payload)
    {
        var (account, password) = ResolveAccount(payload, usePayloadPassword: false);
        account.Password = password;
        var mail = await _mailService.ReadAsync(
            account, GetString(payload, "folder", "INBOX"), GetString(payload, "uid"));
        return new { mail };
    }

    private async Task<object> SendMailAsync(JsonElement payload)
    {
        var (account, password) = ResolveAccount(payload, usePayloadPassword: false);
        account.Password = password;
        var compose = JsonSerializer.Deserialize<ComposeMail>(payload.GetRawText(), JsonOptions)
                      ?? new ComposeMail();
        await _mailService.SendAsync(account, compose);
        return new { sent = true };
    }

    private object SaveContact(JsonElement payload)
    {
        var contact = JsonSerializer.Deserialize<Contact>(payload.GetRawText(), JsonOptions) ?? new Contact();
        return WithContacts(s => s.Save(contact));
    }

    private object DeleteContact(JsonElement payload)
    {
        var id = GetString(payload, "id");
        return WithContacts(s =>
        {
            s.SoftDelete(id);
            return new { deleted = true };
        });
    }

    private object GetSyncSettingsView()
    {
        var s = _settingsStore.Load();
        return ToSyncView(s.GitHubSync, s.AutoSync);
    }

    private object SaveSyncSettings(JsonElement payload)
    {
        var s = _settingsStore.Load();
        var token = GetString(payload, "token");
        s.GitHubSync = new GitHubSyncSettings
        {
            Token = !string.IsNullOrWhiteSpace(token) ? CredentialProtector.Protect(token) : s.GitHubSync.Token,
            Owner = GetString(payload, "owner", s.GitHubSync.Owner).Trim(),
            Repository = GetString(payload, "repository", s.GitHubSync.Repository).Trim(),
            Branch = GetString(payload, "branch", s.GitHubSync.Branch).Trim(),
            FilePath = GetString(payload, "filePath", s.GitHubSync.FilePath).Trim(),
            DeviceId = string.IsNullOrWhiteSpace(s.GitHubSync.DeviceId)
                ? Guid.NewGuid().ToString("N") : s.GitHubSync.DeviceId
        };
        s.AutoSync = GetBool(payload, "autoSync", s.AutoSync);
        _settingsStore.Save(s);
        return ToSyncView(s.GitHubSync, s.AutoSync);
    }

    private async Task<object> SyncContactsAsync()
    {
        var s = _settingsStore.Load();
        var settings = s.GitHubSync;
        settings.Token = CredentialProtector.Unprotect(settings.Token);
        using var store = new ContactStore(Path.Combine(_dataDir, "contacts.db"));
        return await new GitHubContactSync(settings, store).SyncAsync();
    }

    private static async Task<object> OpenExternalAsync(JsonElement payload, Func<string, Task>? openExternal)
    {
        var url = GetString(payload, "url");
        if (!Uri.TryCreate(url, UriKind.Absolute, out var uri) ||
            (uri.Scheme != Uri.UriSchemeHttp && uri.Scheme != Uri.UriSchemeHttps))
            throw new ArgumentException("仅允许打开 http/https 链接");
        if (openExternal is not null) await openExternal(uri.ToString());
        return new { opened = true };
    }

    private (MailAccount Account, string Password) ResolveAccount(JsonElement payload, bool usePayloadPassword)
    {
        var s = _settingsStore.Load();
        var id = GetString(payload, "accountId", s.ActiveAccountId);
        var account = s.Accounts.FirstOrDefault(a => a.Id == id)
                      ?? throw new InvalidOperationException("请先添加并选择一个邮箱账号");
        var inputPassword = usePayloadPassword ? GetString(payload, "password") : string.Empty;
        var password = !string.IsNullOrWhiteSpace(inputPassword)
            ? inputPassword
            : CredentialProtector.Unprotect(account.Password);
        if (string.IsNullOrWhiteSpace(password))
            throw new InvalidOperationException("缺少邮箱密码或授权码");
        return (account, password);
    }

    private T WithContacts<T>(Func<ContactStore, T> action)
    {
        using var store = new ContactStore(Path.Combine(_dataDir, "contacts.db"));
        return action(store);
    }

    private static object ToAccountView(MailAccount a) => new
    {
        a.Id, a.Email, a.DisplayName, a.ProviderId, a.UsePop3,
        a.ImapHost, a.ImapPort, a.ImapUseSsl,
        a.Pop3Host, a.Pop3Port, a.Pop3UseSsl,
        a.SmtpHost, a.SmtpPort, a.SmtpUseSsl,
        hasPassword = !string.IsNullOrEmpty(a.Password)
    };

    private static object ToSyncView(GitHubSyncSettings s, bool autoSync) => new
    {
        s.Owner, s.Repository, s.Branch, s.FilePath, autoSync,
        hasToken = !string.IsNullOrEmpty(s.Token),
        deviceId = s.DeviceId
    };

    private static string GetString(JsonElement el, string name, string fallback = "") =>
        el.ValueKind == JsonValueKind.Object && el.TryGetProperty(name, out var v) && v.ValueKind != JsonValueKind.Null
            ? v.ToString()
            : fallback;

    private static bool GetBool(JsonElement el, string name, bool fallback = false) =>
        el.ValueKind == JsonValueKind.Object && el.TryGetProperty(name, out var v)
            ? v.ValueKind == JsonValueKind.True || (v.ValueKind == JsonValueKind.String && bool.TryParse(v.GetString(), out var b) && b)
            : fallback;

    private static int GetInt(JsonElement el, string name, int fallback) =>
        el.ValueKind == JsonValueKind.Object && el.TryGetProperty(name, out var v) &&
        (v.ValueKind == JsonValueKind.Number || v.ValueKind == JsonValueKind.String) &&
        int.TryParse(v.ToString(), out var n) ? n : fallback;

    private sealed class BridgeResponse
    {
        [JsonPropertyName("id")] public string Id { get; set; } = string.Empty;
        [JsonPropertyName("ok")] public bool Ok { get; set; }
        [JsonPropertyName("data")] public object? Data { get; set; }
        [JsonPropertyName("error")] public string? Error { get; set; }
    }
}
