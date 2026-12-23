namespace MailLite.Core;

public static class ProviderPresets
{
    public static readonly IReadOnlyList<ProviderPreset> All = new[]
    {
        new ProviderPreset("qq", "QQ 邮箱", "imap.qq.com", 993, true, "pop.qq.com", 995, true, "smtp.qq.com", 465, true,
            "需在 QQ 邮箱设置中开启 IMAP/POP3 并使用授权码登录"),
        new ProviderPreset("163", "网易 163", "imap.163.com", 993, true, "pop.163.com", 995, true, "smtp.163.com", 465, true,
            "需开启 POP3/IMAP 服务并使用授权码登录"),
        new ProviderPreset("126", "网易 126", "imap.126.com", 993, true, "pop.126.com", 995, true, "smtp.126.com", 465, true,
            "需开启 POP3/IMAP 服务并使用授权码登录"),
        new ProviderPreset("139", "中国移动 139", "imap.139.com", 993, true, "pop.139.com", 995, true, "smtp.139.com", 465, true,
            "需开启 IMAP/POP3 并使用授权码登录"),
        new ProviderPreset("exmail", "腾讯企业邮", "imap.exmail.qq.com", 993, true, "pop.exmail.qq.com", 995, true, "smtp.exmail.qq.com", 465, true,
            "企业邮箱账号密码或客户端专用密码"),
        new ProviderPreset("aliyun", "阿里云企业邮", "imap.qiye.aliyun.com", 993, true, "pop.qiye.aliyun.com", 995, true, "smtp.qiye.aliyun.com", 465, true,
            "使用企业邮箱账号密码"),
        new ProviderPreset("gmail", "Gmail", "imap.gmail.com", 993, true, "pop.gmail.com", 995, true, "smtp.gmail.com", 465, true,
            "需开启两步验证并使用应用专用密码"),
        new ProviderPreset("outlook", "Outlook / Microsoft 365", "outlook.office365.com", 993, true, "outlook.office365.com", 995, true, "smtp.office365.com", 587, false,
            "若已开启两步验证需使用应用专用密码"),
        new ProviderPreset("custom", "自定义服务器", "", 993, true, "", 995, true, "", 465, true,
            "手动填写 POP3 / IMAP / SMTP 服务器与端口")
    };

    public static ProviderPreset? Find(string id) =>
        All.FirstOrDefault(p => p.Id.Equals(id, StringComparison.OrdinalIgnoreCase));

    public static ProviderPreset GuessFromEmail(string email)
    {
        var domain = email.Split('@').LastOrDefault()?.ToLowerInvariant() ?? string.Empty;
        return domain switch
        {
            "qq.com" or "foxmail.com" => Find("qq")!,
            "163.com" or "yeah.net" => Find("163")!,
            "126.com" => Find("126")!,
            "139.com" or "189.cn" => Find("139")!,
            "gmail.com" => Find("gmail")!,
            "outlook.com" or "hotmail.com" or "live.com" => Find("outlook")!,
            _ => Find("custom")!
        };
    }
}
