using System.Text.Json;
using System.Text.Json.Serialization;
using MailLite.Core;

namespace MailLite.App;

public sealed class AppSettings
{
    [JsonPropertyName("accounts")]
    public List<MailAccount> Accounts { get; set; } = new();

    [JsonPropertyName("activeAccountId")]
    public string ActiveAccountId { get; set; } = string.Empty;

    [JsonPropertyName("githubSync")]
    public GitHubSyncSettings GitHubSync { get; set; } = new();

    [JsonPropertyName("autoSync")]
    public bool AutoSync { get; set; } = true;

    public static readonly JsonSerializerOptions JsonOptions = new()
    {
        WriteIndented = true,
        DefaultIgnoreCondition = JsonIgnoreCondition.Never
    };
}

public sealed class SettingsStore
{
    private readonly string _path;

    public SettingsStore(string dataDir)
    {
        Directory.CreateDirectory(dataDir);
        _path = Path.Combine(dataDir, "settings.json");
    }

    public AppSettings Load()
    {
        if (!File.Exists(_path)) return new AppSettings();
        try
        {
            var json = File.ReadAllText(_path);
            return JsonSerializer.Deserialize<AppSettings>(json, AppSettings.JsonOptions) ?? new AppSettings();
        }
        catch (JsonException)
        {
            return new AppSettings();
        }
    }

    public void Save(AppSettings settings) =>
        File.WriteAllText(_path, JsonSerializer.Serialize(settings, AppSettings.JsonOptions));
}
